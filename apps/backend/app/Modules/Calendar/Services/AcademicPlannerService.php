<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Services;

use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\CalendarEventUserState;
use App\Modules\Calendar\Models\PersonalEvent;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\NoticeTargetGroup;
use App\Modules\Notices\Models\NoticeUserState;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

final class AcademicPlannerService
{
    public function __construct(
        private readonly ScheduleConflictDetector $conflictDetector,
    ) {}

    /**
     * Resolves [fromUtc, toUtc] window for monthly, weekly, daily, or agenda view in the requested timezone.
     *
     * @return array{from_utc: Carbon, to_utc: Carbon, anchor_local_date: string}
     */
    public function resolveViewRange(string $view, ?string $anchorDate, string $timezone, ?string $customFrom = null, ?string $customTo = null): array
    {
        $anchor = $anchorDate
            ? Carbon::parse($anchorDate, $timezone)
            : now()->setTimezone($timezone);

        if ($view === 'monthly') {
            $startLocal = $anchor->copy()->startOfMonth()->startOfDay();
            $endLocal = $anchor->copy()->endOfMonth()->endOfDay();
        } elseif ($view === 'weekly') {
            $startLocal = $anchor->copy()->startOfWeek()->startOfDay();
            $endLocal = $anchor->copy()->endOfWeek()->endOfDay();
        } elseif ($view === 'daily') {
            $startLocal = $anchor->copy()->startOfDay();
            $endLocal = $anchor->copy()->endOfDay();
        } else {
            // agenda view
            $startLocal = $customFrom ? Carbon::parse($customFrom, $timezone)->startOfDay() : $anchor->copy()->subDays(7)->startOfDay();
            $endLocal = $customTo ? Carbon::parse($customTo, $timezone)->endOfDay() : $anchor->copy()->addDays(30)->endOfDay();
        }

        return [
            'from_utc' => $startLocal->copy()->utc(),
            'to_utc' => $endLocal->copy()->utc(),
            'anchor_local_date' => $anchor->format('Y-m-d'),
        ];
    }

