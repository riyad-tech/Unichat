<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Policies;

use App\Models\User;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Shared\Context\UniversityContext;

final class CalendarPolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function viewAny(User $user): bool
    {
        return $user->is_super_admin || $this->context->hasUniversity();
    }

    public function manage(User $user, ?AcademicCalendarEvent $event = null): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if ($event !== null && $event->university_id !== $this->context->universityId()) {
            return false;
        }

        if ($this->context->hasPermission('calendar.manage')) {
            if ($event === null || $this->context->hasPermission('memberships.manage')) {
                return true;
            }

            return $event->created_by_membership_id === $this->context->membershipId();
        }

        return false;
    }
}
