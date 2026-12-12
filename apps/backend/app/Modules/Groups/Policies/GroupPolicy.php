<?php

declare(strict_types=1);

namespace App\Modules\Groups\Policies;

use App\Models\User;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Shared\Context\UniversityContext;

final class GroupPolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->is_super_admin || $this->context->hasUniversity();
    }

    public function create(User $user): bool
    {
        return $user->is_super_admin || $this->context->hasPermission('groups.create');
    }

    public function manage(User $user, Group $group): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if ($group->university_id !== $this->context->universityId()) {
            return false;
        }

        if ($this->context->hasPermission('groups.manage')) {
            // Teachers can manage groups they own/admin; University/Dept Admins can manage any official group
            if ($this->context->hasPermission('memberships.manage')) {
                return true;
            }
        }

        $membershipId = $this->context->membershipId();
        if ($membershipId === null) {
            return false;
        }

        return GroupMembership::query()
            ->where('university_id', $group->university_id)
            ->where('group_id', $group->id)
            ->where('membership_id', $membershipId)
            ->where('status', 'active')
            ->whereIn('role', ['owner', 'admin'])
            ->exists();
    }
}
