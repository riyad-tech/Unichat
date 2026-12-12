<?php

declare(strict_types=1);

namespace App\Modules\Notices\Policies;

use App\Models\User;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeTargetGroup;
use App\Shared\Context\UniversityContext;

final class AcademicNoticePolicy
{
    public function __construct(
        private readonly UniversityContext $context,
    ) {}

    public function publish(User $user): bool
    {
        return $user->is_super_admin || $this->context->hasPermission('notices.publish');
    }

    public function manage(User $user, AcademicNotice $notice): bool
    {
        if ($user->is_super_admin) {
            return true;
        }

        if ($notice->university_id !== $this->context->universityId()) {
            return false;
        }

        if ($this->context->hasPermission('memberships.manage')) {
            return true;
        }

        return $this->context->membershipId() !== null
            && $notice->author_membership_id === $this->context->membershipId();
    }

    public function view(User $user, AcademicNotice $notice): bool
    {
        if ($this->manage($user, $notice)) {
            return true;
        }

        if ($notice->university_id !== $this->context->universityId() || $this->context->membershipId() === null) {
            return false;
        }

        $targetGroupIds = NoticeTargetGroup::query()
            ->where('university_id', $notice->university_id)
            ->where('notice_id', $notice->id)
            ->pluck('group_id')
            ->all();

        if ($targetGroupIds === []) {
            return false;
        }

        return GroupMembership::query()
            ->where('university_id', $notice->university_id)
            ->where('membership_id', $this->context->membershipId())
            ->where('status', 'active')
            ->whereIn('group_id', $targetGroupIds)
            ->exists();
    }
}
