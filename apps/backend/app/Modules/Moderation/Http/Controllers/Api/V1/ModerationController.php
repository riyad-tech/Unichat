<?php

declare(strict_types=1);

namespace App\Modules\Moderation\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Moderation\Models\ModerationAction;
use App\Modules\Moderation\Models\ModerationReport;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ModerationController extends Controller
{
    public function submitReport(Request $request, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $validated = $request->validate([
            'target_type' => ['required', 'string', 'in:message,notice,group,membership,file'],
            'target_id' => ['required', 'string', 'max:40'],
            'reason' => ['required', 'string', 'in:spam,harassment,inappropriate,misinformation,impersonation,other'],
            'details' => ['nullable', 'string', 'max:2000'],
        ]);

        $report = ModerationReport::create([
            'university_id' => $membership->university_id,
            'reporter_membership_id' => $membership->id,
            'target_type' => (string) $validated['target_type'],
            'target_id' => (string) $validated['target_id'],
            'reason' => (string) $validated['reason'],
            'details' => $validated['details'] ?? null,
            'status' => 'open',
        ]);

        return ApiResponse::created($report, 'Report submitted for moderation review.');
    }

    public function indexUniversityReports(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $request->user()?->is_super_admin && ! $context->hasPermission('moderation.review')) {
            return ApiResponse::error('FORBIDDEN', 'You do not have permission to review university moderation reports.', 403);
        }

        $universityId = $context->requireUniversityId();
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = ModerationReport::query()
            ->with(['reporter.user:id,name,email', 'resolver.user:id,name,email', 'actions'])
            ->where('university_id', $universityId)
            ->latest('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        $paginator = $query->paginate($perPage);

        return ApiResponse::paginatedOffset($paginator, null, 'University moderation reports retrieved successfully.');
    }

    public function resolveUniversityReport(Request $request, string $reportId, UniversityContext $context): JsonResponse
    {
        if (! $request->user()?->is_super_admin && ! $context->hasPermission('moderation.review')) {
            return ApiResponse::error('FORBIDDEN', 'You do not have permission to moderate reports.', 403);
        }

        $universityId = $context->requireUniversityId();
        $report = ModerationReport::query()
            ->where('university_id', $universityId)
            ->find($reportId);

        if ($report === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Moderation report not found in this university.', 404);
        }

        $validated = $request->validate([
            'status' => ['required', 'string', 'in:in_review,resolved,dismissed'],
            'action_type' => ['nullable', 'string', 'in:warn,delete_message,mute_group,mute_university,suspend_membership,ban_group,restore,dismiss'],
            'resolution_notes' => ['required', 'string', 'min:3', 'max:2000'],
            'target_membership_id' => ['nullable', 'string'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $moderatorMembershipId = $context->membershipId();

        $updated = DB::transaction(function () use ($report, $validated, $actor, $moderatorMembershipId, $request): ModerationReport {
            $before = ['status' => $report->status, 'resolution_notes' => $report->resolution_notes];

            $report->update([
                'status' => (string) $validated['status'],
                'resolved_by_membership_id' => in_array($validated['status'], ['resolved', 'dismissed'], true)
                    ? $moderatorMembershipId
                    : null,
                'resolved_at' => in_array($validated['status'], ['resolved', 'dismissed'], true)
                    ? now()->utc()
                    : null,
                'resolution_notes' => (string) $validated['resolution_notes'],
            ]);

            if (! empty($validated['action_type']) && $moderatorMembershipId !== null) {
                ModerationAction::create([
                    'university_id' => $report->university_id,
                    'report_id' => $report->id,
                    'moderator_membership_id' => $moderatorMembershipId,
                    'target_membership_id' => $validated['target_membership_id'] ?? null,
                    'action_type' => (string) $validated['action_type'],
                    'reason' => (string) $validated['resolution_notes'],
                    'created_at' => now()->utc(),
                ]);
            }

            AuditLog::create([
                'university_id' => $report->university_id,
                'actor_user_id' => $actor->id,
                'actor_membership_id' => $moderatorMembershipId,
                'action' => 'moderation.report.'.$validated['status'],
                'auditable_type' => ModerationReport::class,
                'auditable_id' => $report->id,
                'before_json' => $before,
                'after_json' => ['status' => $report->status, 'action_type' => $validated['action_type'] ?? null],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $report->fresh(['reporter.user:id,name,email', 'resolver.user:id,name,email', 'actions']);
        });

        return ApiResponse::success($updated, 'Moderation report updated successfully.');
    }

    public function indexPlatformReports(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = ModerationReport::query()
            ->withoutGlobalScope('university')
            ->with(['university:id,code,name', 'reporter.user:id,name,email', 'resolver.user:id,name,email'])
            ->latest('created_at');

        if ($request->filled('university_id')) {
            $query->where('university_id', (string) $request->input('university_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        $paginator = $query->paginate($perPage);

        return ApiResponse::paginatedOffset($paginator, null, 'Platform moderation reports retrieved successfully.');
    }

    public function resolvePlatformReport(Request $request, string $reportId): JsonResponse
    {
        $report = ModerationReport::query()
            ->withoutGlobalScope('university')
            ->find($reportId);

        if ($report === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Moderation report not found.', 404);
        }

        $validated = $request->validate([
            'status' => ['required', 'string', 'in:in_review,resolved,dismissed'],
            'resolution_notes' => ['required', 'string', 'min:3', 'max:2000'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $updated = DB::transaction(function () use ($report, $validated, $actor, $request): ModerationReport {
            $before = ['status' => $report->status];

            $report->update([
                'status' => (string) $validated['status'],
                'resolved_at' => in_array($validated['status'], ['resolved', 'dismissed'], true)
                    ? now()->utc()
                    : null,
                'resolution_notes' => (string) $validated['resolution_notes'],
            ]);

            AuditLog::create([
                'university_id' => $report->university_id,
                'actor_user_id' => $actor->id,
                'action' => 'super_admin.moderation.report.'.$validated['status'],
                'auditable_type' => ModerationReport::class,
                'auditable_id' => $report->id,
                'before_json' => $before,
                'after_json' => ['status' => $report->status, 'resolution_notes' => $report->resolution_notes],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $report->fresh(['university:id,code,name', 'reporter.user:id,name,email']);
        });

        return ApiResponse::success($updated, 'Platform moderation report updated successfully.');
    }
}
