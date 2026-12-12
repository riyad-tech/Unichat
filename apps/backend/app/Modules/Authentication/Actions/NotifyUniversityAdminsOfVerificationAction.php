<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Actions;

use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Notifications\Models\UserNotification;
use App\Shared\Enums\MembershipStatus;

final class NotifyUniversityAdminsOfVerificationAction
{
    public function execute(VerificationRequest $verificationRequest): void
    {
        $adminRoleIds = Role::query()
            ->where('scope_key', 'global')
            ->whereIn('slug', ['university_admin', 'department_admin'])
            ->pluck('id')
            ->all();

        if ($adminRoleIds === []) {
            return;
        }

        $admins = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $verificationRequest->university_id)
            ->where('status', MembershipStatus::Approved->value)
            ->whereIn('primary_role_id', $adminRoleIds)
            ->get();

        foreach ($admins as $adminMembership) {
            UserNotification::create([
                'user_id' => $adminMembership->user_id,
                'university_id' => $verificationRequest->university_id,
                'membership_id' => $adminMembership->id,
                'category' => 'system',
                'title' => 'New Verification Application Pending',
                'body' => sprintf(
                    'A new %s verification request (%s) is awaiting review.',
                    $verificationRequest->requested_role_slug,
                    $verificationRequest->submitted_student_id ?? $verificationRequest->submitted_employee_id ?? $verificationRequest->submitted_institutional_email,
                ),
                'data_json' => [
                    'verification_request_id' => $verificationRequest->id,
                    'requested_role_slug' => $verificationRequest->requested_role_slug,
                ],
                'created_at' => now()->utc(),
            ]);
        }
    }
}