    /**
     * Returns unified academic + personal planner items with timezone conversion, countdowns,
     * overdue highlights, user saved/completed state, and schedule conflict flags.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function buildPlannerView(
        UniversityMembership $membership,
        string $view,
        string $timezone,
        array $filters = [],
    ): array {
        $range = $this->resolveViewRange(
            view: $view,
            anchorDate: isset($filters['date']) ? (string) $filters['date'] : null,
            timezone: $timezone,
            customFrom: isset($filters['from']) ? (string) $filters['from'] : null,
            customTo: isset($filters['to']) ? (string) $filters['to'] : null,
        );

        $eventTypeFilter = isset($filters['event_type']) ? (string) $filters['event_type'] : null;
        $savedOnly = (bool) ($filters['saved_only'] ?? false);
        $includePersonal = (bool) ($filters['include_personal'] ?? true);

        $items = $this->collectPlannerItems(
            membership: $membership,
            fromUtc: $range['from_utc'],
            toUtc: $range['to_utc'],
            timezone: $timezone,
            eventTypeFilter: $eventTypeFilter,
            includePersonal: $includePersonal,
        );

        if ($savedOnly) {
            $items = array_values(array_filter($items, static fn (array $item): bool => $item['is_saved'] === true));
        }

        usort($items, static fn (array $a, array $b): int => strcmp((string) $a['starts_at_utc'], (string) $b['starts_at_utc']));

        $conflictResult = $this->conflictDetector->detect($items);
        $conflictMap = $conflictResult['conflicting_ids_by_event'];

        $groupedByDay = [];
        $overdueCount = 0;
        $upcomingCount = 0;
        $completedCount = 0;
        $savedCount = 0;

        foreach ($items as &$item) {
            $itemConflicts = $conflictMap[$item['id']] ?? [];
            $item['has_conflict'] = $itemConflicts !== [];
            $item['conflicting_event_ids'] = $itemConflicts;

            if ($item['is_overdue']) {
                $overdueCount++;
            } elseif (! $item['is_completed']) {
                $upcomingCount++;
            }
            if ($item['is_completed']) {
                $completedCount++;
            }
            if ($item['is_saved']) {
                $savedCount++;
            }

            $dayKey = (string) $item['local_date'];
            $groupedByDay[$dayKey][] = $item;
        }
        unset($item);

        ksort($groupedByDay);

        return [
            'view' => $view,
            'display_timezone' => $timezone,
            'anchor_date' => $range['anchor_local_date'],
            'range' => [
                'from_utc' => $range['from_utc']->toIso8601ZuluString(),
                'to_utc' => $range['to_utc']->toIso8601ZuluString(),
            ],
            'summary' => [
                'total' => count($items),
                'upcoming_count' => $upcomingCount,
                'overdue_count' => $overdueCount,
                'completed_count' => $completedCount,
                'saved_count' => $savedCount,
                'conflict_count' => count($conflictResult['conflicts']),
            ],
            'conflicts' => $conflictResult['conflicts'],
            'days' => $groupedByDay,
            'events' => $items,
        ];
    }

    /**
     * Collects all visible academic events + personal events for a membership inside [fromUtc, toUtc].
     *
     * @return list<array<string, mixed>>
     */
    public function collectPlannerItems(
        UniversityMembership $membership,
        Carbon $fromUtc,
        Carbon $toUtc,
        string $timezone,
        ?string $eventTypeFilter = null,
        bool $includePersonal = true,
    ): array {
        $nowUtc = now()->utc();
        $universityId = $membership->university_id;

        $joinedGroupIds = GroupMembership::query()
            ->where('university_id', $universityId)
            ->where('membership_id', $membership->id)
            ->where('status', 'active')
            ->pluck('group_id')
            ->all();

        $enrolledOfferingIds = CourseEnrollment::query()
            ->where('university_id', $universityId)
            ->where('membership_id', $membership->id)
            ->where('status', 'enrolled')
            ->pluck('course_offering_id')
            ->all();

        $noticeIdsFromJoinedGroups = $joinedGroupIds !== []
            ? NoticeTargetGroup::query()
                ->where('university_id', $universityId)
                ->whereIn('group_id', $joinedGroupIds)
                ->pluck('notice_id')
                ->unique()
                ->values()
                ->all()
            : [];

        $membership->loadMissing(['studentProfile', 'teacherProfile']);
        $departmentId = $membership->studentProfile?->department_id ?? $membership->teacherProfile?->department_id;

        $items = [];

        if ($eventTypeFilter !== 'personal_reminder') {
            $academicQuery = AcademicCalendarEvent::query()
                ->with([
                    'courseOffering.course:id,code,title',
                    'group:id,name,type',
                    'userStates' => static fn ($q) => $q->where('membership_id', $membership->id),
                ])
                ->where('university_id', $universityId)
                ->whereBetween('starts_at', [$fromUtc, $toUtc])
                ->where(static function (Builder $q) use ($joinedGroupIds, $enrolledOfferingIds, $departmentId, $noticeIdsFromJoinedGroups): void {
                    // University-wide events (no specific group/offering/dept restriction)
                    $q->where(static function (Builder $wide): void {
                        $wide->whereNull('group_id')
                            ->whereNull('course_offering_id')
                            ->whereNull('department_id')
                            ->whereNull('source_type');
                    });

                    if ($joinedGroupIds !== []) {
                        $q->orWhereIn('group_id', $joinedGroupIds);
                    }

                    if ($enrolledOfferingIds !== []) {
                        $q->orWhereIn('course_offering_id', $enrolledOfferingIds);
                    }

                    if ($departmentId !== null) {
                        $q->orWhere(static function (Builder $deptQ) use ($departmentId): void {
                            $deptQ->where('department_id', $departmentId)
                                ->whereNull('group_id')
                                ->whereNull('course_offering_id');
                        });
                    }

                    if ($noticeIdsFromJoinedGroups !== []) {
                        $q->orWhere(static function (Builder $noticeQ) use ($noticeIdsFromJoinedGroups): void {
                            $noticeQ->where('source_type', 'academic_notice')
                                ->whereIn('source_id', $noticeIdsFromJoinedGroups);
                        });
                    }
                });

            if ($eventTypeFilter !== null && $eventTypeFilter !== '') {
                $academicQuery->where('event_type', $eventTypeFilter);
            }

            $academicEvents = $academicQuery->orderBy('starts_at')->get();

            // Preload notice_user_states for any notice-sourced calendar events
            $noticeSourceIds = $academicEvents
                ->where('source_type', 'academic_notice')
                ->pluck('source_id')
                ->filter()
                ->values()
                ->all();

            $noticeStates = $noticeSourceIds !== []
                ? NoticeUserState::query()
                    ->where('university_id', $universityId)
                    ->where('membership_id', $membership->id)
                    ->whereIn('notice_id', $noticeSourceIds)
                    ->get()
                    ->keyBy('notice_id')
                : collect();

            foreach ($academicEvents as $event) {
                /** @var CalendarEventUserState|null $calState */
                $calState = $event->userStates->first();
                $noticeState = $event->source_type === 'academic_notice' ? $noticeStates->get($event->source_id) : null;

                $isCompleted = (bool) (($calState?->is_completed ?? false) || ($noticeState?->is_completed ?? false));
                $isSaved = (bool) (($calState?->is_saved ?? false) || ($noticeState?->is_saved ?? false));

                $items[] = $this->formatItem(
                    id: $event->id,
                    sourceKind: 'academic',
                    eventType: $event->event_type,
                    title: $event->title,
                    description: $event->description,
                    location: $event->location,
                    startsAtUtc: $event->starts_at->copy()->utc(),
                    endsAtUtc: $event->ends_at?->copy()->utc(),
                    isAllDay: $event->is_all_day,
                    isCompleted: $isCompleted,
                    isSaved: $isSaved,
                    timezone: $timezone,
                    nowUtc: $nowUtc,
                    extra: [
                        'source_type' => $event->source_type,
                        'source_id' => $event->source_id,
                        'group' => $event->group?->only(['id', 'name', 'type']),
                        'course' => $event->courseOffering?->course?->only(['id', 'code', 'title']),
                    ],
                );
            }
        }

        if ($includePersonal && ($eventTypeFilter === null || $eventTypeFilter === '' || $eventTypeFilter === 'personal_reminder')) {
            $personalEvents = PersonalEvent::query()
                ->where('user_id', $membership->user_id)
                ->where(static function (Builder $q) use ($universityId): void {
                    $q->whereNull('university_id')->orWhere('university_id', $universityId);
                })
                ->whereBetween('starts_at', [$fromUtc, $toUtc])
                ->orderBy('starts_at')
                ->get();

            foreach ($personalEvents as $pe) {
                $items[] = $this->formatItem(
                    id: $pe->id,
                    sourceKind: 'personal',
                    eventType: 'personal_reminder',
                    title: $pe->title,
                    description: $pe->description,
                    location: null,
                    startsAtUtc: $pe->starts_at->copy()->utc(),
                    endsAtUtc: $pe->ends_at?->copy()->utc(),
                    isAllDay: $pe->is_all_day,
                    isCompleted: $pe->is_completed,
                    isSaved: $pe->is_saved,
                    timezone: $timezone,
                    nowUtc: $nowUtc,
                    extra: [
                        'category' => $pe->category,
                        'color_hex' => $pe->color_hex,
                    ],
                );
            }
        }

        return $items;
    }

