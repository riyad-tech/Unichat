<?php

declare(strict_types=1);

namespace App\Modules\Universities\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Modules\Universities\Services\UniversityManagementService;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SqlLikeEscaper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class SuperAdminUniversityController extends Controller
{
    public function __construct(
        private readonly UniversityManagementService $service,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = University::query()
            ->with('domains')
            ->withCount(['departments', 'memberships', 'groups'])
            ->latest('created_at');

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        if ($request->filled('search')) {
            $term = SqlLikeEscaper::contains((string) $request->input('search'));
            $query->where(static function ($q) use ($term): void {
                $q->where('name', 'like', $term)
                    ->orWhere('code', 'like', $term)
                    ->orWhere('short_name', 'like', $term);
            });
        }

        $paginator = $query->paginate($perPage);

        return ApiResponse::paginatedOffset($paginator, null, 'Universities retrieved successfully.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32', 'unique:universities,code'],
            'slug' => ['nullable', 'string', 'max:100', 'unique:universities,slug'],
            'name' => ['required', 'string', 'max:200'],
            'short_name' => ['nullable', 'string', 'max:60'],
            'primary_domain' => ['nullable', 'string', 'max:150'],
            'student_id_pattern' => ['nullable', 'string', 'max:150'],
            'default_timezone' => ['nullable', 'timezone'],
            'branding_json' => ['nullable', 'array'],
            'settings_json' => ['nullable', 'array'],
            'is_active' => ['nullable', 'boolean'],
            'domains' => ['nullable', 'array'],
            'domains.*' => ['string', 'max:150', 'unique:university_domains,domain'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $university = $this->service->create($actor, $validated, $request->ip(), $request->userAgent());

        return ApiResponse::created($university, 'University created successfully.');
    }

    public function show(string $universityId): JsonResponse
    {
        $university = University::query()
            ->with('domains')
            ->withCount(['departments', 'memberships', 'groups'])
            ->find($universityId);

        if ($university === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University not found.', 404);
        }

        return ApiResponse::success($university, 'University retrieved successfully.');
    }

    public function update(Request $request, string $universityId): JsonResponse
    {
        $university = University::query()->find($universityId);
        if ($university === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University not found.', 404);
        }

        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:32', Rule::unique('universities', 'code')->ignore($university->id)],
            'slug' => ['sometimes', 'string', 'max:100', Rule::unique('universities', 'slug')->ignore($university->id)],
            'name' => ['sometimes', 'string', 'max:200'],
            'short_name' => ['nullable', 'string', 'max:60'],
            'primary_domain' => ['nullable', 'string', 'max:150'],
            'student_id_pattern' => ['nullable', 'string', 'max:150'],
            'default_timezone' => ['sometimes', 'timezone'],
            'branding_json' => ['nullable', 'array'],
            'settings_json' => ['nullable', 'array'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->service->update($actor, $university, $validated, $request->ip(), $request->userAgent());

        return ApiResponse::success($updated, 'University updated successfully.');
    }

    public function updateStatus(Request $request, string $universityId): JsonResponse
    {
        $university = University::query()->find($universityId);
        if ($university === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University not found.', 404);
        }

        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->service->setStatus(
            actor: $actor,
            university: $university,
            isActive: (bool) $validated['is_active'],
            reason: $validated['reason'] ?? null,
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::success($updated, 'University status updated successfully.');
    }

    public function listAdmins(string $universityId): JsonResponse
    {
        $university = University::query()->find($universityId);
        if ($university === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University not found.', 404);
        }

        $adminRoleId = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->value('id');

        $admins = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with(['user:id,name,email,phone,status', 'primaryRole:id,slug,name'])
            ->where('university_id', $university->id)
            ->where('primary_role_id', $adminRoleId)
            ->get();

        return ApiResponse::success($admins, 'University administrators retrieved successfully.');
    }

    public function assignAdmin(Request $request, string $universityId): JsonResponse
    {
        $university = University::query()->find($universityId);
        if ($university === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University not found.', 404);
        }

        $validated = $request->validate([
            'user_id' => ['required', 'string', 'exists:users,id'],
            'institutional_email' => ['nullable', 'string', 'email:rfc', 'max:255'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $targetUser = User::query()->findOrFail((string) $validated['user_id']);

        $membership = $this->service->assignUniversityAdmin(
            actor: $actor,
            university: $university,
            targetUser: $targetUser,
            institutionalEmail: $validated['institutional_email'] ?? null,
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created($membership, 'University administrator assigned successfully.');
    }
}
