<?php

declare(strict_types=1);

namespace App\Modules\Groups\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Groups\Events\GroupUpdated;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupJoinRequest;
use App\Modules\Groups\Services\AcademicGroupService;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

final class GroupController extends Controller
{
    public function __construct(
        private readonly AcademicGroupService $service,
    ) {}

    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Group::class);
        $universityId = $context->requireUniversityId();
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = Group::query()
            ->with(['department:id,code,name', 'courseOffering.course:id,code,title', 'conversation:id,group_id,type'])
            ->where('university_id', $universityId)
            ->orderByDesc('created_at');

        // Non-admin members only see groups they belong to or non-private/discoverable university groups
        $isUniversityAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('memberships.manage');
        if (! $isUniversityAdmin && $context->membershipId() !== null) {
            $memberId = $context->membershipId();
            $query->where(static function ($q) use ($memberId): void {
                $q->whereIn('join_policy', ['open_university', 'approval_required'])
                    ->orWhereHas('memberships', fn ($mq) => $mq->where('membership_id', $memberId)->where('status', 'active'));
            });
        }

        foreach (['type', 'department_id', 'course_offering_id', 'join_policy'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, (string) $request->input($filter));
            }
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Academic groups retrieved successfully.');
    }

    public function myGroups(UniversityContext $context): JsonResponse
    {
        $membershipId = $context->membershipId();
        if ($membershipId === null) {
            return ApiResponse::success([], 'No university membership context bound.');
        }

        $groups = Group::query()
            ->where('university_id', $context->requireUniversityId())
            ->whereHas('memberships', fn ($q) => $q->where('membership_id', $membershipId)->where('status', 'active'))
            ->with(['department:id,code,name', 'courseOffering.course:id,code,title', 'conversation:id,group_id,type'])
            ->orderBy('name')
            ->get();

        return ApiResponse::success($groups, 'Your academic groups retrieved successfully.');
    }

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('create', Group::class);
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'type' => ['required', 'string', 'in:course,section,batch,department,club,announcement_channel,study_group,custom'],
            'name' => ['required', 'string', 'max:160'],
            'slug' => ['nullable', 'string', 'max:120', Rule::unique('groups', 'slug')->where('university_id', $universityId)],
            'description' => ['nullable', 'string', 'max:2000'],
            'department_id' => ['nullable', 'string', Rule::exists('departments', 'id')->where('university_id', $universityId)],
            'course_offering_id' => ['nullable', 'string', Rule::exists('course_offerings', 'id')->where('university_id', $universityId)],
            'join_policy' => ['nullable', 'string', 'in:invite_only,approval_required,open_university,auto_enrollment'],
            'is_read_only' => ['nullable', 'boolean'],
            'is_private' => ['nullable', 'boolean'],
            'permissions_json' => ['nullable', 'array'],
            'permissions_json.can_send_messages' => ['sometimes', 'boolean'],
            'permissions_json.can_send_media' => ['sometimes', 'boolean'],
            'permissions_json.can_send_voice' => ['sometimes', 'boolean'],
            'permissions_json.can_pin_messages' => ['sometimes', 'boolean'],
            'permissions_json.can_invite_members' => ['sometimes', 'boolean'],
            'permissions_json.allow_member_reactions' => ['sometimes', 'boolean'],
            'owner_membership_id' => [
                'nullable',
                'string',
                Rule::exists('university_memberships', 'id')->where('university_id', $universityId),
            ],
        ]);

        $creatorMembershipId = (string) ($context->membershipId() ?? ($validated['owner_membership_id'] ?? ''));
        if ($creatorMembershipId === '') {
            return ApiResponse::error('BAD_REQUEST', 'An owner_membership_id is required when creating a group without a tenant membership.', 400);
        }

        $group = $this->service->createGroup(
            universityId: $universityId,
            creatorMembershipId: $creatorMembershipId,
            actorUserId: $request->user()?->id,
            data: $validated,
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created($group, 'Official academic group created successfully.');
    }

    public function show(string $groupId, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', Group::class);

        $group = Group::query()
            ->with(['department:id,code,name', 'courseOffering.course:id,code,title', 'conversation:id,group_id,type'])
            ->where('university_id', $context->requireUniversityId())
            ->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        return ApiResponse::success($group, 'Academic group retrieved successfully.');
    }

    public function update(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $group = Group::query()->with('conversation')->where('university_id', $context->requireUniversityId())->find($groupId);
        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:2000'],
            'join_policy' => ['sometimes', 'string', 'in:invite_only,approval_required,open_university,auto_enrollment'],
            'is_read_only' => ['sometimes', 'boolean'],
            'is_private' => ['sometimes', 'boolean'],
            'is_archived' => ['sometimes', 'boolean'],
            'permissions_json' => ['sometimes', 'array'],
            'permissions_json.can_send_messages' => ['sometimes', 'boolean'],
            'permissions_json.can_send_media' => ['sometimes', 'boolean'],
            'permissions_json.can_send_voice' => ['sometimes', 'boolean'],
            'permissions_json.can_pin_messages' => ['sometimes', 'boolean'],
            'permissions_json.can_invite_members' => ['sometimes', 'boolean'],
            'permissions_json.allow_member_reactions' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['permissions_json']) && is_array($group->permissions_json)) {
            $validated['permissions_json'] = array_merge($group->permissions_json, $validated['permissions_json']);
        }

        $group->update($validated);
        $fresh = $group->fresh(['conversation']);

        broadcast(new GroupUpdated($fresh, 'settings_updated', array_keys($validated)))->toOthers();

        return ApiResponse::success($fresh, 'Academic group updated successfully.');
    }

    public function destroy(string $groupId, UniversityContext $context): JsonResponse
    {
        $group = Group::query()->where('university_id', $context->requireUniversityId())->find($groupId);
        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);
        $group->delete();

        return ApiResponse::success(null, 'Academic group archived successfully.');
    }

    public function addMembers(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $validated = $request->validate([
            'membership_ids' => ['required', 'array', 'min:1', 'max:200'],
            'membership_ids.*' => [
                'required',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
            'role' => ['nullable', 'string', 'in:admin,moderator,member'],
        ]);

        $added = [];
        foreach (array_values(array_unique($validated['membership_ids'])) as $memberId) {
            $added[] = $this->service->addMember($group, $memberId, (string) ($validated['role'] ?? 'member'));
        }

        return ApiResponse::created([
            'group_id' => $group->id,
            'added_count' => count($added),
            'member_count' => $group->fresh()?->member_count,
        ], 'Group members added successfully.');
    }

    public function removeMember(string $groupId, string $membershipId, UniversityContext $context): JsonResponse
    {
        $group = Group::query()->where('university_id', $context->requireUniversityId())->find($groupId);
        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        if (! $this->service->removeMember($group, $membershipId)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group member not found.', 404);
        }

        return ApiResponse::success(null, 'Group member removed successfully.');
    }

    public function join(Request $request, string $groupId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required to join groups.', 403);
        }

        $group = Group::query()->where('university_id', $universityId)->find($groupId);
        if ($group === null || $group->is_archived) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        $validated = $request->validate([
            'invite_token' => ['nullable', 'string', 'max:64'],
            'message' => ['nullable', 'string', 'max:500'],
        ]);

        $result = $this->service->requestOrJoinGroup(
            group: $group,
            membershipId: $membershipId,
            inviteToken: $validated['invite_token'] ?? null,
            message: $validated['message'] ?? null,
        );

        if ($result['outcome'] === 'forbidden') {
            return ApiResponse::error('FORBIDDEN', (string) ($result['reason'] ?? 'Not authorized to join this group.'), 403);
        }

        if ($result['outcome'] === 'requested') {
            return ApiResponse::created([
                'outcome' => 'requested',
                'join_request' => $result['join_request'],
            ], 'Join request submitted for group administrator review.');
        }

        return ApiResponse::success([
            'outcome' => 'joined',
            'group_membership' => $result['membership'],
        ], 'Joined academic group successfully.');
    }

    public function approveJoinRequest(Request $request, string $groupId, string $requestId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $joinRequest = GroupJoinRequest::query()
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->where('id', $requestId)
            ->first();

        if ($joinRequest === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group join request not found.', 404);
        }

        if ($joinRequest->status !== 'pending') {
            return ApiResponse::error('CONFLICT', 'Join request has already been processed.', 409);
        }

        $membership = DB::transaction(function () use ($group, $joinRequest, $context, $request) {
            $joinRequest->update([
                'status' => 'approved',
                'reviewed_by_membership_id' => $context->membershipId(),
                'reviewed_at' => now()->utc(),
            ]);

            $gm = $this->service->addMember($group, $joinRequest->requester_membership_id, 'member');

            AuditLog::create([
                'university_id' => $group->university_id,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'group.join_request.approved',
                'auditable_type' => GroupJoinRequest::class,
                'auditable_id' => $joinRequest->id,
                'created_at' => now()->utc(),
            ]);

            return $gm;
        });

        return ApiResponse::success($membership, 'Group join request approved.');
    }

    public function rejectJoinRequest(Request $request, string $groupId, string $requestId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $group = Group::query()->where('university_id', $universityId)->find($groupId);

        if ($group === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic group not found.', 404);
        }

        Gate::authorize('manage', $group);

        $joinRequest = GroupJoinRequest::query()
            ->where('university_id', $universityId)
            ->where('group_id', $group->id)
            ->where('id', $requestId)
            ->first();

        if ($joinRequest === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Group join request not found.', 404);
        }

        $validated = $request->validate([
            'review_notes' => ['nullable', 'string', 'max:500'],
        ]);

        $joinRequest->update([
            'status' => 'rejected',
            'reviewed_by_membership_id' => $context->membershipId(),
            'reviewed_at' => now()->utc(),
            'review_notes' => $validated['review_notes'] ?? null,
        ]);

        return ApiResponse::success($joinRequest->fresh(), 'Group join request rejected.');
    }
}
