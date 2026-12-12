<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Policies;

use App\Models\User;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Shared\Context\UniversityContext;

final class ConversationPolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function participate(User $user, Conversation $conversation): bool
    {
        $membershipId = $this->context->membershipId();
        if ($membershipId === null || $conversation->university_id !== $this->context->universityId()) {
            return false;
        }

        return ConversationParticipant::query()
            ->where('university_id', $conversation->university_id)
            ->where('conversation_id', $conversation->id)
            ->where('membership_id', $membershipId)
            ->exists();
    }

    public function sendMessage(User $user, Conversation $conversation, string $messageType = 'text'): bool
    {
        if (! $this->participate($user, $conversation)) {
            return false;
        }

        if ($conversation->type !== 'group' || $conversation->group_id === null) {
            return true;
        }

        $conversation->loadMissing('group');
        $group = $conversation->group;
        if ($group === null || $group->is_archived) {
            return false;
        }

        $gm = GroupMembership::query()
            ->where('university_id', $conversation->university_id)
            ->where('group_id', $group->id)
            ->where('membership_id', $this->context->membershipId())
            ->where('status', 'active')
            ->first();

        if ($gm === null) {
            return false;
        }

        if ($gm->is_muted && ($gm->muted_until === null || $gm->muted_until->isFuture())) {
            return false;
        }

        $isGroupModerator = in_array($gm->role, ['owner', 'admin', 'moderator'], true);
        if ($isGroupModerator) {
            return true;
        }

        // Announcement-only mode blocks non-moderators
        if ($group->is_read_only) {
            return false;
        }

        $perms = $group->permissions_json ?? [];
        if (($perms['can_send_messages'] ?? true) === false) {
            return false;
        }

        if (in_array($messageType, ['image', 'pdf', 'document', 'file'], true) && ($perms['can_send_media'] ?? true) === false) {
            return false;
        }

        if ($messageType === 'voice' && ($perms['can_send_voice'] ?? true) === false) {
            return false;
        }

        return true;
    }

    public function editMessage(User $user, Message $message): bool
    {
        $membershipId = $this->context->membershipId();

        return $membershipId !== null
            && $message->university_id === $this->context->universityId()
            && $message->sender_membership_id === $membershipId;
    }

    public function deleteMessage(User $user, Message $message): bool
    {
        if ($message->university_id !== $this->context->universityId()) {
            return false;
        }

        $membershipId = $this->context->membershipId();
        if ($membershipId !== null && $message->sender_membership_id === $membershipId) {
            return true;
        }

        if ($user->is_super_admin || $this->context->hasPermission('memberships.manage')) {
            return true;
        }

        $message->loadMissing('conversation');
        if ($message->conversation?->type === 'group' && $message->conversation->group_id !== null && $membershipId !== null) {
            return GroupMembership::query()
                ->where('university_id', $message->university_id)
                ->where('group_id', $message->conversation->group_id)
                ->where('membership_id', $membershipId)
                ->where('status', 'active')
                ->whereIn('role', ['owner', 'admin', 'moderator'])
                ->exists();
        }

        return false;
    }

    public function pinMessage(User $user, Conversation $conversation): bool
    {
        if (! $this->participate($user, $conversation)) {
            return false;
        }

        if ($conversation->type === 'direct') {
            return true;
        }

        if ($user->is_super_admin || $this->context->hasPermission('messages.pin')) {
            return true;
        }

        $conversation->loadMissing('group');
        if (($conversation->group?->permissions_json['can_pin_messages'] ?? false) === true) {
            return true;
        }

        return GroupMembership::query()
            ->where('university_id', $conversation->university_id)
            ->where('group_id', $conversation->group_id)
            ->where('membership_id', $this->context->membershipId())
            ->where('status', 'active')
            ->whereIn('role', ['owner', 'admin', 'moderator'])
            ->exists();
    }
}
