<?php

declare(strict_types=1);

namespace App\Modules\Academic\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\Course;
use App\Modules\Administration\Models\AuditLog;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class CourseController extends Controller
{
    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Course::class);

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = Course::query()
            ->with(['department:id,code,name', 'program:id,code,name'])
            ->withCount('offerings')
            ->where('university_id', $context->requireUniversityId())
            ->orderBy('code');

        if ($request->filled('department_id')) {
            $query->where('department_id', (string) $request->input('department_id'));
        }

        if ($request->filled('program_id')) {
            $query->where('program_id', (string) $request->input('program_id'));
        }

        if ($request->filled('search')) {
            $term = '%'.trim((string) $request->input('search')).'%';
            $query->where(static function ($q) use ($term): void {
                $q->where('code', 'like', $term)->orWhere('title', 'like', $term);
            });
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Courses retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', Course::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'department_id' => ['required', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'program_id' => ['nullable', 'string', Rule::exists('academic_programs', 'id')->where('university_id', $universityId)],
            'code' => ['required', 'string', 'max:32', Rule::unique('courses', 'code')->where('university_id', $universityId)],
            'title' => ['required', 'string', 'max:200'],
            'credits' => ['nullable', 'numeric', 'min:0.5', 'max:12'],
            'description' => ['nullable', 'string'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $course = DB::transaction(function () use ($validated, $universityId, $context, $request): Course {
            $course = Course::create([
                'university_id' => $universityId,
                'department_id' => (string) $validated['department_id'],
                'program_id' => $validated['program_id'] ?? null,
                'code' => strtoupper(trim((string) $validated['code'])),
                'title' => trim((string) $validated['title']),
                'credits' => $validated['credits'] ?? 3.0,
                'description' => $validated['description'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'course.created',
                'auditable_type' => Course::class,
                'auditable_id' => $course->id,
                'after_json' => $course->only(['department_id', 'program_id', 'code', 'title', 'credits']),
                'created_at' => now()->utc(),
            ]);

            return $course->load(['department:id,code,name', 'program:id,code,name']);
        });

        return ApiResponse::created($course, 'Course created successfully.');
    }

    public function show(string $courseId, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Course::class);

        $course = Course::query()
            ->with(['department:id,code,name', 'program:id,code,name', 'offerings.semester:id,code,name'])
            ->where('university_id', $context->requireUniversityId())
            ->find($courseId);

        if ($course === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course not found.', 404);
        }

        return ApiResponse::success($course, 'Course retrieved successfully.');
    }

    public function update(Request $request, string $courseId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $course = Course::query()->where('university_id', $universityId)->find($courseId);

        if ($course === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course not found.', 404);
        }

        Gate::authorize('manage', $course);

        $validated = $request->validate([
            'department_id' => ['sometimes', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'program_id' => ['nullable', 'string', Rule::exists('academic_programs', 'id')->where('university_id', $universityId)],
            'code' => ['sometimes', 'string', 'max:32', Rule::unique('courses', 'code')->where('university_id', $universityId)->ignore($course->id)],
            'title' => ['sometimes', 'string', 'max:200'],
            'credits' => ['sometimes', 'numeric', 'min:0.5', 'max:12'],
            'description' => ['nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('code', $validated)) {
            $validated['code'] = strtoupper(trim((string) $validated['code']));
        }

        $course->update($validated);

        return ApiResponse::success($course->fresh(['department:id,code,name', 'program:id,code,name']), 'Course updated successfully.');
    }

    public function destroy(string $courseId, UniversityContext $context): JsonResponse
    {
        $course = Course::query()->where('university_id', $context->requireUniversityId())->find($courseId);
        if ($course === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course not found.', 404);
        }

        Gate::authorize('manage', $course);
        $course->delete();

        return ApiResponse::success(null, 'Course archived successfully.');
    }
}
