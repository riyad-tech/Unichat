<?php

declare(strict_types=1);

namespace App\Modules\Departments\Policies;

use App\Models\User;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\UniversityRole;

final class DepartmentManagementPolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->is_super_admin || $this->context->hasUniversity();
    }

    public function manage(User $user, Department|AcademicProgram|null $model = null): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if (! $this->context->hasPermission('departments.manage')) {
            return false;
        }

        if ($model !== null && $model->university_id !== $this->context->universityId()) {
            return false;
        }

        if ($this->context->role() === UniversityRole::DepartmentAdmin) {
            $actorDeptId = $this->context->membership()?->teacherProfile?->department_id;
            if ($model instanceof Department) {
                return $actorDeptId !== null && $model->id === $actorDeptId;
            }
            if ($model instanceof AcademicProgram) {
                return $actorDeptId !== null && $model->department_id === $actorDeptId;
            }
        }

        return true;
    }
}
