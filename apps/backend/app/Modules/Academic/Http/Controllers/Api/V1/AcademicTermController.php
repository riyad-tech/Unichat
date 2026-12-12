<?php

declare(strict_types=1);

namespace App\Modules\Academic\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Academic\Models\Semester;
use App\Modules\Administration\Models\AuditLog;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class AcademicTermController extends Controller
{
    public function indexYears(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', AcademicYear::class);

        $years = AcademicYear::query()
            ->with('semesters')
            ->where('university_id', $context->requireUniversityId())
            ->orderByDesc('starts_on')
            ->get();

        return ApiResponse::success($years, 'Academic years retrieved successfully.');
    }

    public function storeYear(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', AcademicYear::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('academic_years', 'code')->where('university_id', $universityId)],
            'name' => ['required', 'string', 'max:120'],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['required', 'date', 'after:starts_on'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        $year = DB::transaction(function () use ($validated, $universityId, $context, $request): AcademicYear {
            $isCurrent = (bool) ($validated['is_current'] ?? false);
            if ($isCurrent) {
                AcademicYear::query()
                    ->where('university_id', $universityId)
                    ->where('is_current', true)
                    ->update(['is_current' => false]);
            }

            $year = AcademicYear::create([
                'university_id' => $universityId,
                'code' => strtoupper(trim((string) $validated['code'])),
                'name' => trim((string) $validated['name']),
                'starts_on' => $validated['starts_on'],
                'ends_on' => $validated['ends_on'],
                'is_current' => $isCurrent,
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'academic_year.created',
                'auditable_type' => AcademicYear::class,
                'auditable_id' => $year->id,
                'after_json' => $year->only(['code', 'name', 'is_current']),
                'created_at' => now()->utc(),
            ]);

            return $year;
        });

        return ApiResponse::created($year, 'Academic year created successfully.');
    }

    public function updateYear(Request $request, string $academicYearId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $year = AcademicYear::query()->where('university_id', $universityId)->find($academicYearId);

        if ($year === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic year not found.', 404);
        }

        Gate::authorize('manage', $year);

        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:32', Rule::unique('academic_years', 'code')->where('university_id', $universityId)->ignore($year->id)],
            'name' => ['sometimes', 'string', 'max:120'],
            'starts_on' => ['sometimes', 'date'],
            'ends_on' => ['sometimes', 'date'],
            'is_current' => ['sometimes', 'boolean'],
        ]);

        $updated = DB::transaction(function () use ($year, $validated, $universityId): AcademicYear {
            if (($validated['is_current'] ?? false) === true) {
                AcademicYear::query()
                    ->where('university_id', $universityId)
                    ->where('id', '!=', $year->id)
                    ->update(['is_current' => false]);
            }

            if (array_key_exists('code', $validated)) {
                $validated['code'] = strtoupper(trim((string) $validated['code']));
            }

            $year->update($validated);

            return $year->fresh();
        });

        return ApiResponse::success($updated, 'Academic year updated successfully.');
    }

    public function destroyYear(string $academicYearId, UniversityContext $context): JsonResponse
    {
        $year = AcademicYear::query()->where('university_id', $context->requireUniversityId())->find($academicYearId);
        if ($year === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic year not found.', 404);
        }

        Gate::authorize('manage', $year);
        $year->delete();

        return ApiResponse::success(null, 'Academic year archived successfully.');
    }

    public function indexSemesters(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Semester::class);

        $query = Semester::query()
            ->with('academicYear:id,code,name')
            ->where('university_id', $context->requireUniversityId())
            ->orderByDesc('starts_on');

        if ($request->filled('academic_year_id')) {
            $query->where('academic_year_id', (string) $request->input('academic_year_id'));
        }

        return ApiResponse::success($query->get(), 'Semesters retrieved successfully.');
    }

    public function storeSemester(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', Semester::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'academic_year_id' => ['required', 'string', Rule::exists('academic_years', 'id')->where('university_id', $universityId)],
            'code' => ['required', 'string', 'max:40', Rule::unique('semesters', 'code')->where('university_id', $universityId)],
            'name' => ['required', 'string', 'max:120'],
            'term_order' => ['nullable', 'integer', 'min:1', 'max:6'],
            'starts_on' => ['required', 'date'],
            'ends_on' => ['required', 'date', 'after:starts_on'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        $semester = DB::transaction(function () use ($validated, $universityId, $context, $request): Semester {
            $isCurrent = (bool) ($validated['is_current'] ?? false);
            if ($isCurrent) {
                Semester::query()
                    ->where('university_id', $universityId)
                    ->where('is_current', true)
                    ->update(['is_current' => false]);
            }

            $semester = Semester::create([
                'university_id' => $universityId,
                'academic_year_id' => (string) $validated['academic_year_id'],
                'code' => strtoupper(trim((string) $validated['code'])),
                'name' => trim((string) $validated['name']),
                'term_order' => (int) ($validated['term_order'] ?? 1),
                'starts_on' => $validated['starts_on'],
                'ends_on' => $validated['ends_on'],
                'is_current' => $isCurrent,
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'semester.created',
                'auditable_type' => Semester::class,
                'auditable_id' => $semester->id,
                'after_json' => $semester->only(['code', 'name', 'academic_year_id', 'is_current']),
                'created_at' => now()->utc(),
            ]);

            return $semester->load('academicYear:id,code,name');
        });

        return ApiResponse::created($semester, 'Semester created successfully.');
    }

    public function updateSemester(Request $request, string $semesterId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $semester = Semester::query()->where('university_id', $universityId)->find($semesterId);

        if ($semester === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Semester not found.', 404);
        }

        Gate::authorize('manage', $semester);

        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:40', Rule::unique('semesters', 'code')->where('university_id', $universityId)->ignore($semester->id)],
            'name' => ['sometimes', 'string', 'max:120'],
            'term_order' => ['sometimes', 'integer', 'min:1', 'max:6'],
            'starts_on' => ['sometimes', 'date'],
            'ends_on' => ['sometimes', 'date'],
            'is_current' => ['sometimes', 'boolean'],
        ]);

        $updated = DB::transaction(function () use ($semester, $validated, $universityId): Semester {
            if (($validated['is_current'] ?? false) === true) {
                Semester::query()
                    ->where('university_id', $universityId)
                    ->where('id', '!=', $semester->id)
                    ->update(['is_current' => false]);
            }

            if (array_key_exists('code', $validated)) {
                $validated['code'] = strtoupper(trim((string) $validated['code']));
            }

            $semester->update($validated);

            return $semester->fresh(['academicYear:id,code,name']);
        });

        return ApiResponse::success($updated, 'Semester updated successfully.');
    }

    public function destroySemester(string $semesterId, UniversityContext $context): JsonResponse
    {
        $semester = Semester::query()->where('university_id', $context->requireUniversityId())->find($semesterId);
        if ($semester === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Semester not found.', 404);
        }

        Gate::authorize('manage', $semester);
        $semester->delete();

        return ApiResponse::success(null, 'Semester archived successfully.');
    }
}
