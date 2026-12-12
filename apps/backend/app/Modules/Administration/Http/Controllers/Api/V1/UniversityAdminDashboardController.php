<?php

declare(strict_types=1);

namespace App\Modules\Administration\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\Semester;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Moderation\Models\ModerationReport;
use App\Modules\Notices\Models\AcademicNotice;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class UniversityAdminDashboardController extends Controller
{
    public function overview(Request $request, UniversityContext $context): JsonResponse
    {
        $isAuthorized = (bool) $request->user()?->is_super_admin
            || $context->hasPermission('departments.manage')
            || $context->hasPermission('academic.manage')
            || $context->hasPermission('memberships.manage')
            || $context->hasPermission('memberships.verify');

        if (! $isAuthorized) {
            return ApiResponse::error('FORBIDDEN', 'University administrator privileges are required.', 403);
        }

        $universityId = $context->requireUniversityId();

        $recentAuditLogs = AuditLog::query()
            ->with('actorUser:id,name,email')
            ->where('university_id', $universityId)
            ->latest('created_at')
            ->limit(10)
            ->get()
            ->map(static fn (AuditLog $log): array => [
                'id' => $log->id,
                'action' => $log->action,
                'actor' => $log->actorUser?->only(['id', 'name', 'email']),
                'ip_address' => $log->ip_address,
                'created_at' => $log->created_at?->utc()->toIso8601ZuluString(),
            ])
            ->values();

        return ApiResponse::success([
            'university_id' => $universityId,
            'metrics' => [
                'departments' => Department::query()->where('university_id', $universityId)->count(),
                'programs' => AcademicProgram::query()->where('university_id', $universityId)->count(),
                'semesters' => Semester::query()->where('university_id', $universityId)->count(),
                'courses' => Course::query()->where('university_id', $universityId)->count(),
                'course_offerings' => CourseOffering::query()->where('university_id', $universityId)->count(),
                'teachers' => TeacherProfile::query()->where('university_id', $universityId)->count(),
                'students' => StudentProfile::query()->where('university_id', $universityId)->count(),
                'pending_verifications' => VerificationRequest::query()
                    ->where('university_id', $universityId)
                    ->where('status', 'pending')
                    ->count(),
                'groups' => Group::query()->where('university_id', $universityId)->count(),
                'published_notices' => AcademicNotice::query()
                    ->where('university_id', $universityId)
                    ->where('status', 'published')
                    ->count(),
                'upcoming_events' => AcademicCalendarEvent::query()
                    ->where('university_id', $universityId)
                    ->where('starts_at', '>=', now()->utc())
                    ->count(),
                'open_reports' => ModerationReport::query()
                    ->where('university_id', $universityId)
                    ->whereIn('status', ['open', 'in_review'])
                    ->count(),
            ],
            'recent_activity' => $recentAuditLogs,
        ], 'University admin dashboard retrieved successfully.');
    }
}
