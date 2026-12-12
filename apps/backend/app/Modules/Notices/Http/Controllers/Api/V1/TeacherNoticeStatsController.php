<?php

declare(strict_types=1);

namespace App\Modules\Notices\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeUserState;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class TeacherNoticeStatsController extends Controller
{
    public function myNotices(Request $request, UniversityContext $context): JsonResponse
    {
        $isAllowed = (bool) $request->user()?->is_super_admin
            || $context->hasPermission('notices.publish')
            || $context->hasPermission('memberships.manage');

        if (! $isAllowed) {
            return ApiResponse::error('FORBIDDEN', 'Notice publishing privileges are required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('memberships.manage');

        $query = AcademicNotice::query()
            ->with(['course:id,code,title', 'groups:id,name,type', 'author.user:id,name'])
            ->where('university_id', $universityId)
            ->latest('published_at')
            ->latest('created_at');

        if (! $isAdmin && $context->membershipId() !== null) {
            $query->where('author_membership_id', $context->membershipId());
        }

        $notices = $query->limit(50)->get();
        if ($notices->isEmpty()) {
            return ApiResponse::success([], 'Teacher notices with read statistics retrieved successfully.');
        }

        $noticeIds = $notices->pluck('id')->all();

        // Batch #1: aggregate read/acknowledged/completed states for all notices in 1 SQL query (eliminates N+1)
        $stateAggregates = NoticeUserState::query()
            ->where('university_id', $universityId)
            ->whereIn('notice_id', $noticeIds)
            ->groupBy('notice_id')
            ->selectRaw('notice_id')
            ->selectRaw('SUM(CASE WHEN is_read = 1 THEN 1 ELSE 0 END) as read_cnt')
            ->selectRaw('SUM(CASE WHEN is_acknowledged = 1 THEN 1 ELSE 0 END) as ack_cnt')
            ->selectRaw('SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END) as comp_cnt')
            ->get()
            ->keyBy('notice_id');

        // Batch #2: collect active group memberships across all referenced groups in 1 SQL query
        $allGroupIds = $notices
            ->flatMap(static fn (AcademicNotice $n) => $n->groups->pluck('id'))
            ->unique()
            ->values()
            ->all();

        $membersByGroup = [];
        if ($allGroupIds !== []) {
            $groupMemberships = GroupMembership::query()
                ->where('university_id', $universityId)
                ->whereIn('group_id', $allGroupIds)
                ->where('status', 'active')
                ->get(['group_id', 'membership_id']);

            foreach ($groupMemberships as $gm) {
                $membersByGroup[$gm->group_id][$gm->membership_id] = true;
            }
        }

        $items = $notices->map(static function (AcademicNotice $notice) use ($stateAggregates, $membersByGroup): array {
            $uniqueEligible = [];
            foreach ($notice->groups as $group) {
                if (isset($membersByGroup[$group->id])) {
                    foreach ($membersByGroup[$group->id] as $memberId => $flag) {
                        $uniqueEligible[$memberId] = $flag;
                    }
                }
            }

            $agg = $stateAggregates->get($notice->id);

            return [
                'id' => $notice->id,
                'title' => $notice->title,
                'body' => $notice->body,
                'notice_type' => $notice->notice_type,
                'priority' => $notice->priority,
                'status' => $notice->status,
                'course' => $notice->course?->only(['id', 'code', 'title']),
                'author' => $notice->author?->user?->name,
                'target_groups' => $notice->groups->map(static fn ($g): array => $g->only(['id', 'name', 'type']))->values()->all(),
                'published_at' => $notice->published_at?->utc()->toIso8601ZuluString(),
                'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
                'stats' => [
                    'eligible_count' => count($uniqueEligible),
                    'read_count' => (int) ($agg?->read_cnt ?? 0),
                    'acknowledged_count' => (int) ($agg?->ack_cnt ?? 0),
                    'completed_count' => (int) ($agg?->comp_cnt ?? 0),
                ],
            ];
        })->values();

        return ApiResponse::success($items, 'Teacher notices with read statistics retrieved successfully.');
    }

    public function showStats(Request $request, string $noticeId, UniversityContext $context): JsonResponse
    {
        $isAllowed = (bool) $request->user()?->is_super_admin
            || $context->hasPermission('notices.publish')
            || $context->hasPermission('memberships.manage');

        if (! $isAllowed) {
            return ApiResponse::error('FORBIDDEN', 'Notice analytics require teacher or administrator privileges.', 403);
        }

        $universityId = $context->requireUniversityId();
        $notice = AcademicNotice::query()
            ->with(['course:id,code,title', 'groups:id,name,type'])
            ->where('university_id', $universityId)
            ->find($noticeId);

        if ($notice === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic notice not found.', 404);
        }

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('memberships.manage');
        if (! $isAdmin && $notice->author_membership_id !== $context->membershipId()) {
            return ApiResponse::error('FORBIDDEN', 'You can only view read statistics for notices you published.', 403);
        }

        $groupIds = $notice->groups->pluck('id')->all();
        $eligibleMemberIds = $groupIds !== []
            ? GroupMembership::query()
                ->where('university_id', $universityId)
                ->whereIn('group_id', $groupIds)
                ->where('status', 'active')
                ->pluck('membership_id')
                ->unique()
                ->values()
                ->all()
            : [];

        $statesByMember = NoticeUserState::query()
            ->where('university_id', $universityId)
            ->where('notice_id', $notice->id)
            ->get()
            ->keyBy('membership_id');

        $members = UniversityMembership::query()
            ->with(['user:id,name,email', 'studentProfile:id,membership_id,student_id,batch_code'])
            ->where('university_id', $universityId)
            ->whereIn('id', $eligibleMemberIds)
            ->get()
            ->map(static function (UniversityMembership $m) use ($statesByMember): array {
                /** @var NoticeUserState|null $state */
                $state = $statesByMember->get($m->id);

                return [
                    'membership_id' => $m->id,
                    'name' => $m->user?->name,
                    'email' => $m->user?->email,
                    'student_id' => $m->studentProfile?->student_id,
                    'is_read' => (bool) ($state?->is_read ?? false),
                    'read_at' => $state?->read_at?->utc()->toIso8601ZuluString(),
                    'is_acknowledged' => (bool) ($state?->is_acknowledged ?? false),
                    'is_completed' => (bool) ($state?->is_completed ?? false),
                ];
            })
            ->values();

        $eligibleCount = $members->count();
        $readCount = $members->where('is_read', true)->count();
        $ackCount = $members->where('is_acknowledged', true)->count();
        $compCount = $members->where('is_completed', true)->count();

        return ApiResponse::success([
            'notice' => [
                'id' => $notice->id,
                'title' => $notice->title,
                'notice_type' => $notice->notice_type,
                'status' => $notice->status,
                'course' => $notice->course?->only(['id', 'code', 'title']),
                'target_groups' => $notice->groups->map(static fn ($g): array => $g->only(['id', 'name', 'type']))->values()->all(),
                'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
            ],
            'summary' => [
                'eligible_count' => $eligibleCount,
                'read_count' => $readCount,
                'unread_count' => max(0, $eligibleCount - $readCount),
                'read_percentage' => $eligibleCount > 0 ? round(($readCount / $eligibleCount) * 100, 1) : 0.0,
                'acknowledged_count' => $ackCount,
                'completed_count' => $compCount,
            ],
            'recipients' => $members,
        ], 'Notice read statistics retrieved successfully.');
    }
}
