<?php

declare(strict_types=1);

namespace App\Modules\Membership\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Models\PushDevice;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class MembershipGovernanceController extends Controller
{
    public function suspendMembership(Request $request, string $membershipId, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $membership = UniversityMembership::query()
            ->with(['user', 'primaryRole', 'studentProfile', 'teacherProfile'])
            ->where('university_id', $context->requireUniversityId())
            ->where('id', $membershipId)
            ->first();

        if ($membership === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University membership not found.', 404);
        }

        Gate::authorize('suspend', $membership);

        /** @var User $actor */
        $actor = $request->user();

        DB::transaction(function () use ($membership, $actor, $validated, $context, $request): void {
            $previousStatus = $membership->status->value;
            $membership->update(['status' => MembershipStatus::Suspended]);

            $hasOtherApprovedMembership = $membership->user->memberships()
                ->withoutGlobalScope('university')
                ->where('id', '!=', $membership->id)
                ->where('status', MembershipStatus::Approved->value)
                ->exists();

            if (! $hasOtherApprovedMembership) {
                $membership->user->update(['status' => AccountStatus::Suspended->value]);
                $membership->user->tokens()->delete();
                PushDevice::query()
                    ->where('user_id', $membership->user_id)
                    ->update(['is_active' => false, 'revoked_at' => now()->utc()]);
            }

            AuditLog::create([
                'university_id' => $membership->university_id,
                'actor_user_id' => $actor->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'membership.suspended',
                'auditable_type' => UniversityMembership::class,
                'auditable_id' => $membership->id,
                'before_json' => ['status' => $previousStatus],
                'after_json' => ['status' => MembershipStatus::Suspended->value],
                'metadata_json' => ['reason' => $validated['reason']],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success([
            'membership_id' => $membership->id,
            'status' => MembershipStatus::Suspended->value,
        ], 'University membership suspended successfully.');
    }

    public function unsuspendMembership(Request $request, string $membershipId, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $membership = UniversityMembership::query()
            ->with(['user', 'primaryRole', 'studentProfile', 'teacherProfile'])
            ->where('university_id', $context->requireUniversityId())
            ->where('id', $membershipId)
            ->first();

        if ($membership === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University membership not found.', 404);
        }

        Gate::authorize('unsuspend', $membership);

        /** @var User $actor */
        $actor = $request->user();

        DB::transaction(function () use ($membership, $actor, $validated, $context, $request): void {
            $previousStatus = $membership->status->value;
            $membership->update(['status' => MembershipStatus::Approved]);

            if ($membership->user->status === AccountStatus::Suspended->value) {
                $membership->user->update(['status' => AccountStatus::Approved->value]);
            }

            AuditLog::create([
                'university_id' => $membership->university_id,
                'actor_user_id' => $actor->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'membership.unsuspended',
                'auditable_type' => UniversityMembership::class,
                'auditable_id' => $membership->id,
                'before_json' => ['status' => $previousStatus],
                'after_json' => ['status' => MembershipStatus::Approved->value],
                'metadata_json' => ['reason' => $validated['reason'] ?? null],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success([
            'membership_id' => $membership->id,
            'status' => MembershipStatus::Approved->value,
        ], 'University membership restored successfully.');
    }

    public function assignRole(Request $request, string $membershipId, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'role_slug' => ['required', 'string', 'in:university_admin,department_admin,teacher,class_representative,student,staff'],
        ]);

        $membership = UniversityMembership::query()
            ->with(['primaryRole', 'studentProfile', 'teacherProfile'])
            ->where('university_id', $context->requireUniversityId())
            ->where('id', $membershipId)
            ->first();

        if ($membership === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'University membership not found.', 404);
        }

        $roleSlug = (string) $validated['role_slug'];
        Gate::authorize('assignRole', [$membership, $roleSlug]);

        $newRole = Role::query()
            ->where('scope_key', 'global')
            ->where('slug', $roleSlug)
            ->firstOrFail();

        /** @var User $actor */
        $actor = $request->user();
        $previousRole = $membership->primaryRole?->slug;

        DB::transaction(function () use ($membership, $newRole, $previousRole, $actor, $context, $request): void {
            $membership->update(['primary_role_id' => $newRole->id]);

            AuditLog::create([
                'university_id' => $membership->university_id,
                'actor_user_id' => $actor->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'membership.role.updated',
                'auditable_type' => UniversityMembership::class,
                'auditable_id' => $membership->id,
                'before_json' => ['role' => $previousRole],
                'after_json' => ['role' => $newRole->slug],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success([
            'membership_id' => $membership->id,
            'role' => $newRole->slug,
        ], 'Member role updated successfully.');
    }

    public function suspendUserPlatformWide(Request $request, string $userId): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $target = User::query()->find($userId);

        if ($target === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'User not found.', 404);
        }

        if ($target->id === $actor->id || $target->is_super_admin) {
            return ApiResponse::error('FORBIDDEN', 'Cannot suspend a Super Administrator account.', 403);
        }

        DB::transaction(function () use ($target, $actor, $validated, $request): void {
            $previousStatus = $target->status;
            $target->update(['status' => AccountStatus::Suspended->value]);
            $target->tokens()->delete();

            PushDevice::query()
                ->where('user_id', $target->id)
                ->update(['is_active' => false, 'revoked_at' => now()->utc()]);

            SecurityLoginLog::create([
                'user_id' => $target->id,
                'identifier_attempted' => $target->email,
                'event_type' => 'token_revoked',
                'succeeded' => true,
                'failure_reason' => 'platform_suspended',
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            AuditLog::create([
                'actor_user_id' => $actor->id,
                'action' => 'user.suspended',
                'auditable_type' => User::class,
                'auditable_id' => $target->id,
                'before_json' => ['status' => $previousStatus],
                'after_json' => ['status' => AccountStatus::Suspended->value],
                'metadata_json' => ['reason' => $validated['reason']],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success([
            'user_id' => $target->id,
            'status' => AccountStatus::Suspended->value,
        ], 'User account suspended platform-wide.');
    }

    public function unsuspendUserPlatformWide(Request $request, string $userId): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $target = User::query()->find($userId);

        if ($target === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'User not found.', 404);
        }

        DB::transaction(function () use ($target, $actor, $validated, $request): void {
            $previousStatus = $target->status;
            $target->update(['status' => AccountStatus::Approved->value]);

            AuditLog::create([
                'actor_user_id' => $actor->id,
                'action' => 'user.unsuspended',
                'auditable_type' => User::class,
                'auditable_id' => $target->id,
                'before_json' => ['status' => $previousStatus],
                'after_json' => ['status' => AccountStatus::Approved->value],
                'metadata_json' => ['reason' => $validated['reason'] ?? null],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success([
            'user_id' => $target->id,
            'status' => AccountStatus::Approved->value,
        ], 'User account restored platform-wide.');
    }
}
