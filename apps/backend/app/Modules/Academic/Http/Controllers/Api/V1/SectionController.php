<?php

declare(strict_types=1);

namespace App\Modules\Academic\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\AcademicSection;
use App\Modules\Administration\Models\AuditLog;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class SectionController extends Controller
{
    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', AcademicSection::class);

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = AcademicSection::query()
            ->with(['department:id,code,name', 'program:id,code,name', 'semester:id,code,name'])
            ->where('university_id', $context->requireUniversityId())
            ->orderBy('batch_code')
            ->orderBy('code');

        foreach (['department_id', 'program_id', 'semester_id', 'batch_code'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, (string) $request->input($filter));
            }
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Academic sections retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', AcademicSection::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'department_id' => ['required', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'program_id' => ['required', 'string', Rule::exists('academic_programs', 'id')->where('university_id', $universityId)],
            'semester_id' => ['required', 'string', Rule::exists('semesters', 'id')->where('university_id', $universityId)],
            'batch_code' => ['required', 'string', 'max:32'],
            'code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('academic_sections', 'code')
                    ->where('university_id', $universityId)
                    ->where('program_id', (string) $request->input('program_id'))
                    ->where('semester_id', (string) $request->input('semester_id'))
                    ->where('batch_code', (string) $request->input('batch_code')),
            ],
            'advisor_membership_id' => ['nullable', 'string', Rule::exists('university_memberships', 'id')->where('university_id', $universityId)],
            'max_capacity' => ['nullable', 'integer', 'min:1', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $section = DB::transaction(function () use ($validated, $universityId, $context, $request): AcademicSection {
            $section = AcademicSection::create([
                'university_id' => $universityId,
                'department_id' => (string) $validated['department_id'],
                'program_id' => (string) $validated['program_id'],
                'semester_id' => (string) $validated['semester_id'],
                'batch_code' => trim((string) $validated['batch_code']),
                'code' => strtoupper(trim((string) $validated['code'])),
                'advisor_membership_id' => $validated['advisor_membership_id'] ?? null,
                'max_capacity' => $validated['max_capacity'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'section.created',
                'auditable_type' => AcademicSection::class,
                'auditable_id' => $section->id,
                'after_json' => $section->only(['program_id', 'semester_id', 'batch_code', 'code']),
                'created_at' => now()->utc(),
            ]);

            return $section->load(['department:id,code,name', 'program:id,code,name', 'semester:id,code,name']);
        });

        return ApiResponse::created($section, 'Academic section created successfully.');
    }

    public function update(Request $request, string $sectionId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $section = AcademicSection::query()->where('university_id', $universityId)->find($sectionId);

        if ($section === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic section not found.', 404);
        }

        Gate::authorize('manage', $section);

        $validated = $request->validate([
            'advisor_membership_id' => ['nullable', 'string', Rule::exists('university_memberships', 'id')->where('university_id', $universityId)],
            'max_capacity' => ['nullable', 'integer', 'min:1', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $section->update($validated);

        return ApiResponse::success($section->fresh(), 'Academic section updated successfully.');
    }

    public function destroy(string $sectionId, UniversityContext $context): JsonResponse
    {
        $section = AcademicSection::query()->where('university_id', $context->requireUniversityId())->find($sectionId);
        if ($section === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic section not found.', 404);
        }

        Gate::authorize('manage', $section);
        $section->delete();

        return ApiResponse::success(null, 'Academic section archived successfully.');
    }
}
