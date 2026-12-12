<?php

declare(strict_types=1);

namespace App\Modules\Departments\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Departments\Models\AcademicProgram;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class ProgramController extends Controller
{
    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', AcademicProgram::class);

        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = AcademicProgram::query()
            ->with('department:id,code,name')
            ->where('university_id', $context->requireUniversityId())
            ->orderBy('name');

        if ($request->filled('department_id')) {
            $query->where('department_id', (string) $request->input('department_id'));
        }

        if ($request->filled('degree_level')) {
            $query->where('degree_level', (string) $request->input('degree_level'));
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Academic programs retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('manage', AcademicProgram::class);

        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'department_id' => [
                'required',
                'string',
                Rule::exists('departments', 'id')->where('university_id', $universityId),
            ],
            'code' => [
                'required',
                'string',
                'max:40',
                Rule::unique('academic_programs', 'code')->where('university_id', $universityId),
            ],
            'name' => ['required', 'string', 'max:200'],
            'degree_level' => ['nullable', 'string', 'in:undergraduate,graduate,diploma,doctorate'],
            'duration_years' => ['nullable', 'integer', 'min:1', 'max:8'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $program = DB::transaction(function () use ($validated, $universityId, $context, $request): AcademicProgram {
            $program = AcademicProgram::create([
                'university_id' => $universityId,
                'department_id' => (string) $validated['department_id'],
                'code' => strtoupper(trim((string) $validated['code'])),
                'name' => trim((string) $validated['name']),
                'degree_level' => (string) ($validated['degree_level'] ?? 'undergraduate'),
                'duration_years' => (int) ($validated['duration_years'] ?? 4),
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'program.created',
                'auditable_type' => AcademicProgram::class,
                'auditable_id' => $program->id,
                'after_json' => $program->only(['department_id', 'code', 'name', 'degree_level']),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $program->load('department:id,code,name');
        });

        return ApiResponse::created($program, 'Academic program created successfully.');
    }

    public function show(string $programId, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', AcademicProgram::class);

        $program = AcademicProgram::query()
            ->with('department:id,code,name')
            ->where('university_id', $context->requireUniversityId())
            ->find($programId);

        if ($program === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic program not found.', 404);
        }

        return ApiResponse::success($program, 'Academic program retrieved successfully.');
    }

    public function update(Request $request, string $programId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $program = AcademicProgram::query()->where('university_id', $universityId)->find($programId);

        if ($program === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic program not found.', 404);
        }

        Gate::authorize('manage', $program);

        $validated = $request->validate([
            'department_id' => [
                'sometimes',
                'string',
                Rule::exists('departments', 'id')->where('university_id', $universityId),
            ],
            'code' => [
                'sometimes',
                'string',
                'max:40',
                Rule::unique('academic_programs', 'code')->where('university_id', $universityId)->ignore($program->id),
            ],
            'name' => ['sometimes', 'string', 'max:200'],
            'degree_level' => ['sometimes', 'string', 'in:undergraduate,graduate,diploma,doctorate'],
            'duration_years' => ['sometimes', 'integer', 'min:1', 'max:8'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $updated = DB::transaction(function () use ($program, $validated, $universityId, $context, $request): AcademicProgram {
            $before = $program->only(['department_id', 'code', 'name', 'degree_level', 'duration_years', 'is_active']);
            if (array_key_exists('code', $validated)) {
                $validated['code'] = strtoupper(trim((string) $validated['code']));
            }
            $program->update($validated);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'program.updated',
                'auditable_type' => AcademicProgram::class,
                'auditable_id' => $program->id,
                'before_json' => $before,
                'after_json' => $program->fresh()?->only(['department_id', 'code', 'name', 'degree_level', 'duration_years', 'is_active']),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $program->fresh(['department:id,code,name']);
        });

        return ApiResponse::success($updated, 'Academic program updated successfully.');
    }

    public function destroy(Request $request, string $programId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $program = AcademicProgram::query()->where('university_id', $universityId)->find($programId);

        if ($program === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic program not found.', 404);
        }

        Gate::authorize('manage', $program);

        $program->delete();

        return ApiResponse::success(null, 'Academic program archived successfully.');
    }
}
