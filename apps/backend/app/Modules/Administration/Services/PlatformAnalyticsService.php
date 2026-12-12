<?php

declare(strict_types=1);

namespace App\Modules\Administration\Services;

use App\Models\User;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;

final class PlatformAnalyticsService
{
    /** @return array<string, mixed> */
    public function getOverview(): array
    {
        $universities = University::query()
            ->withCount(['departments', 'memberships', 'groups'])
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'is_active']);

        return [
            'totals' => [
                'universities_total' => University::query()->count(),
                'universities_active' => University::query()->where('is_active', true)->count(),
                'users_total' => User::query()->count(),
                'users_last_7_days' => User::query()->where('created_at', '>=', now()->utc()->subDays(7))->count(),
                'memberships_approved' => UniversityMembership::query()->withoutGlobalScope('university')->where('status', MembershipStatus::Approved->value)->count(),
                'memberships_pending' => UniversityMembership::query()->withoutGlobalScope('university')->whereIn('status', [MembershipStatus::PendingEmail->value, MembershipStatus::PendingVerification->value])->count(),
                'memberships_suspended' => UniversityMembership::query()->withoutGlobalScope('university')->where('status', MembershipStatus::Suspended->value)->count(),
                'departments_total' => Department::query()->withoutGlobalScope('university')->count(),
                'programs_total' => AcademicProgram::query()->withoutGlobalScope('university')->count(),
                'courses_total' => Course::query()->withoutGlobalScope('university')->count(),
                'course_offerings_total' => CourseOffering::query()->withoutGlobalScope('university')->count(),
                'course_enrollments_total' => CourseEnrollment::query()->withoutGlobalScope('university')->count(),
                'groups_total' => Group::query()->withoutGlobalScope('university')->count(),
                'pending_verifications' => VerificationRequest::query()->withoutGlobalScope('university')->where('status', 'pending')->count(),
            ],
            'universities' => $universities->map(static fn (University $u): array => [
                'id' => $u->id,
                'code' => $u->code,
                'name' => $u->name,
                'is_active' => $u->is_active,
                'departments_count' => $u->departments_count,
                'memberships_count' => $u->memberships_count,
                'groups_count' => $u->groups_count,
            ])->values()->all(),
        ];
    }
}
