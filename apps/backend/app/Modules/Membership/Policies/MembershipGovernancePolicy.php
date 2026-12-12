<?php

declare(strict_types=1);

namespace App\Modules\Membership\Policies;

use App\Models\User;
use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\UniversityRole;

final class MembershipGovernancePolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function suspend(User $actor, UniversityMembership $target): bool
    {
        if ($actor->id === $target->user_id) {
            return false;
        }

        $target->loadMissing(['user', 'primaryRole', 'studentProfile', 'teacherProfile']);

        if ($target->user?->is_super_admin) {
            return false;
        }

        if ($actor->is_super_admin) {
            return true;
        }

        if ($target->university_id !== $this->context->universityId()) {
            return false;
        }

        if (! $this->context->hasPermission('memberships.manage')) {
            return false;
        }

        $actorRole = $this->context->role();
        $targetRoleSlug = $target->primaryRole?->slug;

        if ($actorRole === UniversityRole::UniversityAdmin) {
            return $targetRoleSlug !== UniversityRole::UniversityAdmin->value;
        }

        if ($actorRole === UniversityRole::DepartmentAdmin) {
            $actorDeptId = $this->context->membership()?->teacherProfile?->department_id;
            $targetDeptId = $target->studentProfile?->department_id ?? $target->teacherProfile?->department_id;

            return $actorDeptId !== null
                && $actorDeptId === $targetDeptId
                && in_array($targetRoleSlug, ['student', 'class_representative'], true);
        }

        return false;
    }

    public function unsuspend(User $actor, UniversityMembership $target): bool
    {
        return $this->suspend($actor, $target);
    }

    public function assignRole(User $actor, UniversityMembership $target, string $roleSlug): bool
    {
        if ($roleSlug === 'super_admin') {
            return false;
        }

        if ($actor->is_super_admin) {
            return in_array($roleSlug, ['university_admin', 'department_admin', 'teacher', 'class_representative', 'student', 'staff'], true);
        }

        if ($target->university_id !== $this->context->universityId()) {
            return false;
        }

        if (! $this->context->hasPermission('memberships.manage')) {
            return false;
        }

        $actorRole = $this->context->role();

        if ($actorRole === UniversityRole::UniversityAdmin) {
            return in_array($roleSlug, ['department_admin', 'teacher', 'class_representative', 'student', 'staff'], true);
        }

        if ($actorRole === UniversityRole::DepartmentAdmin) {
            $actorDeptId = $this->context->membership()?->teacherProfile?->department_id;
            $target->loadMissing(['studentProfile', 'teacherProfile']);
            $targetDeptId = $target->studentProfile?->department_id ?? $target->teacherProfile?->department_id;

            return $actorDeptId !== null
                && $actorDeptId === $targetDeptId
                && in_array($roleSlug, ['class_representative', 'student'], true);
        }

        return false;
    }
}
