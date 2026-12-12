<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\CalendarEventUserState;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Notices\Models\NoticeTargetGroup;
use App\Modules\Notices\Models\NoticeUserState;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class AcademicCalendarEventController extends Controller
{
    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', AcademicCalendarEvent::class);
        $universityId = $context->requireUniversityId();
        $perPage = min(max(1, (int) $request->integer('per_page', 50)), 100);

        $query = AcademicCalendarEvent::query()
            ->with(['courseOffering.course:id,code,title', 'group:id,name,type'])
            ->where('university_id', $universityId)
            ->orderBy('starts_at');

        // Restrict non-admin members strictly to university-wide events and their own groups/offerings/department
        $canViewAll = (bool) $request->user()?->is_super_admin || $context->hasPermission('calendar.manage');
        $membership = $context->membership();
        if (! $canViewAll && $membership !== null) {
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

            $noticeIds = $joinedGroupIds !== []
                ? NoticeTargetGroup::query()
                    ->where('university_id', $universityId)
                    ->whereIn('group_id', $joinedGroupIds)
                    ->pluck('notice_id')
                    ->unique()
                    ->values()
                    ->all()
                : [];

            $deptId = $membership->studentProfile?->department_id ?? $membership->teacherProfile?->department_id;

            $query->where(static function ($q) use ($joinedGroupIds, $enrolledOfferingIds, $noticeIds, $deptId): void {
                $q->where(static function ($wide): void {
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
                if ($deptId !== null) {
                    $q->orWhere(static function ($dq) use ($deptId): void {
                        $dq->where('department_id', $deptId)
                            ->whereNull('group_id')
                            ->whereNull('course_offering_id');
                    });
                }
                if ($noticeIds !== []) {
                    $q->orWhere(static function ($nq) use ($noticeIds): void {
                        $nq->where('source_type', 'academic_notice')
                            ->whereIn('source_id', $noticeIds);
                    });
                }
            });
        }

        if ($request->filled('event_type')) {
            $query->where('event_type', (string) $request->input('event_type'));
        }

        if ($request->filled('from')) {
            $query->where('starts_at', '>=', Carbon::parse((string) $request->input('from'))->utc());
        }

        if ($request->filled('to')) {
            $query->where('starts_at', '<=', Carbon::parse((string) $request->input('to'))->utc());
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Academic calendar events retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', AcademicCalendarEvent::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'event_type' => ['required', 'string', Rule::in(AcademicCalendarEvent::EVENT_TYPES)],
            'title' => ['required', 'string', 'min:2', 'max:240'],
            'description' => ['nullable', 'string', 'max:5000'],
            'location' => ['nullable', 'string', 'max:160'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'is_all_day' => ['nullable', 'boolean'],
            'department_id' => ['nullable', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'course_offering_id' => ['nullable', 'string', Rule::exists('course_offerings', 'id')->where('university_id', $universityId)],
            'group_id' => ['nullable', 'string', Rule::exists('groups', 'id')->where('university_id', $universityId)],
        ]);

        $event = DB::transaction(function () use ($validated, $universityId, $context, $request): AcademicCalendarEvent {
            $event = AcademicCalendarEvent::create([
                'university_id' => $universityId,
                'event_type' => (string) $validated['event_type'],
                'title' => trim((string) $validated['title']),
                'description' => $validated['description'] ?? null,
                'location' => $validated['location'] ?? null,
                'starts_at' => Carbon::parse((string) $validated['starts_at'])->utc(),
                'ends_at' => isset($validated['ends_at']) ? Carbon::parse((string) $validated['ends_at'])->utc() : null,
                'is_all_day' => (bool) ($validated['is_all_day'] ?? false),
                'department_id' => $validated['department_id'] ?? null,
                'course_offering_id' => $validated['course_offering_id'] ?? null,
                'group_id' => $validated['group_id'] ?? null,
                'created_by_membership_id' => $context->membershipId(),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'calendar_event.created',
                'auditable_type' => AcademicCalendarEvent::class,
                'auditable_id' => $event->id,
                'after_json' => $event->only(['event_type', 'title', 'starts_at', 'ends_at']),
                'created_at' => now()->utc(),
            ]);

            return $event;
        });

        return ApiResponse::created($event, 'Academic calendar event created successfully.');
    }

    public function update(Request $request, string $eventId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $event = AcademicCalendarEvent::query()->where('university_id', $universityId)->find($eventId);

        if ($event === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic calendar event not found.', 404);
        }

        Gate::authorize('manage', $event);

        $validated = $request->validate([
            'event_type' => ['sometimes', 'string', Rule::in(AcademicCalendarEvent::EVENT_TYPES)],
            'title' => ['sometimes', 'string', 'min:2', 'max:240'],
            'description' => ['nullable', 'string', 'max:5000'],
            'location' => ['nullable', 'string', 'max:160'],
            'starts_at' => ['sometimes', 'date'],
            'ends_at' => ['nullable', 'date'],
            'is_all_day' => ['sometimes', 'boolean'],
        ]);

        $updated = DB::transaction(function () use ($event, $validated): AcademicCalendarEvent {
            if (array_key_exists('starts_at', $validated)) {
                $validated['starts_at'] = Carbon::parse((string) $validated['starts_at'])->utc();
            }
            if (array_key_exists('ends_at', $validated) && $validated['ends_at'] !== null) {
                $validated['ends_at'] = Carbon::parse((string) $validated['ends_at'])->utc();
            }

            $event->update($validated);
            $event->refresh();

            // Reschedule any pending offset-based reminders attached to this calendar event
            if (array_key_exists('starts_at', $validated)) {
                $pending = Reminder::query()
                    ->where('remindable_type', 'academic_calendar_event')
                    ->where('remindable_id', $event->id)
                    ->where('status', 'pending')
                    ->whereNotNull('offset_minutes')
                    ->get();

                foreach ($pending as $rem) {
                    $newRemindAt = $event->starts_at->copy()->utc()->subMinutes((int) $rem->offset_minutes);
                    $rem->update(['remind_at' => $newRemindAt]);
                }
            }

            return $event;
        });

        return ApiResponse::success($updated, 'Academic calendar event updated successfully.');
    }

    public function destroy(Request $request, string $eventId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $event = AcademicCalendarEvent::query()->where('university_id', $universityId)->find($eventId);

        if ($event === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic calendar event not found.', 404);
        }

        Gate::authorize('manage', $event);

        DB::transaction(function () use ($event, $request, $context): void {
            $event->delete();

            Reminder::query()
                ->where('remindable_type', 'academic_calendar_event')
                ->where('remindable_id', $event->id)
                ->where('status', 'pending')
                ->update(['status' => 'cancelled']);

            AuditLog::create([
                'university_id' => $event->university_id,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'calendar_event.deleted',
                'auditable_type' => AcademicCalendarEvent::class,
                'auditable_id' => $event->id,
                'before_json' => ['title' => $event->title, 'event_type' => $event->event_type],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success(null, 'Academic calendar event removed successfully.');
    }

    public function toggleComplete(Request $request, string $eventId, UniversityContext $context): JsonResponse
    {
        return $this->mutateUserState($request, $eventId, $context, 'completed');
    }

    public function toggleSave(Request $request, string $eventId, UniversityContext $context): JsonResponse
    {
        return $this->mutateUserState($request, $eventId, $context, 'saved');
    }

    private function mutateUserState(Request $request, string $eventId, UniversityContext $context, string $kind): JsonResponse
    {
        $membershipId = $context->membershipId();
        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $event = AcademicCalendarEvent::query()->where('university_id', $universityId)->find($eventId);

        if ($event === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic calendar event not found.', 404);
        }

        $state = DB::transaction(function () use ($request, $event, $universityId, $membershipId, $kind): CalendarEventUserState {
            $now = now()->utc();
            $state = CalendarEventUserState::query()->firstOrNew([
                'university_id' => $universityId,
                'calendar_event_id' => $event->id,
                'membership_id' => $membershipId,
            ]);

            if ($kind === 'completed') {
                $next = $request->has('is_completed') ? $request->boolean('is_completed') : ! $state->is_completed;
                $state->is_completed = $next;
                $state->completed_at = $next ? $now : null;
            } else {
                $next = $request->has('is_saved') ? $request->boolean('is_saved') : ! $state->is_saved;
                $state->is_saved = $next;
                $state->saved_at = $next ? $now : null;
            }
            $state->save();

            // Keep Notice Center state in sync when this calendar event came from an academic notice
            if ($event->source_type === 'academic_notice' && $event->source_id !== null) {
                $noticeState = NoticeUserState::query()->firstOrNew([
                    'university_id' => $universityId,
                    'notice_id' => $event->source_id,
                    'membership_id' => $membershipId,
                ]);
                if ($kind === 'completed') {
                    $noticeState->is_completed = $state->is_completed;
                    $noticeState->completed_at = $state->completed_at;
                } else {
                    $noticeState->is_saved = $state->is_saved;
                    $noticeState->saved_at = $state->saved_at;
                }
                $noticeState->save();
            }

            return $state;
        });

        return ApiResponse::success([
            'calendar_event_id' => $event->id,
            'is_completed' => $state->is_completed,
            'completed_at' => $state->completed_at?->utc()->toIso8601ZuluString(),
            'is_saved' => $state->is_saved,
            'saved_at' => $state->saved_at?->utc()->toIso8601ZuluString(),
        ], 'Calendar event state updated successfully.');
    }
}
