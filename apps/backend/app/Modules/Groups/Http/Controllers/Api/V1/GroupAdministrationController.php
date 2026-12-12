<?php

declare(strict_types=1);

namespace App\Modules\Groups\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Files\Models\FileObject;
use App\Modules\Groups\Events\GroupUpdated;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupInvitation;
use App\Modules\Groups\Models\GroupJoinRequest;
use App\Modules\Groups\Models\GroupMembership;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class GroupAdministrationController extends Controller
{
    public function listMembers(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        $isMember = $context->membershipId() !== null && GroupMembership::query()
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->where('membership_id', $context->membershipId())
            ->where('status', 'active')
            ->exists();

        if (! $isMember && ! Gate::allows('manage', $group)) {
            return ApiResponse::error('FORBIDDEN', 'Only group members or administrators may view group members.', 403);
        }

        $perPage = min(max(1, (int) $request->integer('per_page', 50)), 100);
        $members = GroupMembership::query()
            ->with(['membership.user:id,name,email,avatar_file_id', 'membership.primaryRole:id,slug,name'])
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->where('status', 'active')
            ->orderBy('role')
            ->paginate($perPage);

        return ApiResponse::paginatedOffset($members, null, 'Group members retrieved successfully.');
    }

    public function updateMemberRole(
        Request $request,
        string $groupId,
        string $membershipId,
        UniversityContext $context,
    ): JsonResponse {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->with('conversation')->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $gm = GroupMembership::query()
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->where('membership_id', $membershipId)
            ->first();

        if ($gm === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group member not found.', 404);
        }

        if ($gm->role === 'owner') {
            return ApiResponse::error('FORBIDDEN', 'The group owner role cannot be modified via this endpoint.', 403);
        }

        $validated = $request->validate([
            'role' => ['sometimes', 'string', 'in:admin,moderator,member'],
            'is_muted' => ['sometimes', 'boolean'],
            'muted_until' => ['nullable', 'date'],
        ]);

        $previousRole = $gm->role;
        $gm->update($validated);

        AuditLog::create([
            'university_id' => $universityId,
            'actor_user_id' => $request->user()?->id,
            'actor_membership_id' => $context->membershipId(),
            'action' => 'group.member.updated',
            'auditable_type' => GroupMembership::class,
            'auditable_id' => $gm->id,
            'before_json' => ['role' => $previousRole],
            'after_json' => $gm->fresh()?->only(['role', 'is_muted', 'muted_until']),
            'created_at' => now()->utc(),
        ]);

        broadcast(new GroupUpdated($group, 'member_role_updated', ['members']))->toOthers();

        return ApiResponse::success($gm->fresh(), 'Group member permissions updated successfully.');
    }

    public function listInvitations(string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $invitations = GroupInvitation::query()
            ->with(['invitedBy.user:id,name', 'invitee.user:id,name,email'])
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->latest('created_at')
            ->get();

        return ApiResponse::success($invitations, 'Group invitations retrieved successfully.');
    }

    public function createInvitation(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        $canInvite = Gate::allows('manage', $group)
            || (($group->permissions_json['can_invite_members'] ?? false) === true
                && $context->membershipId() !== null
                && GroupMembership::query()
                    ->where('university_id', $universityId)
                    ->where('group_id', $group->id)
                    ->where('membership_id', $context->membershipId())
                    ->where('status', 'active')
                    ->exists());

        if (! $canInvite) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to invite members to this group.', 403);
        }

        $validated = $request->validate([
            'invitee_membership_id' => [
                'nullable',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
            'generate_link_token' => ['nullable', 'boolean'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:500'],
            'expires_in_hours' => ['nullable', 'integer', 'min:1', 'max:720'],
        ]);

        if (empty($validated['invitee_membership_id']) && ! ($validated['generate_link_token'] ?? false)) {
            return ApiResponse::error('VALIDATION_FAILED', 'Provide either invitee_membership_id or set generate_link_token=true.', 422);
        }

        $inviterMembershipId = $context->membershipId() ?? $group->created_by_membership_id;
        $token = ($validated['generate_link_token'] ?? false) ? bin2hex(random_bytes(32)) : null;

        $invitation = GroupInvitation::create([
            'university_id' => $universityId,
            'group_id' => $group->id,
            'invited_by_membership_id' => $inviterMembershipId,
            'invitee_membership_id' => $validated['invitee_membership_id'] ?? null,
            'invite_token' => $token,
            'max_uses' => $validated['max_uses'] ?? ($token !== null ? 50 : 1),
            'status' => 'pending',
            'expires_at' => now()->utc()->addHours((int) ($validated['expires_in_hours'] ?? 72)),
        ]);

        return ApiResponse::created($invitation, 'Group invitation created successfully.');
    }

    public function revokeInvitation(string $groupId, string $invitationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $invitation = GroupInvitation::query()
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->find($invitationId);

        if ($invitation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group invitation not found.', 404);
        }

        $invitation->update(['status' => 'revoked']);

        return ApiResponse::success(null, 'Group invitation revoked.');
    }

    public function listJoinRequests(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $query = GroupJoinRequest::query()
            ->with('requester.user:id,name,email')
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->latest('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        return ApiResponse::success($query->get(), 'Group join requests retrieved successfully.');
    }

    public function uploadAvatar(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->with('conversation')->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $request->validate([
            'avatar' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $file = $request->file('avatar');
        $disk = (string) config('unichat.auth.verification_disk', 'local');
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'png');
        $storageKey = "universities/{$universityId}/groups/{$group->id}/avatar-".Str::ulid().".{$ext}";
        $contents = $file->get();

        $fileObject = DB::transaction(function () use ($disk, $storageKey, $contents, $file, $universityId, $group, $request): FileObject {
            Storage::disk($disk)->put($storageKey, $contents, ['visibility' => 'private']);

            $obj = FileObject::create([
                'university_id' => $universityId,
                'uploaded_by_user_id' => (string) $request->user()?->id,
                'disk' => $disk,
                'storage_key' => $storageKey,
                'original_name' => basename($file->getClientOriginalName()),
                'mime_type' => (string) ($file->getMimeType() ?: 'image/png'),
                'size_bytes' => (int) $file->getSize(),
                'checksum_sha256' => hash('sha256', $contents),
                'visibility' => 'private',
                'scan_status' => 'clean',
            ]);

            $group->update(['avatar_file_id' => $obj->id]);

            return $obj;
        });

        broadcast(new GroupUpdated($group->fresh(['conversation']), 'avatar_updated', ['avatar_file_id']))->toOthers();

        return ApiResponse::created([
            'group_id' => $group->id,
            'avatar_file_id' => $fileObject->id,
        ], 'Group profile picture updated successfully.');
    }

    public function downloadAvatar(string $groupId, UniversityContext $context): StreamedResponse|JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null || $group->avatar_file_id === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group profile picture not found.', 404);
        }

        $file = FileObject::query()->where('university_id', $universityId)->find($group->avatar_file_id);
        if ($file === null || ! Storage::disk($file->disk)->exists($file->storage_key)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group profile picture file not found.', 404);
        }

        return Storage::disk($file->disk)->response($file->storage_key, $file->original_name, [
            'Content-Type' => $file->mime_type,
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
