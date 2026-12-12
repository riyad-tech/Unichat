<?php

declare(strict_types=1);

namespace App\Modules\Membership\Policies;

use App\Models\User;
use App\Modules\Membership\Models\VerificationRequest;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\UniversityRole;

final class VerificationRequestPolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function viewAny(User $user): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        return $this->context->hasPermission('memberships.verify');
    }

    public function view(User $user, VerificationRequest $verificationRequest): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if ($verificationRequest->university_id !== $this->context->universityId()) {
            return false;
        }

        if (! $this->context->hasPermission('memberships.verify')) {
            return false;
        }

        return $this->departmentScopeAllows($verificationRequest);
    }

    public function viewDocument(User $user, VerificationRequest $verificationRequest): bool
    {
        if ($verificationRequest->user_id === $user->id) {
            return true;
        }

        return $this->view($user, $verificationRequest);
    }

    public function approve(User $user, VerificationRequest $verificationRequest): bool
    {
        if (! $this->view($user, $verificationRequest)) {
            return false;
        }

        if ($user->is_super_admin) {
            return true;
        }

        $requestedRole = $verificationRequest->requested_role_slug;
        $actorRole = $this->context->role();

        if ($actorRole === UniversityRole::UniversityAdmin) {
            return in_array($requestedRole, ['student', 'class_representative', 'teacher', 'staff', 'department_admin'], true);
        }

        if ($actorRole === UniversityRole::DepartmentAdmin) {
            return in_array($requestedRole, ['student', 'class_representative', 'teacher'], true);
        }

        return false;
    }

    public function reject(User $user, VerificationRequest $verificationRequest): bool
    {
        return $this->approve($user, $verificationRequest);
    }

    private function departmentScopeAllows(VerificationRequest $verificationRequest): bool
    {
        if ($this->context->role() !== UniversityRole::DepartmentAdmin) {
            return true;
        }

        $actorMembership = $this->context->membership();
        $actorDeptId = $actorMembership?->teacherProfile?->department_id;

        if ($actorDeptId === null) {
            return false;
        }

        $verificationRequest->loadMissing(['membership.studentProfile', 'membership.teacherProfile']);
        $applicantDeptId = $verificationRequest->membership?->studentProfile?->department_id
            ?? $verificationRequest->membership?->teacherProfile?->department_id;

        return $applicantDeptId !== null && $applicantDeptId === $actorDeptId;
    }
}
