<?php

declare(strict_types=1);

namespace App\Modules\Notices\Services;

use App\Modules\Calendar\Models\CalendarReminderPreference;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeTargetGroup;
use Illuminate\Support\Collection;

/**
 * Schedules idempotent UTC deadline reminders at 24h, 3h, 30m, and at-deadline
 * for all distinct eligible group members of a canonical notice.
 */
final class NoticeReminderScheduler
{
    /** @var list<int> Offset minutes: 24h, 3h, 30m, at deadline */
    public const REMINDER_OFFSETS_MINUTES = [1440, 180, 30, 0];

    /**
     * Returns distinct eligible members (membership_id + user_id) across all targeted groups.
     *
     * @return Collection<int, object{membership_id: string, user_id: string}>
     */
    public function eligibleMembers(AcademicNotice $notice, bool $excludeAuthor = true): Collection
    {
        $groupIds = NoticeTargetGroup::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $notice->university_id)
            ->where('notice_id', $notice->id)
            ->pluck('group_id')
            ->all();

        if ($groupIds === []) {
            return collect();
        }

        $query = GroupMembership::query()
            ->withoutGlobalScope('university')
            ->join('university_memberships', function ($join): void {
                $join->on('university_memberships.id', '=', 'group_memberships.membership_id')
                    ->on('university_memberships.university_id', '=', 'group_memberships.university_id');
            })
            ->where('group_memberships.university_id', $notice->university_id)
            ->whereIn('group_memberships.group_id', $groupIds)
            ->where('group_memberships.status', 'active')
            ->where('university_memberships.status', 'approved')
            ->select(['university_memberships.id as membership_id', 'university_memberships.user_id as user_id'])
            ->distinct();

        if ($excludeAuthor) {
            $query->where('university_memberships.id', '!=', $notice->author_membership_id);
        }

        /** @var Collection<int, object{membership_id: string, user_id: string}> */
        return $query->get();
    }

    public function cancelPendingReminders(AcademicNotice $notice): int
    {
        return Reminder::query()
            ->where('remindable_type', 'academic_notice')
            ->where('remindable_id', $notice->id)
            ->where('status', 'pending')
            ->update(['status' => 'cancelled']);
    }

    /**
     * Schedules 24h, 3h, 30m, and at-deadline reminders idempotently via dedupe_key.
     */
    public function scheduleForNotice(AcademicNotice $notice): int
    {
        if ($notice->deadline_at === null || $notice->status !== 'published') {
            return 0;
        }

        $deadlineUtc = $notice->deadline_at->copy()->utc();
        $nowUtc = now()->utc();
        $deadlineVersion = $deadlineUtc->timestamp;
        $members = $this->eligibleMembers($notice, excludeAuthor: true);
        $userIds = $members->pluck('user_id')->unique()->values()->all();
        $prefsByUser = $userIds !== []
            ? CalendarReminderPreference::query()->whereIn('user_id', $userIds)->get()->keyBy('user_id')
            : collect();

        $createdCount = 0;

        foreach ($members as $member) {
            /** @var CalendarReminderPreference|null $pref */
            $pref = $prefsByUser->get($member->user_id);
            if ($pref !== null && ! $pref->reminders_enabled) {
                continue;
            }

            /** @var list<int> $offsets */
            $offsets = ($pref !== null && is_array($pref->default_offsets_minutes) && $pref->default_offsets_minutes !== [])
                ? array_values(array_unique(array_map('intval', $pref->default_offsets_minutes)))
                : self::REMINDER_OFFSETS_MINUTES;

            $channel = $pref?->default_channel ?: 'push';

            foreach ($offsets as $offsetMinutes) {
                $remindAt = $deadlineUtc->copy()->subMinutes($offsetMinutes);

                // Do not schedule reminders in the past
                if ($remindAt->lessThanOrEqualTo($nowUtc)) {
                    continue;
                }

                $dedupeKey = sprintf(
                    'notice:%s:user:%s:offset:%d:dl:%d',
                    $notice->id,
                    $member->user_id,
                    $offsetMinutes,
                    $deadlineVersion,
                );

                $reminder = Reminder::query()->firstOrCreate(
                    ['dedupe_key' => $dedupeKey],
                    [
                        'user_id' => $member->user_id,
                        'university_id' => $notice->university_id,
                        'remindable_type' => 'academic_notice',
                        'remindable_id' => $notice->id,
                        'remind_at' => $remindAt,
                        'offset_minutes' => $offsetMinutes,
                        'channel' => $channel,
                        'status' => 'pending',
                    ],
                );

                if ($reminder->wasRecentlyCreated) {
                    $createdCount++;
                }
            }
        }

        return $createdCount;
    }
}
