<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Notifications\Jobs\DispatchUniversityAnnouncementJob;
use App\Modules\Notifications\Services\NotificationDispatcherService;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

final class AdminNotificationController extends Controller
{
    public function broadcastAnnouncement(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $request->user()?->is_super_admin && ! $context->hasPermission('memberships.manage')) {
            return ApiResponse::error('FORBIDDEN', 'Only University Administrators may broadcast university-wide announcements.', 403);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'min:3', 'max:200'],
            'body' => ['required', 'string', 'min:3', 'max:4000'],
        ]);

        $universityId = $context->requireUniversityId();
        $announcementId = (string) Str::ulid();

        AuditLog::create([
            'university_id' => $universityId,
            'actor_user_id' => $request->user()?->id,
            'actor_membership_id' => $context->membershipId(),
            'action' => 'university.announcement.dispatched',
            'auditable_id' => $announcementId,
            'after_json' => ['title' => $validated['title']],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now()->utc(),
        ]);

        DispatchUniversityAnnouncementJob::dispatch(
            universityId: $universityId,
            announcementId: $announcementId,
            title: trim((string) $validated['title']),
            body: trim((string) $validated['body']),
        );

        return ApiResponse::created([
            'announcement_id' => $announcementId,
            'university_id' => $universityId,
            'status' => 'queued',
        ], 'University announcement queued for delivery.');
    }

    public function retryFailed(Request $request, UniversityContext $context, NotificationDispatcherService $dispatcher): JsonResponse
    {
        if (! $request->user()?->is_super_admin && ! $context->hasPermission('memberships.manage')) {
            return ApiResponse::error('FORBIDDEN', 'Only administrators may retry failed notification deliveries.', 403);
        }

        $requeued = $dispatcher->retryFailedDeliveries($context->requireUniversityId());

        return ApiResponse::success([
            'requeued_count' => $requeued,
        ], 'Failed notification deliveries queued for retry.');
    }
}
