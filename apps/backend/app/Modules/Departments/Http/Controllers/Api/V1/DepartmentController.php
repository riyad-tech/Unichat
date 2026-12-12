<?php

declare(strict_types=1);

namespace App\Modules\Departments\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Departments\Models\Department;
use App\Modules\Departments\Models\Faculty;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class DepartmentController extends Controller
{
    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Department::class);

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = Department::query()
            ->with('faculty:id,code,name')
            ->withCount(['programs', 'courses'])
            ->where('university_id', $context->requireUniversityId())
            ->orderBy('name');

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        if ($request->filled('search')) {
            $term = '%'.trim((string) $request->input('search')).'%';
            $query->where(static function ($q) use ($term): void {
                $q->where('name', 'like', $term)->orWhere('code', 'like', $term);
            });
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Departments retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', Department::class);

        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'faculty_id' => [
                'nullable',
                'string',
                Rule::exists('faculties', 'id')->where('university_id', $universityId),
            ],
            'code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('departments', 'code')->where('university_id', $universityId),
            ],
            'name' => ['required', 'string', 'max:200'],
            'short_name' => ['nullable', 'string', 'max:60'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $department = DB::transaction(function () use ($validated, $universityId, $context, $request): Department {
            $dept = Department::create([
                'university_id' => $universityId,
                'faculty_id' => $validated['faculty_id'] ?? null,
                'code' => strtoupper(trim((string) $validated['code'])),
                'name' => trim((string) $validated['name']),
                'short_name' => isset($validated['short_name']) ? trim((string) $validated['short_name']) : null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'department.created',
                'auditable_type' => Department::class,
                'auditable_id' => $dept->id,
                'after_json' => $dept->only(['code', 'name', 'short_name', 'is_active']),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $dept;
        });

        return ApiResponse::created($department, 'Department created successfully.');
    }

    public function show(string $departmentId, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Department::class);

        $department = Department::query()
            ->with(['faculty:id,code,name', 'programs'])
            ->withCount(['courses', 'studentProfiles', 'teacherProfiles'])
            ->where('university_id', $context->requireUniversityId())
            ->find($departmentId);

        if ($department === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Department not found.', 404);
        }

        return ApiResponse::success($department, 'Department retrieved successfully.');
    }

    public function update(Request $request, string $departmentId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $department = Department::query()->where('university_id', $universityId)->find($departmentId);

        if ($department === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Department not found.', 404);
        }

        Gate::authorize('manage', $department);

        $validated = $request->validate([
            'faculty_id' => [
                'nullable',
                'string',
                Rule::exists('faculties', 'id')->where('university_id', $universityId),
            ],
            'code' => [
                'sometimes',
                'string',
                'max:32',
                Rule::unique('departments', 'code')->where('university_id', $universityId)->ignore($department->id),
            ],
            'name' => ['sometimes', 'string', 'max:200'],
            'short_name' => ['nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $updated = DB::transaction(function () use ($department, $validated, $universityId, $context, $request): Department {
            $before = $department->only(['faculty_id', 'code', 'name', 'short_name', 'is_active']);
            if (array_key_exists('code', $validated)) {
                $validated['code'] = strtoupper(trim((string) $validated['code']));
            }

            $department->update($validated);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'department.updated',
                'auditable_type' => Department::class,
                'auditable_id' => $department->id,
                'before_json' => $before,
                'after_json' => $department->fresh()?->only(['faculty_id', 'code', 'name', 'short_name', 'is_active']),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $department->fresh();
        });

        return ApiResponse::success($updated, 'Department updated successfully.');
    }

    public function destroy(Request $request, string $departmentId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $department = Department::query()->where('university_id', $universityId)->find($departmentId);

        if ($department === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Department not found.', 404);
        }

        Gate::authorize('manage', $department);

        DB::transaction(function () use ($department, $universityId, $context, $request): void {
            $department->delete();

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'department.deleted',
                'auditable_type' => Department::class,
                'auditable_id' => $department->id,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success(null, 'Department archived successfully.');
    }

    public function storeFaculty(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', Department::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('faculties', 'code')->where('university_id', $universityId)],
            'name' => ['required', 'string', 'max:200'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $faculty = Faculty::create([
            'university_id' => $universityId,
            'code' => strtoupper(trim((string) $validated['code'])),
            'name' => trim((string) $validated['name']),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return ApiResponse::created($faculty, 'Faculty created successfully.');
    }
}
