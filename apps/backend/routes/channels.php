<?php

declare(strict_types=1);

use App\Models\User;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Broadcast Channels (Laravel Reverb)
|--------------------------------------------------------------------------
| Every private and presence channel strictly verifies:
| 1. Authenticated, non-suspended User
| 2. Approved UniversityMembership for the channel's {universityId}
| 3. Active participation in the target group or conversation
*/

Broadcast::channel('university.{universityId}.user.{userId}', static function (User $user, string $universityId, string $userId): bool {
    if ($user->status === AccountStatus::Suspended->value || (string) $user->id !== $userId) {
        return false;
    }

    return UniversityMembership::query()
        ->withoutGlobalScope('university')
        ->where('university_id', $universityId)
        ->where('user_id', $user->id)
        ->where('status', MembershipStatus::Approved->value)
        ->exists();
});

Broadcast::channel('university.{universityId}.presence', static function (User $user, string $universityId): array|bool {
    if ($user->status === AccountStatus::Suspended->value) {
        return false;
    }

    $membership = UniversityMembership::query()
        ->withoutGlobalScope('university')
        ->with('primaryRole:id,slug')
        ->where('university_id', $universityId)
        ->where('user_id', $user->id)
        ->where('status', MembershipStatus::Approved->value)
        ->first();

    if ($membership === null) {
        return false;
    }

    return [
        'id' => $user->id,
        'membership_id' => $membership->id,
        'name' => $user->name,
        'role' => $membership->primaryRole?->slug,
    ];
});

Broadcast::channel('university.{universityId}.group.{groupId}', static function (User $user, string $universityId, string $groupId): bool {
    if ($user->status === AccountStatus::Suspended->value) {
        return false;
    }

    $membershipId = UniversityMembership::query()
        ->withoutGlobalScope('university')
        ->where('university_id', $universityId)
        ->where('user_id', $user->id)
        ->where('status', MembershipStatus::Approved->value)
        ->value('id');

    if (! is_string($membershipId)) {
        return false;
    }

    return GroupMembership::query()
        ->withoutGlobalScope('university')
        ->where('university_id', $universityId)
        ->where('group_id', $groupId)
        ->where('membership_id', $membershipId)
        ->where('status', 'active')
        ->exists();
});

Broadcast::channel('university.{universityId}.conversation.{conversationId}', static function (User $user, string $universityId, string $conversationId): array|bool {
    if ($user->status === AccountStatus::Suspended->value) {
        return false;
    }

    $membership = UniversityMembership::query()
        ->withoutGlobalScope('university')
        ->with('primaryRole:id,slug')
        ->where('university_id', $universityId)
        ->where('user_id', $user->id)
        ->where('status', MembershipStatus::Approved->value)
        ->first();

    if ($membership === null) {
        return false;
    }

    $isParticipant = ConversationParticipant::query()
        ->withoutGlobalScope('university')
        ->where('university_id', $universityId)
        ->where('conversation_id', $conversationId)
        ->where('membership_id', $membership->id)
        ->exists();

    if (! $isParticipant) {
        return false;
    }

    return [
        'id' => $user->id,
        'membership_id' => $membership->id,
        'name' => $user->name,
        'role' => $membership->primaryRole?->slug,
    ];
});
