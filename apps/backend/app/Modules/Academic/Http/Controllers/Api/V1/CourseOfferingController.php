<?php

declare(strict_types=1);

namespace App\Modules\Academic\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Services\CourseOfferingService;
use App\Modules\Administration\Models\AuditLog;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use RuntimeException;

final class CourseOfferingController extends Controller
{
    public function __construct(
        private readonly CourseOfferingService $service,
    ) {}

    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', CourseOffering::class);

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = CourseOffering::query()
            ->with([
                'course:id,code,title,credits',
                'semester:id,code,name',
                'academicSection:id,batch_code,code',
                'leadTeacher.user:id,name,email',
            ])
            ->withCount('enrollments')
            ->where('university_id', $context->requireUniversityId())
            ->latest('created_at');

        foreach (['course_id', 'semester_id', 'academic_section_id', 'section_code', 'lead_teacher_membership_id', 'status'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, (string) $request->input($filter));
            }
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Course offerings retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', CourseOffering::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'course_id' => ['required', 'string', Rule::exists('courses', 'id')->where('university_id', $universityId)],
            'semester_id' => ['required', 'string', Rule::exists('semesters', 'id')->where('university_id', $universityId)],
            'academic_section_id' => ['nullable', 'string', Rule::exists('academic_sections', 'id')->where('university_id', $universityId)],
            'section_code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('course_offerings', 'section_code')
                    ->where('university_id', $universityId)
                    ->where('course_id', (string) $request->input('course_id'))
                    ->where('semester_id', (string) $request->input('semester_id')),
            ],
            'batch_code' => ['nullable', 'string', 'max:32'],
            'lead_teacher_membership_id' => [
                'nullable',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
            'room_code' => ['nullable', 'string', 'max:60'],
            'schedule_json' => ['nullable', 'array'],
            'max_students' => ['nullable', 'integer', 'min:1', 'max:500'],
            'status' => ['nullable', 'string', 'in:planned,active,completed,cancelled'],
            'create_official_group' => ['nullable', 'boolean'],
        ]);

        $offering = $this->service->createOffering(
            universityId: $universityId,
            actorUserId: $request->user()?->id,
            actorMembershipId: $context->membershipId(),
            data: $validated,
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created($offering, 'Course offering created successfully.');
    }

    public function show(string $offeringId, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', CourseOffering::class);

        $offering = CourseOffering::query()
            ->with([
                'course:id,code,title,credits',
                'semester:id,code,name',
                'academicSection:id,batch_code,code',
                'leadTeacher.user:id,name,email',
                'groups:id,name,slug,join_policy,member_count',
            ])
            ->withCount('enrollments')
            ->where('university_id', $context->requireUniversityId())
            ->find($offeringId);

        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found.', 404);
        }

        return ApiResponse::success($offering, 'Course offering retrieved successfully.');
    }

    public function update(Request $request, string $offeringId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $offering = CourseOffering::query()->where('university_id', $universityId)->find($offeringId);

        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found.', 404);
        }

        Gate::authorize('manage', $offering);

        $validated = $request->validate([
            'academic_section_id' => ['nullable', 'string', Rule::exists('academic_sections', 'id')->where('university_id', $universityId)],
            'lead_teacher_membership_id' => [
                'nullable',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
            'room_code' => ['nullable', 'string', 'max:60'],
            'schedule_json' => ['nullable', 'array'],
            'max_students' => ['nullable', 'integer', 'min:1', 'max:500'],
            'status' => ['sometimes', 'string', 'in:planned,active,completed,cancelled'],
        ]);

        $offering->update($validated);

        return ApiResponse::success($offering->fresh(['course:id,code,title', 'semester:id,code,name']), 'Course offering updated successfully.');
    }

    public function destroy(string $offeringId, UniversityContext $context): JsonResponse
    {
        $offering = CourseOffering::query()->where('university_id', $context->requireUniversityId())->find($offeringId);
        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found.', 404);
        }

        Gate::authorize('manage', $offering);
        $offering->delete();

        return ApiResponse::success(null, 'Course offering archived successfully.');
    }

    public function indexEnrollments(Request $request, string $offeringId, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', CourseEnrollment::class);
        $universityId = $context->requireUniversityId();

        $offering = CourseOffering::query()->where('university_id', $universityId)->find($offeringId);
        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found.', 404);
        }

        $perPage = min(max(1, (int) $request->integer('per_page', 50)), 100);
        $enrollments = CourseEnrollment::query()
            ->with(['membership.user:id,name,email', 'membership.studentProfile:id,membership_id,student_id,batch_code,section_code'])
            ->where('university_id', $universityId)
            ->where('course_offering_id', $offering->id)
            ->latest('enrolled_at')
            ->paginate($perPage);

        return ApiResponse::paginatedOffset($enrollments, null, 'Course enrollments retrieved successfully.');
    }

    public function enroll(Request $request, string $offeringId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $offering = CourseOffering::query()->where('university_id', $universityId)->find($offeringId);

        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found.', 404);
        }

        Gate::authorize('manageEnrollments', $offering);

        $validated = $request->validate([
            'membership_ids' => ['required', 'array', 'min:1', 'max:200'],
            'membership_ids.*' => [
                'required',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
            'enrollment_role' => ['nullable', 'string', 'in:student,teaching_assistant,co_teacher'],
            'sync_course_groups' => ['nullable', 'boolean'],
        ]);

        try {
            $enrolled = $this->service->enrollMembers(
                offering: $offering,
                membershipIds: $validated['membership_ids'],
                enrollmentRole: (string) ($validated['enrollment_role'] ?? 'student'),
                syncCourseGroups: (bool) ($validated['sync_course_groups'] ?? true),
                actorUserId: $request->user()?->id,
                actorMembershipId: $context->membershipId(),
                ip: $request->ip(),
                userAgent: $request->userAgent(),
            );
        } catch (RuntimeException $e) {
            return ApiResponse::error('CAPACITY_EXCEEDED', $e->getMessage(), 409);
        }

        return ApiResponse::created([
            'course_offering_id' => $offering->id,
            'enrolled_count' => count($enrolled),
            'enrollments' => $enrolled,
        ], 'Members enrolled successfully.');
    }

    public function dropEnrollment(Request $request, string $offeringId, string $enrollmentId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $offering = CourseOffering::query()->where('university_id', $universityId)->find($offeringId);

        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found.', 404);
        }

        Gate::authorize('manageEnrollments', $offering);

        $enrollment = CourseEnrollment::query()
            ->where('university_id', $universityId)
            ->where('course_offering_id', $offering->id)
            ->find($enrollmentId);

        if ($enrollment === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Enrollment record not found.', 404);
        }

        DB::transaction(function () use ($enrollment, $universityId, $context, $request): void {
            $enrollment->update([
                'status' => 'dropped',
                'dropped_at' => now()->utc(),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'course_offering.member.dropped',
                'auditable_type' => CourseEnrollment::class,
                'auditable_id' => $enrollment->id,
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success(null, 'Enrollment marked as dropped.');
    }
}
