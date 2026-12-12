<?php

declare(strict_types=1);

namespace App\Modules\Academic\Policies;

use App\Models\User;
use App\Shared\Context\UniversityContext;
use Illuminate\Database\Eloquent\Model;

final class AcademicManagementPolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->is_super_admin || $this->context->hasUniversity();
    }

    public function manage(User $user, ?Model $model = null): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if ($model !== null && $model->getAttribute('university_id') !== $this->context->universityId()) {
            return false;
        }

        return $this->context->hasPermission('academic.manage');
    }

    public function manageEnrollments(User $user, ?Model $model = null): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if ($model !== null && $model->getAttribute('university_id') !== $this->context->universityId()) {
            return false;
        }

        return $this->context->hasPermission('enrollments.manage')
            || $this->context->hasPermission('academic.manage');
    }
}
