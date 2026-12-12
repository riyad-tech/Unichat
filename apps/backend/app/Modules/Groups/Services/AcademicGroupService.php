<?php

declare(strict_types=1);

namespace App\Modules\Groups\Services;

use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupInvitation;
use App\Modules\Groups\Models\GroupJoinRequest;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AcademicGroupService
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function createGroup(
        string $universityId,
        string $creatorMembershipId,
        ?string $actorUserId,
        array $data,
        ?string $ip = null,
        ?string $userAgent = null,
    ): Group {
        return DB::transaction(function () use ($universityId, $creatorMembershipId, $actorUserId, $data, $ip, $userAgent): Group {
            $slug = isset($data['slug']) && is_string($data['slug']) && trim($data['slug']) !== ''
                ? Str::slug($data['slug'])
                : Str::slug((string) $data['name'].'-'.Str::lower(Str::random(5)));

            $defaultPermissions = [
                'can_send_messages' => true,
                'can_send_media' => true,
                'can_send_voice' => true,
                'can_pin_messages' => false,
                'can_invite_members' => false,
                'allow_member_reactions' => true,
            ];

            $group = Group::create([
                'university_id' => $universityId,
                'type' => (string) $data['type'],
                'name' => trim((string) $data['name']),
                'slug' => $slug,
                'description' => $data['description'] ?? null,
                'department_id' => $data['department_id'] ?? null,
                'course_offering_id' => $data['course_offering_id'] ?? null,
                'created_by_membership_id' => $creatorMembershipId,
                'join_policy' => (string) ($data['join_policy'] ?? 'invite_only'),
                'is_read_only' => (bool) ($data['is_read_only'] ?? ($data['type'] === 'announcement_channel')),
                'is_private' => (bool) ($data['is_private'] ?? true),
                'permissions_json' => array_merge($defaultPermissions, is_array($data['permissions_json'] ?? null) ? $data['permissions_json'] : []),
                'member_count' => 1,
            ]);

            GroupMembership::create([
                'university_id' => $universityId,
                'group_id' => $group->id,
                'membership_id' => $creatorMembershipId,
                'role' => 'owner',
                'status' => 'active',
                'joined_at' => now()->utc(),
            ]);

            $conversation = Conversation::create([
                'university_id' => $universityId,
                'type' => 'group',
                'group_id' => $group->id,
                'created_by_membership_id' => $creatorMembershipId,
            ]);

            ConversationParticipant::create([
                'university_id' => $universityId,
                'conversation_id' => $conversation->id,
                'membership_id' => $creatorMembershipId,
                'joined_at' => now()->utc(),
            ]);

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $actorUserId,
                'actor_membership_id' => $creatorMembershipId,
                'action' => 'group.created',
                'auditable_type' => Group::class,
                'auditable_id' => $group->id,
                'after_json' => $group->only(['type', 'name', 'slug', 'join_policy', 'course_offering_id']),
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $group->load('conversation:id,group_id,type');
        });
    }

    public function addMember(
        Group $group,
        string $membershipId,
        string $role = 'member',
    ): GroupMembership {
        return DB::transaction(function () use ($group, $membershipId, $role): GroupMembership {
            $gm = GroupMembership::query()->firstOrCreate(
                [
                    'university_id' => $group->university_id,
                    'group_id' => $group->id,
                    'membership_id' => $membershipId,
                ],
                [
                    'role' => $role,
                    'status' => 'active',
                    'joined_at' => now()->utc(),
                ],
            );

            if ($gm->wasRecentlyCreated) {
                $group->increment('member_count');
            } elseif ($gm->status !== 'active') {
                $gm->update(['status' => 'active', 'left_at' => null]);
                $group->increment('member_count');
            }

            $conversation = $group->conversation;
            if ($conversation !== null) {
                ConversationParticipant::query()->firstOrCreate(
                    [
                        'university_id' => $group->university_id,
                        'conversation_id' => $conversation->id,
                        'membership_id' => $membershipId,
                    ],
                    ['joined_at' => now()->utc()],
                );
            }

            return $gm;
        });
    }

    public function removeMember(Group $group, string $membershipId): bool
    {
        return DB::transaction(function () use ($group, $membershipId): bool {
            $gm = GroupMembership::query()
                ->where('university_id', $group->university_id)
                ->where('group_id', $group->id)
                ->where('membership_id', $membershipId)
                ->first();

            if ($gm === null) {
                return false;
            }

            $wasActive = $gm->status === 'active';
            $gm->delete();

            if ($wasActive && $group->member_count > 0) {
                $group->decrement('member_count');
            }

            if ($group->conversation !== null) {
                ConversationParticipant::query()
                    ->where('university_id', $group->university_id)
                    ->where('conversation_id', $group->conversation->id)
                    ->where('membership_id', $membershipId)
                    ->delete();
            }

            return true;
        });
    }

    /**
     * Evaluates group join policy so authorized students can join multiple academic groups safely.
     *
     * @return array{outcome: 'joined'|'requested'|'forbidden', membership?: GroupMembership, join_request?: GroupJoinRequest, reason?: string}
     */
    public function requestOrJoinGroup(
        Group $group,
        string $membershipId,
        ?string $inviteToken = null,
        ?string $message = null,
    ): array {
        $existing = GroupMembership::query()
            ->where('university_id', $group->university_id)
            ->where('group_id', $group->id)
            ->where('membership_id', $membershipId)
            ->where('status', 'active')
            ->first();

        if ($existing !== null) {
            return ['outcome' => 'joined', 'membership' => $existing];
        }

        if ($group->join_policy === 'open_university') {
            return ['outcome' => 'joined', 'membership' => $this->addMember($group, $membershipId, 'member')];
        }

        if ($group->join_policy === 'auto_enrollment') {
            $isEnrolled = $group->course_offering_id !== null
                && CourseEnrollment::query()
                    ->where('university_id', $group->university_id)
                    ->where('course_offering_id', $group->course_offering_id)
                    ->where('membership_id', $membershipId)
                    ->where('status', 'enrolled')
                    ->exists();

            if (! $isEnrolled) {
                return ['outcome' => 'forbidden', 'reason' => 'You must be enrolled in this course offering to join this group.'];
            }

            return ['outcome' => 'joined', 'membership' => $this->addMember($group, $membershipId, 'member')];
        }

        if ($group->join_policy === 'approval_required') {
            $joinRequest = GroupJoinRequest::query()->firstOrCreate(
                [
                    'university_id' => $group->university_id,
                    'group_id' => $group->id,
                    'requester_membership_id' => $membershipId,
                    'status' => 'pending',
                ],
                ['message' => $message],
            );

            return ['outcome' => 'requested', 'join_request' => $joinRequest];
        }

        // invite_only: check direct invitation or valid invite token
        $invitation = GroupInvitation::query()
            ->where('university_id', $group->university_id)
            ->where('group_id', $group->id)
            ->where('status', 'pending')
            ->where(static function ($q) use ($membershipId, $inviteToken): void {
                $q->where('invitee_membership_id', $membershipId);
                if (is_string($inviteToken) && $inviteToken !== '') {
                    $q->orWhere('invite_token', $inviteToken);
                }
            })
            ->where(static function ($q): void {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now()->utc());
            })
            ->first();

        if ($invitation === null) {
            return ['outcome' => 'forbidden', 'reason' => 'A valid group invitation is required to join this group.'];
        }

        if ($invitation->max_uses !== null && $invitation->use_count >= $invitation->max_uses) {
            return ['outcome' => 'forbidden', 'reason' => 'This group invitation has reached its maximum uses.'];
        }

        return DB::transaction(function () use ($group, $membershipId, $invitation): array {
            $gm = $this->addMember($group, $membershipId, 'member');
            $invitation->increment('use_count');
            if ($invitation->invitee_membership_id === $membershipId) {
                $invitation->update(['status' => 'accepted', 'responded_at' => now()->utc()]);
            }

            return ['outcome' => 'joined', 'membership' => $gm];
        });
    }
}
