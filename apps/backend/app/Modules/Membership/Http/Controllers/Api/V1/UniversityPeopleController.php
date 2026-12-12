<?php

declare(strict_types=1);

namespace App\Modules\Membership\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * University Admin management of teachers and students within the active university context.
 */
final class UniversityPeopleController extends Controller
{
    public function indexTeachers(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canManageMembers($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to manage university teachers.', 403);
        }

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = TeacherProfile::query()
            ->with(['membership.user:id,name,email,phone,status', 'membership.primaryRole:id,slug,name', 'department:id,code,name'])
            ->where('university_id', $context->requireUniversityId())
            ->orderBy('employee_id');

        if ($request->filled('department_id')) {
            $query->where('department_id', (string) $request->input('department_id'));
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'University teachers retrieved successfully.');
    }

    public function storeTeacher(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canManageMembers($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to manage university teachers.', 403);
        }

        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['nullable', 'string', 'min:8'],
            'employee_id' => ['required', 'string', 'max:64', Rule::unique('teacher_profiles', 'employee_id')->where('university_id', $universityId)],
            'department_id' => ['required', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'designation' => ['required', 'string', 'max:100'],
            'office_room' => ['nullable', 'string', 'max:60'],
            'specialization' => ['nullable', 'string', 'max:200'],
            'employment_type' => ['nullable', 'string', 'in:full_time,part_time,visiting'],
        ]);

        $profile = DB::transaction(function () use ($validated, $universityId, $context, $request): TeacherProfile {
            $email = strtolower(trim((string) $validated['email']));
            $user = User::query()->firstOrCreate(
                ['email' => $email],
                [
                    'name' => trim((string) $validated['name']),
                    'phone' => $validated['phone'] ?? null,
                    'preferred_timezone' => config('unichat.default_display_timezone', 'Asia/Dhaka'),
                    'status' => AccountStatus::Approved->value,
                    'email_verified_at' => now()->utc(),
                    'password' => (string) ($validated['password'] ?? Str::password(16)),
                ],
            );

            $teacherRole = Role::query()->where('scope_key', 'global')->where('slug', 'teacher')->firstOrFail();

            $membership = UniversityMembership::query()->updateOrCreate(
                ['university_id' => $universityId, 'user_id' => $user->id],
                [
                    'primary_role_id' => $teacherRole->id,
                    'status' => MembershipStatus::Approved,
                    'institutional_email' => $email,
                    'joined_at' => now()->utc(),
                    'verified_by_user_id' => $request->user()?->id,
                    'verified_at' => now()->utc(),
                ],
            );

            $profile = TeacherProfile::create([
                'university_id' => $universityId,
                'membership_id' => $membership->id,
                'employee_id' => trim((string) $validated['employee_id']),
                'department_id' => (string) $validated['department_id'],
                'designation' => trim((string) $validated['designation']),
                'office_room' => $validated['office_room'] ?? null,
                'specialization' => $validated['specialization'] ?? null,
                'employment_type' => (string) ($validated['employment_type'] ?? 'full_time'),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'teacher.created_by_admin',
                'auditable_type' => TeacherProfile::class,
                'auditable_id' => $profile->id,
                'after_json' => $profile->only(['employee_id', 'department_id', 'designation']),
                'created_at' => now()->utc(),
            ]);

            return $profile->load(['membership.user:id,name,email', 'department:id,code,name']);
        });