    /**
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function formatItem(
        string $id,
        string $sourceKind,
        string $eventType,
        string $title,
        ?string $description,
        ?string $location,
        Carbon $startsAtUtc,
        ?Carbon $endsAtUtc,
        bool $isAllDay,
        bool $isCompleted,
        bool $isSaved,
        string $timezone,
        Carbon $nowUtc,
        array $extra = [],
    ): array {
        $targetUtc = $endsAtUtc ?? $startsAtUtc;
        $remainingSeconds = (int) $nowUtc->diffInSeconds($targetUtc, false);
        $isOverdue = ! $isCompleted && $remainingSeconds <= 0;

        $countdownStatus = 'upcoming';
        if ($isCompleted) {
            $countdownStatus = 'completed';
        } elseif ($remainingSeconds <= 0) {
            $countdownStatus = 'overdue';
        } elseif ($remainingSeconds <= 3 * 3600) {
            $countdownStatus = 'urgent';
        } elseif ($remainingSeconds <= 24 * 3600) {
            $countdownStatus = 'due_soon';
        }

        $startsLocal = $startsAtUtc->copy()->setTimezone($timezone);
        $endsLocal = $endsAtUtc?->copy()->setTimezone($timezone);

        return array_merge([
            'id' => $id,
            'source_kind' => $sourceKind,
            'event_type' => $eventType,
            'title' => $title,
            'description' => $description,
            'location' => $location,
            'is_all_day' => $isAllDay,
            'is_completed' => $isCompleted,
            'is_saved' => $isSaved,
            'is_overdue' => $isOverdue,
            'local_date' => $startsLocal->format('Y-m-d'),
            'starts_at_utc' => $startsAtUtc->toIso8601ZuluString(),
            'ends_at_utc' => $endsAtUtc?->toIso8601ZuluString(),
            'display_timezone' => $timezone,
            'starts_at_display' => $startsLocal->format('Y-m-d h:i A T'),
            'ends_at_display' => $endsLocal?->format('Y-m-d h:i A T'),
            'countdown' => [
                'status' => $countdownStatus,
                'remaining_seconds' => $remainingSeconds,
                'server_now_utc' => $nowUtc->toIso8601ZuluString(),
            ],
        ], $extra);
    }
}
