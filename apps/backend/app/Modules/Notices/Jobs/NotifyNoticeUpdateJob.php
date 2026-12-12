<?php

declare(strict_types=1);

namespace App\Modules\Notices\Jobs;

use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Services\NoticeReminderScheduler;
use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

final class NotifyNoticeUpdateJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(
        public readonly string $universityId,
        public readonly string $noticeId,
        public readonly string $eventKind, // deadline_updated | cancelled
    ) {
        $this->onQueue('notifications');
    }

    public function handle(NoticeReminderScheduler $scheduler): void
    {
        $notice = AcademicNotice::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->universityId)
            ->find($this->noticeId);

        if ($notice === null) {
            return;
        }

        $scheduler->cancelPendingReminders($notice);

        if ($this->eventKind === 'deadline_updated' && $notice->status === 'published') {
            $scheduler->scheduleForNotice($notice);
        }

        $members = $scheduler->eligibleMembers($notice, excludeAuthor: true);
        $now = now()->utc();

        $title = $this->eventKind === 'cancelled'
            ? "Notice Cancelled: {$notice->title}"
            : "Deadline Updated: {$notice->title}";

        $body = $this->eventKind === 'cancelled'
            ? ($notice->cancellation_reason ?: 'This academic notice has been cancelled by the instructor.')
            : sprintf(
                'New deadline: %s (Asia/Dhaka)',
                $notice->deadline_at?->copy()->setTimezone('Asia/Dhaka')->format('Y-m-d h:i A') ?? 'Removed',
            );

        foreach ($members as $member) {
            UserNotification::create([
                'user_id' => $member->user_id,
                'university_id' => $notice->university_id,
                'membership_id' => $member->membership_id,
                'category' => 'notice',
                'title' => $title,
                'body' => $body,
                'data_json' => [
                    'notice_id' => $notice->id,
                    'event_kind' => $this->eventKind,
                    'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
                ],
                'created_at' => $now,
            ]);
        }
    }
}