        return ApiResponse::created($profile, 'Teacher added successfully.');
    }

    public function updateTeacher(Request $request, string $membershipId, UniversityContext $context): JsonResponse
    {
        if (! $this->canManageMembers($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to manage university teachers.', 403);
        }

        $universityId = $context->requireUniversityId();
        $profile = TeacherProfile::query()
            ->where('university_id', $universityId)
            ->where('membership_id', $membershipId)
            ->first();

        if ($profile === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Teacher profile not found.', 404);
        }

        $validated = $request->validate([
            'department_id' => ['sometimes', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'designation' => ['sometimes', 'string', 'max:100'],
            'office_room' => ['nullable', 'string', 'max:60'],
            'specialization' => ['nullable', 'string', 'max:200'],
            'employment_type' => ['sometimes', 'string', 'in:full_time,part_time,visiting'],
        ]);

        $profile->update($validated);

        return ApiResponse::success($profile->fresh(['membership.user:id,name,email', 'department:id,code,name']), 'Teacher profile updated successfully.');
    }

    public function indexStudents(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canManageMembers($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to manage university students.', 403);
        }

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = StudentProfile::query()
            ->with(['membership.user:id,name,email,phone,status', 'membership.primaryRole:id,slug,name', 'department:id,code,name', 'program:id,code,name'])
            ->where('university_id', $context->requireUniversityId())
            ->orderBy('student_id');

        foreach (['department_id', 'program_id', 'batch_code', 'section_code', 'academic_status'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, (string) $request->input($filter));
            }
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'University students retrieved successfully.');
    }

    public function storeStudent(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canManageMembers($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to manage university students.', 403);
        }

        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['nullable', 'string', 'min:8'],
            'student_id' => ['required', 'string', 'max:64', Rule::unique('student_profiles', 'student_id')->where('university_id', $universityId)],
            'department_id' => ['required', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'program_id' => ['nullable', 'string', Rule::exists('academic_programs', 'id')->where('university_id', $universityId)],
            'batch_code' => ['required', 'string', 'max:32'],
            'section_code' => ['nullable', 'string', 'max:32'],
            'admission_year' => ['nullable', 'integer', 'min:1990', 'max:2100'],
            'current_semester_number' => ['nullable', 'integer', 'min:1', 'max:16'],
        ]);

        $profile = DB::transaction(function () use ($validated, $universityId, $context, $request): StudentProfile {
            $email = strtolower(trim((string) $validated['email']));
            $user = User::query()->firstOrCreate(
                ['email' => $email],
                [
                    'name' => trim((string) $validated['name']),
                    'phone' => $validated['phone'] ?? null,
                    'preferred_timezone' => config('unichat.default_display_timezone', 'Asia/Dhaka'),
                    'status' => AccountStatus::Approved->value,
                    'email_verified_at' => now()->utc(),
                    'password' => (string) ($validated['password'] ?? Str::password(16)),
                ],
            );

            $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

            $membership = UniversityMembership::query()->updateOrCreate(
                ['university_id' => $universityId, 'user_id' => $user->id],
                [
                    'primary_role_id' => $studentRole->id,
                    'status' => MembershipStatus::Approved,
                    'institutional_email' => $email,
                    'joined_at' => now()->utc(),
                    'verified_by_user_id' => $request->user()?->id,
                    'verified_at' => now()->utc(),
                ],
            );

            $profile = StudentProfile::create([
                'university_id' => $universityId,
                'membership_id' => $membership->id,
                'student_id' => trim((string) $validated['student_id']),
                'department_id' => (string) $validated['department_id'],
                'program_id' => $validated['program_id'] ?? null,
                'batch_code' => trim((string) $validated['batch_code']),
                'section_code' => $validated['section_code'] ?? null,
                'admission_year' => $validated['admission_year'] ?? null,
                'current_semester_number' => $validated['current_semester_number'] ?? null,
                'academic_status' => 'active',
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'student.created_by_admin',
                'auditable_type' => StudentProfile::class,
                'auditable_id' => $profile->id,
                'after_json' => $profile->only(['student_id', 'department_id', 'program_id', 'batch_code', 'section_code']),
                'created_at' => now()->utc(),
            ]);

            return $profile->load(['membership.user:id,name,email', 'department:id,code,name', 'program:id,code,name']);
        });

        return ApiResponse::created($profile, 'Student added successfully.');
    }

    public function updateStudent(Request $request, string $membershipId, UniversityContext $context): JsonResponse
    {
        if (! $this->canManageMembers($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to manage university students.', 403);
        }

        $universityId = $context->requireUniversityId();
        $profile = StudentProfile::query()
            ->where('university_id', $universityId)
            ->where('membership_id', $membershipId)
            ->first();

        if ($profile === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Student profile not found.', 404);
        }

        $validated = $request->validate([
            'department_id' => ['sometimes', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'program_id' => ['nullable', 'string', Rule::exists('academic_programs', 'id')->where('university_id', $universityId)],
            'batch_code' => ['sometimes', 'string', 'max:32'],
            'section_code' => ['nullable', 'string', 'max:32'],
            'current_semester_number' => ['nullable', 'integer', 'min:1', 'max:16'],
            'academic_status' => ['sometimes', 'string', 'in:active,probation,graduated,withdrawn'],
        ]);

        $profile->update($validated);

        return ApiResponse::success($profile->fresh(['membership.user:id,name,email', 'department:id,code,name', 'program:id,code,name']), 'Student profile updated successfully.');
    }

    private function canManageMembers(Request $request, UniversityContext $context): bool
    {
        return (bool) $request->user()?->is_super_admin || $context->hasPermission('memberships.manage');
    }
}
