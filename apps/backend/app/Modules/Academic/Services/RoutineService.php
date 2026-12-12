<?php

declare(strict_types=1);

namespace App\Modules\Academic\Services;

use App\Modules\Academic\Models\AcademicRoutine;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\RoutineEntry;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Services\NotificationDispatcherService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class RoutineService
{
    public function __construct(
        private readonly NotificationDispatcherService $notifications,
    ) {}

    /**
     * Detect teacher, classroom, section, and duplicate course-offering time conflicts
     * within the same university & semester on the same day_of_week.
     *
     * @param  array{
     *   semester_id: string,
     *   course_offering_id: string,
     *   teacher_membership_id: string,
     *   section_code: string,
     *   day_of_week: string,
     *   start_time: string,
     *   end_time: string,
     *   room_number: string,
     *   building?: string|null
     * }  $candidate
     * @return list<array<string, mixed>>
     */
    public function detectConflicts(
        string $universityId,
        array $candidate,
        ?string $ignoreEntryId = null,
    ): array {
        $startMins = $this->timeToMinutes($candidate['start_time']);
        $endMins = $this->timeToMinutes($candidate['end_time']);
        $day = strtolower($candidate['day_of_week']);

        $sameDayEntries = RoutineEntry::query()
            ->with(['course:id,code,title', 'teacher.user:id,name', 'routine:id,title,status'])
            ->where('university_id', $universityId)
            ->where('semester_id', $candidate['semester_id'])
            ->where('day_of_week', $day)
            ->when($ignoreEntryId !== null, static fn ($q) => $q->where('id', '!=', $ignoreEntryId))
            ->whereHas('routine', static fn ($q) => $q->where('status', '!=', 'archived'))
            ->get();

        $conflicts = [];
        $candRoom = strtolower(trim($candidate['room_number']));
        $candBuilding = strtolower(trim((string) ($candidate['building'] ?? '')));
        $candSection = strtolower(trim($candidate['section_code']));

        foreach ($sameDayEntries as $existing) {
            $exStart = $this->timeToMinutes($existing->start_time);
            $exEnd = $this->timeToMinutes($existing->end_time);

            // Standard half-open overlap check: [start, end) overlaps [exStart, exEnd) iff start < exEnd && exStart < end
            if (! ($startMins < $exEnd && $exStart < $endMins)) {
                continue;
            }

            $base = [
                'conflicting_entry_id' => $existing->id,
                'routine_id' => $existing->academic_routine_id,
                'routine_title' => $existing->routine?->title,
                'course_code' => $existing->course?->code,
                'course_title' => $existing->course?->title,
                'section_code' => $existing->section_code,
                'teacher_name' => $existing->teacher?->user?->name,
                'room_number' => $existing->room_number,
                'building' => $existing->building,
                'day_of_week' => $existing->day_of_week,
                'start_time' => $existing->start_time,
                'end_time' => $existing->end_time,
            ];

            if ($existing->course_offering_id === $candidate['course_offering_id']
                && $existing->start_time === $candidate['start_time']) {
                $conflicts[] = array_merge($base, [
                    'conflict_type' => 'duplicate_entry',
                    'message' => sprintf(
                        'Duplicate class entry for %s (%s) on %s at %s.',
                        $existing->course?->code ?? 'course',
                        $existing->section_code,
                        ucfirst($day),
                        $existing->start_time,
                    ),
                ]);
            }

            if ($existing->teacher_membership_id === $candidate['teacher_membership_id']) {
                $conflicts[] = array_merge($base, [
                    'conflict_type' => 'teacher_conflict',
                    'message' => sprintf(
                        'Teacher %s is already scheduled for %s (%s) from %s–%s.',
                        $existing->teacher?->user?->name ?? 'Assigned teacher',
                        $existing->course?->code ?? 'course',
                        $existing->section_code,
                        $existing->start_time,
                        $existing->end_time,
                    ),
                ]);
            }

            $exRoom = strtolower(trim($existing->room_number));
            $exBuilding = strtolower(trim((string) ($existing->building ?? '')));
            if ($exRoom === $candRoom && ($candBuilding === '' || $exBuilding === '' || $exBuilding === $candBuilding)) {
                $conflicts[] = array_merge($base, [
                    'conflict_type' => 'classroom_conflict',
                    'message' => sprintf(
                        'Room %s%s is already booked by %s (%s) from %s–%s.',
                        $existing->room_number,
                        $existing->building ? " ({$existing->building})" : '',
                        $existing->course?->code ?? 'course',
                        $existing->section_code,
                        $existing->start_time,
                        $existing->end_time,
                    ),
                ]);
            }

            if (strtolower(trim($existing->section_code)) === $candSection) {
                $conflicts[] = array_merge($base, [
                    'conflict_type' => 'section_conflict',
                    'message' => sprintf(
                        'Section %s already has %s scheduled from %s–%s.',
                        $existing->section_code,
                        $existing->course?->code ?? 'another class',
                        $existing->start_time,
                        $existing->end_time,
                    ),
                ]);
            }
        }

        return $conflicts;
    }

    /**
     * Scan an entire routine for any existing pairwise conflicts.
     *
     * @return list<array<string, mixed>>
     */
    public function scanRoutineConflicts(AcademicRoutine $routine): array
    {
        $entries = RoutineEntry::query()
            ->where('university_id', $routine->university_id)
            ->where('academic_routine_id', $routine->id)
            ->get();

        $all = [];
        $seenPairs = [];
        foreach ($entries as $entry) {
            $found = $this->detectConflicts($routine->university_id, [
                'semester_id' => $entry->semester_id,
                'course_offering_id' => $entry->course_offering_id,
                'teacher_membership_id' => $entry->teacher_membership_id,
                'section_code' => $entry->section_code,
                'day_of_week' => $entry->day_of_week,
                'start_time' => $entry->start_time,
                'end_time' => $entry->end_time,
                'room_number' => $entry->room_number,
                'building' => $entry->building,
            ], $entry->id);

            foreach ($found as $c) {
                $pair = [$entry->id, (string) $c['conflicting_entry_id'], (string) $c['conflict_type']];
                sort($pair);
                $key = implode('|', $pair);
                if (! isset($seenPairs[$key])) {
                    $seenPairs[$key] = true;
                    $c['entry_id'] = $entry->id;
                    $all[] = $c;
                }
            }
        }

        return $all;
    }

    /**
     * Create a routine entry with transaction + optional audited override.
     *
     * @param  array<string, mixed>  $data
     */
    public function createEntry(
        AcademicRoutine $routine,
        CourseOffering $offering,
        array $data,
        ?string $actorUserId = null,
        ?string $actorMembershipId = null,
        ?string $ip = null,
        ?string $userAgent = null,
    ): RoutineEntry {
        $entry = DB::transaction(function () use (
            $routine,
            $offering,
            $data,
            $actorUserId,
            $actorMembershipId,
            $ip,
            $userAgent
        ): RoutineEntry {
            $entry = RoutineEntry::create([
                'university_id' => $routine->university_id,
                'academic_routine_id' => $routine->id,
                'semester_id' => $routine->semester_id,
                'course_offering_id' => $offering->id,
                'course_id' => $offering->course_id,
                'teacher_membership_id' => (string) $data['teacher_membership_id'],
                'section_code' => (string) ($data['section_code'] ?? $offering->section_code),
                'day_of_week' => strtolower((string) $data['day_of_week']),
                'start_time' => (string) $data['start_time'],
                'end_time' => (string) $data['end_time'],
                'room_number' => (string) $data['room_number'],
                'building' => isset($data['building']) ? (string) $data['building'] : null,
                'entry_type' => (string) ($data['entry_type'] ?? 'lecture'),
                'notes' => isset($data['notes']) ? (string) $data['notes'] : null,
                'conflict_override_reason' => isset($data['override_reason']) ? (string) $data['override_reason'] : null,
            ]);

            if (! empty($data['override_reason'])) {
                AuditLog::create([
                    'university_id' => $routine->university_id,
                    'actor_user_id' => $actorUserId,
                    'actor_membership_id' => $actorMembershipId,
                    'action' => 'routine.conflict_overridden',
                    'auditable_type' => RoutineEntry::class,
                    'auditable_id' => $entry->id,
                    'metadata_json' => [
                        'routine_id' => $routine->id,
                        'course_offering_id' => $offering->id,
                        'override_reason' => (string) $data['override_reason'],
                    ],
                    'ip_address' => $ip,
                    'user_agent' => $userAgent,
                    'created_at' => now()->utc(),
                ]);
            }

            return $entry->load([
                'course:id,code,title',
                'courseOffering:id,section_code,batch_code,room_code',
                'teacher.user:id,name,avatar_file_id',
                'teacher.teacherProfile:id,membership_id,designation,office_room',
            ]);
        });

        if ($routine->status === 'published') {
            $this->notifyAffectedUsers($routine, [$entry], 'Academic class routine updated');
        }

        return $entry;
    }

    /**
     * Notify all affected enrolled students and assigned teachers when a routine is published or updated.
     *
     * @param  list<RoutineEntry>|Collection<int, RoutineEntry>  $entries
     */
    public function notifyAffectedUsers(
        AcademicRoutine $routine,
        array|Collection $entries,
        string $title = 'Academic routine published',
    ): int {
        $entryCollection = $entries instanceof Collection ? $entries : collect($entries);
        if ($entryCollection->isEmpty()) {
            return 0;
        }

        $offeringIds = $entryCollection->pluck('course_offering_id')->unique()->values()->all();
        $teacherMembershipIds = $entryCollection->pluck('teacher_membership_id')->unique()->values()->all();

        $studentEnrollments = CourseEnrollment::query()
            ->with('membership:id,user_id')
            ->where('university_id', $routine->university_id)
            ->whereIn('course_offering_id', $offeringIds)
            ->where('status', 'enrolled')
            ->get();

        $teacherMemberships = UniversityMembership::query()
            ->where('university_id', $routine->university_id)
            ->whereIn('id', $teacherMembershipIds)
            ->get(['id', 'user_id']);

        $recipients = [];
        foreach ($studentEnrollments as $enr) {
            if ($enr->membership !== null) {
                $recipients[$enr->membership->user_id] = $enr->membership->id;
            }
        }
        foreach ($teacherMemberships as $tm) {
            $recipients[$tm->user_id] = $tm->id;
        }

        $count = 0;
        $batchTag = now()->utc()->format('YmdHis');

        foreach ($recipients as $userId => $membershipId) {
            $this->notifications->dispatch(
                userId: (string) $userId,
                type: NotificationType::RoutineUpdated,
                title: $title,
                body: sprintf('%s has been updated. Check your Routine tab for latest class timings and rooms.', $routine->title),
                universityId: $routine->university_id,
                membershipId: (string) $membershipId,
                data: [
                    'routine_id' => $routine->id,
                    'semester_id' => $routine->semester_id,
                ],
                actionUrl: '/routine',
                idempotencyKey: sprintf('routine:%s:%s:%s', $routine->id, $userId, $batchTag),
            );
            $count++;
        }

        return $count;
    }

    /**
     * Build the full structured timetable payload (weekly grid, daily breaks, current & next class)
     * for either a student (enrolled offerings) or a teacher (assigned entries).
     *
     * @return array<string, mixed>
     */
    public function buildTimetablePayload(
        string $universityId,
        Collection $entries,
        string $displayTimezone = 'Asia/Dhaka',
    ): array {
        $tz = $displayTimezone !== '' ? $displayTimezone : 'Asia/Dhaka';
        $localNow = now()->utc()->setTimezone($tz);
        $todayDay = strtolower($localNow->format('l'));
        $nowMinutes = ((int) $localNow->format('H') * 60) + (int) $localNow->format('i');

        $serialized = $entries->map(function (RoutineEntry $entry): array {
            $startMins = $this->timeToMinutes($entry->start_time);
            $endMins = $this->timeToMinutes($entry->end_time);

            return [
                'id' => $entry->id,
                'academic_routine_id' => $entry->academic_routine_id,
                'routine_title' => $entry->routine?->title,
                'semester' => $entry->semester?->only(['id', 'code', 'name']),
                'course_offering_id' => $entry->course_offering_id,
                'course' => $entry->course?->only(['id', 'code', 'title', 'credits']),
                'section_code' => $entry->section_code,
                'day_of_week' => strtolower($entry->day_of_week),
                'start_time' => $entry->start_time,
                'end_time' => $entry->end_time,
                'start_minutes' => $startMins,
                'end_minutes' => $endMins,
                'duration_minutes' => max(0, $endMins - $startMins),
                'room_number' => $entry->room_number,
                'building' => $entry->building,
                'entry_type' => $entry->entry_type,
                'notes' => $entry->notes,
                'teacher' => [
                    'membership_id' => $entry->teacher_membership_id,
                    'name' => $entry->teacher?->user?->name,
                    'designation' => $entry->teacher?->teacherProfile?->designation,
                    'office_room' => $entry->teacher?->teacherProfile?->office_room,
                ],
            ];
        })->sortBy([
            fn (array $a) => array_search($a['day_of_week'], RoutineEntry::DAYS_OF_WEEK, true),
            fn (array $a) => $a['start_minutes'],
        ])->values();

        $weeklyGrid = [];
        $breaksByDay = [];
        foreach (RoutineEntry::DAYS_OF_WEEK as $day) {
            $dayClasses = $serialized->where('day_of_week', $day)->sortBy('start_minutes')->values()->all();
            $weeklyGrid[$day] = $dayClasses;

            $dayBreaks = [];
            for ($i = 0; $i < count($dayClasses) - 1; $i++) {
                $currEnd = $dayClasses[$i]['end_minutes'];
                $nextStart = $dayClasses[$i + 1]['start_minutes'];
                if ($nextStart > $currEnd) {
                    $dayBreaks[] = [
                        'after_entry_id' => $dayClasses[$i]['id'],
                        'before_entry_id' => $dayClasses[$i + 1]['id'],
                        'start_time' => $dayClasses[$i]['end_time'],
                        'end_time' => $dayClasses[$i + 1]['start_time'],
                        'duration_minutes' => $nextStart - $currEnd,
                    ];
                }
            }
            $breaksByDay[$day] = $dayBreaks;
        }

        $todayClasses = $weeklyGrid[$todayDay] ?? [];
        $currentClass = null;
        $nextClass = null;

        foreach ($todayClasses as $cls) {
            if ($nowMinutes >= $cls['start_minutes'] && $nowMinutes < $cls['end_minutes']) {
                $currentClass = array_merge($cls, [
                    'remaining_minutes' => $cls['end_minutes'] - $nowMinutes,
                ]);
            } elseif ($cls['start_minutes'] > $nowMinutes && $nextClass === null) {
                $nextClass = array_merge($cls, [
                    'starts_in_minutes' => $cls['start_minutes'] - $nowMinutes,
                    'day_offset' => 0,
                ]);
            }
        }

        // If no more classes today, look ahead across the next 7 days for next upcoming class
        if ($nextClass === null && $serialized->isNotEmpty()) {
            $todayIdx = (int) array_search($todayDay, RoutineEntry::DAYS_OF_WEEK, true);
            for ($offset = 1; $offset <= 7; $offset++) {
                $candidateDay = RoutineEntry::DAYS_OF_WEEK[($todayIdx + $offset) % 7];
                $dayList = $weeklyGrid[$candidateDay] ?? [];
                if ($dayList !== []) {
                    $first = $dayList[0];
                    $minsUntilMidnight = (24 * 60) - $nowMinutes;
                    $startsIn = $minsUntilMidnight + (($offset - 1) * 24 * 60) + $first['start_minutes'];
                    $nextClass = array_merge($first, [
                        'starts_in_minutes' => $startsIn,
                        'day_offset' => $offset,
                    ]);
                    break;
                }
            }
        }

        return [
            'display_timezone' => $tz,
            'server_now_utc' => now()->utc()->toIso8601ZuluString(),
            'today_day' => $todayDay,
            'current_time_local' => $localNow->format('H:i'),
            'current_class' => $currentClass,
            'next_class' => $nextClass,
            'today_classes' => $todayClasses,
            'weekly_grid' => $weeklyGrid,
            'breaks_by_day' => $breaksByDay,
            'total_classes' => $serialized->count(),
            'entries' => $serialized->all(),
        ];
    }

    public function timeToMinutes(string $hhmm): int
    {
        $parts = explode(':', $hhmm);

        return ((int) ($parts[0] ?? 0) * 60) + (int) ($parts[1] ?? 0);
    }
}
