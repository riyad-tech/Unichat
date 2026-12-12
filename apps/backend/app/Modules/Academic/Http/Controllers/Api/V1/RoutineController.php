<?php

declare(strict_types=1);

namespace App\Modules\Academic\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\AcademicRoutine;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\RoutineEntry;
use App\Modules\Academic\Services\RoutineService;
use App\Modules\Administration\Models\AuditLog;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class RoutineController extends Controller
{
    public function __construct(
        private readonly RoutineService $service,
    ) {}

    /**
     * Student personal academic routine (strictly derived from enrolled course offerings & published routines).
     */
    public function studentRoutine(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'Approved university membership required.', 403);
        }

        $enrolledOfferingIds = CourseEnrollment::query()
            ->where('university_id', $universityId)
            ->where('membership_id', $membershipId)
            ->where('status', 'enrolled')
            ->pluck('course_offering_id')
            ->all();

        $entriesQuery = RoutineEntry::query()
            ->with([
                'routine:id,title,status,semester_id',
                'semester:id,code,name',
                'course:id,code,title,credits',
                'teacher.user:id,name,avatar_file_id',
                'teacher.teacherProfile:id,membership_id,designation,office_room',
            ])
            ->where('university_id', $universityId)
            ->whereIn('course_offering_id', $enrolledOfferingIds)
            ->whereHas('routine', static fn ($q) => $q->where('status', 'published'));

        if ($request->filled('semester_id')) {
            $entriesQuery->where('semester_id', (string) $request->query('semester_id'));
        }

        $tz = (string) ($request->user()?->preferred_timezone ?? 'Asia/Dhaka');
        $payload = $this->service->buildTimetablePayload($universityId, $entriesQuery->get(), $tz);

        return ApiResponse::success($payload, 'Student academic routine retrieved.');
    }

    /**
     * Teacher teaching timetable (derived from published routine entries assigned to this teacher).
     */
    public function teacherRoutine(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'Approved university membership required.', 403);
        }

        $entriesQuery = RoutineEntry::query()
            ->with([
                'routine:id,title,status,semester_id',
                'semester:id,code,name',
                'course:id,code,title,credits',
                'teacher.user:id,name,avatar_file_id',
                'teacher.teacherProfile:id,membership_id,designation,office_room',
            ])
            ->where('university_id', $universityId)
            ->where('teacher_membership_id', $membershipId)
            ->whereHas('routine', static fn ($q) => $q->where('status', 'published'));

        if ($request->filled('semester_id')) {
            $entriesQuery->where('semester_id', (string) $request->query('semester_id'));
        }

        $tz = (string) ($request->user()?->preferred_timezone ?? 'Asia/Dhaka');
        $payload = $this->service->buildTimetablePayload($universityId, $entriesQuery->get(), $tz);

        return ApiResponse::success($payload, 'Teacher routine retrieved.');
    }

    /**
     * Admin / Staff list of university routines.
     */
    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', AcademicRoutine::class);
        $universityId = $context->requireUniversityId();

        $query = AcademicRoutine::query()
            ->with([
                'semester:id,code,name',
                'department:id,code,name',
                'entries.course:id,code,title',
                'entries.teacher.user:id,name',
            ])
            ->withCount('entries')
            ->where('university_id', $universityId);

        if ($request->filled('semester_id')) {
            $query->where('semester_id', (string) $request->query('semester_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        $routines = $query->latest('created_at')->get();

        return ApiResponse::success($routines, 'Academic routines retrieved.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', AcademicRoutine::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'semester_id' => [
                'required',
                'string',
                Rule::exists('semesters', 'id')->where('university_id', $universityId),
            ],
            'department_id' => [
                'nullable',
                'string',
                Rule::exists('departments', 'id')->where('university_id', $universityId),
            ],
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:1000'],
            'status' => ['sometimes', 'string', 'in:draft,published'],
        ]);

        $status = (string) ($validated['status'] ?? 'draft');
        $routine = AcademicRoutine::create([
            'university_id' => $universityId,
            'semester_id' => (string) $validated['semester_id'],
            'department_id' => $validated['department_id'] ?? null,
            'title' => (string) $validated['title'],
            'description' => $validated['description'] ?? null,
            'status' => $status,
            'published_at' => $status === 'published' ? now()->utc() : null,
            'created_by_user_id' => $request->user()?->id,
            'updated_by_user_id' => $request->user()?->id,
        ]);

        return ApiResponse::created(
            $routine->load(['semester:id,code,name', 'department:id,code,name']),
            'Academic routine created.',
        );
    }

    public function show(string $routineId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()
            ->with([
                'semester:id,code,name',
                'department:id,code,name',
                'entries.course:id,code,title',
                'entries.courseOffering:id,section_code,batch_code,room_code',
                'entries.teacher.user:id,name',
                'entries.teacher.teacherProfile:id,membership_id,designation',
            ])
            ->where('university_id', $universityId)
            ->find($routineId);

        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }

        Gate::authorize('manage', $routine);

        return ApiResponse::success([
            'routine' => $routine,
            'conflicts' => $this->service->scanRoutineConflicts($routine),
        ], 'Academic routine retrieved.');
    }

    public function update(Request $request, string $routineId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);

        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }

        Gate::authorize('manage', $routine);

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:1000'],
            'department_id' => [
                'nullable',
                'string',
                Rule::exists('departments', 'id')->where('university_id', $universityId),
            ],
            'status' => ['sometimes', 'string', 'in:draft,published,archived'],
        ]);

        $wasPublished = $routine->status === 'published';
        $routine->fill($validated);
        $routine->updated_by_user_id = $request->user()?->id;

        if (($validated['status'] ?? null) === 'published' && $routine->published_at === null) {
            $routine->published_at = now()->utc();
        }
        $routine->save();

        $notified = 0;
        if ($routine->status === 'published' && (! $wasPublished || isset($validated['title']))) {
            $notified = $this->service->notifyAffectedUsers($routine, $routine->entries()->get(), 'Academic routine updated');
        }

        return ApiResponse::success([
            'routine' => $routine->fresh(['semester:id,code,name', 'department:id,code,name']),
            'notified_users' => $notified,
        ], 'Academic routine updated.');
    }

    public function publish(Request $request, string $routineId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);

        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }

        Gate::authorize('manage', $routine);

        $routine->update([
            'status' => 'published',
            'published_at' => now()->utc(),
            'updated_by_user_id' => $request->user()?->id,
        ]);

        $notified = $this->service->notifyAffectedUsers(
            $routine,
            $routine->entries()->get(),
            'New academic routine published',
        );

        AuditLog::create([
            'university_id' => $universityId,
            'actor_user_id' => $request->user()?->id,
            'actor_membership_id' => $context->membershipId(),
            'action' => 'routine.published',
            'auditable_type' => AcademicRoutine::class,
            'auditable_id' => $routine->id,
            'metadata_json' => ['notified_users' => $notified],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::success([
            'routine' => $routine->fresh(['semester:id,code,name']),
            'notified_users' => $notified,
        ], 'Academic routine published and affected members notified.');
    }

    public function destroy(string $routineId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);

        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }

        Gate::authorize('manage', $routine);
        $routine->delete();

        return ApiResponse::success(null, 'Academic routine deleted.');
    }

    public function conflicts(string $routineId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);

        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }

        Gate::authorize('manage', $routine);

        return ApiResponse::success($this->service->scanRoutineConflicts($routine), 'Routine conflicts scanned.');
    }

    public function storeEntry(Request $request, string $routineId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);

        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }

        Gate::authorize('manage', $routine);

        $validated = $request->validate([
            'course_offering_id' => [
                'required',
                'string',
                Rule::exists('course_offerings', 'id')->where('university_id', $universityId),
            ],
            'teacher_membership_id' => [
                'nullable',
                'string',
                Rule::exists('university_memberships', 'id')->where('university_id', $universityId),
            ],
            'section_code' => ['nullable', 'string', 'max:32'],
            'day_of_week' => ['required', 'string', Rule::in(RoutineEntry::DAYS_OF_WEEK)],
            'start_time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'end_time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'room_number' => ['required', 'string', 'max:60'],
            'building' => ['nullable', 'string', 'max:100'],
            'entry_type' => ['sometimes', 'string', 'in:lecture,lab,tutorial,seminar'],
            'notes' => ['nullable', 'string', 'max:500'],
            'override_conflicts' => ['sometimes', 'boolean'],
            'override_reason' => ['nullable', 'string', 'max:300'],
        ]);

        if ($this->service->timeToMinutes((string) $validated['end_time']) <= $this->service->timeToMinutes((string) $validated['start_time'])) {
            return ApiResponse::error('VALIDATION_FAILED', 'End time must be after start time.', 422);
        }

        $offering = CourseOffering::query()->where('university_id', $universityId)->findOrFail((string) $validated['course_offering_id']);
        $teacherId = (string) ($validated['teacher_membership_id'] ?? $offering->lead_teacher_membership_id ?? '');
        if ($teacherId === '') {
            return ApiResponse::error('VALIDATION_FAILED', 'A teacher must be assigned to this routine entry.', 422);
        }

        $sectionCode = (string) ($validated['section_code'] ?? $offering->section_code);
        $conflicts = $this->service->detectConflicts($universityId, [
            'semester_id' => $routine->semester_id,
            'course_offering_id' => $offering->id,
            'teacher_membership_id' => $teacherId,
            'section_code' => $sectionCode,
            'day_of_week' => (string) $validated['day_of_week'],
            'start_time' => (string) $validated['start_time'],
            'end_time' => (string) $validated['end_time'],
            'room_number' => (string) $validated['room_number'],
            'building' => $validated['building'] ?? null,
        ]);

        $override = (bool) ($validated['override_conflicts'] ?? false);
        $overrideReason = trim((string) ($validated['override_reason'] ?? ''));

        if ($conflicts !== [] && (! $override || $overrideReason === '')) {
            return ApiResponse::error(
                'SCHEDULE_CONFLICT',
                'Routine schedule conflict detected. Resolve the conflict or provide an authorized override reason.',
                422,
                ['conflicts' => $conflicts],
            );
        }

        $entry = $this->service->createEntry(
            routine: $routine,
            offering: $offering,
            data: array_merge($validated, [
                'teacher_membership_id' => $teacherId,
                'section_code' => $sectionCode,
                'override_reason' => $conflicts !== [] ? $overrideReason : null,
            ]),
            actorUserId: $request->user()?->id,
            actorMembershipId: $context->membershipId(),
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created([
            'entry' => $entry,
            'overridden_conflicts' => $conflicts,
        ], 'Routine entry added.');
    }

    public function updateEntry(Request $request, string $routineId, string $entryId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);
        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }
        Gate::authorize('manage', $routine);

        $entry = RoutineEntry::query()
            ->where('university_id', $universityId)
            ->where('academic_routine_id', $routine->id)
            ->find($entryId);
        if ($entry === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Routine entry not found.', 404);
        }

        $validated = $request->validate([
            'teacher_membership_id' => [
                'sometimes',
                'string',
                Rule::exists('university_memberships', 'id')->where('university_id', $universityId),
            ],
            'section_code' => ['sometimes', 'string', 'max:32'],
            'day_of_week' => ['sometimes', 'string', Rule::in(RoutineEntry::DAYS_OF_WEEK)],
            'start_time' => ['sometimes', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'end_time' => ['sometimes', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'room_number' => ['sometimes', 'string', 'max:60'],
            'building' => ['nullable', 'string', 'max:100'],
            'entry_type' => ['sometimes', 'string', 'in:lecture,lab,tutorial,seminar'],
            'notes' => ['nullable', 'string', 'max:500'],
            'override_conflicts' => ['sometimes', 'boolean'],
            'override_reason' => ['nullable', 'string', 'max:300'],
        ]);

        $nextStart = (string) ($validated['start_time'] ?? $entry->start_time);
        $nextEnd = (string) ($validated['end_time'] ?? $entry->end_time);
        if ($this->service->timeToMinutes($nextEnd) <= $this->service->timeToMinutes($nextStart)) {
            return ApiResponse::error('VALIDATION_FAILED', 'End time must be after start time.', 422);
        }

        $conflicts = $this->service->detectConflicts($universityId, [
            'semester_id' => $routine->semester_id,
            'course_offering_id' => $entry->course_offering_id,
            'teacher_membership_id' => (string) ($validated['teacher_membership_id'] ?? $entry->teacher_membership_id),
            'section_code' => (string) ($validated['section_code'] ?? $entry->section_code),
            'day_of_week' => (string) ($validated['day_of_week'] ?? $entry->day_of_week),
            'start_time' => $nextStart,
            'end_time' => $nextEnd,
            'room_number' => (string) ($validated['room_number'] ?? $entry->room_number),
            'building' => array_key_exists('building', $validated) ? $validated['building'] : $entry->building,
        ], $entry->id);

        $override = (bool) ($validated['override_conflicts'] ?? false);
        $overrideReason = trim((string) ($validated['override_reason'] ?? ''));
        if ($conflicts !== [] && (! $override || $overrideReason === '')) {
            return ApiResponse::error(
                'SCHEDULE_CONFLICT',
                'Routine schedule conflict detected.',
                422,
                ['conflicts' => $conflicts],
            );
        }

        $entry->fill($validated);
        if ($conflicts !== []) {
            $entry->conflict_override_reason = $overrideReason;
            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'routine.conflict_overridden',
                'auditable_type' => RoutineEntry::class,
                'auditable_id' => $entry->id,
                'metadata_json' => ['override_reason' => $overrideReason],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);
        }
        $entry->save();

        if ($routine->status === 'published') {
            $this->service->notifyAffectedUsers($routine, [$entry], 'Academic class routine updated');
        }

        return ApiResponse::success(
            $entry->fresh(['course:id,code,title', 'teacher.user:id,name']),
            'Routine entry updated.',
        );
    }

    public function destroyEntry(string $routineId, string $entryId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $routine = AcademicRoutine::query()->where('university_id', $universityId)->find($routineId);
        if ($routine === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic routine not found.', 404);
        }
        Gate::authorize('manage', $routine);

        $entry = RoutineEntry::query()
            ->where('university_id', $universityId)
            ->where('academic_routine_id', $routine->id)
            ->find($entryId);
        if ($entry === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Routine entry not found.', 404);
        }

        $entry->delete();

        if ($routine->status === 'published') {
            $this->service->notifyAffectedUsers($routine, [$entry], 'Academic class routine updated');
        }

        return ApiResponse::success(null, 'Routine entry deleted.');
    }
}
