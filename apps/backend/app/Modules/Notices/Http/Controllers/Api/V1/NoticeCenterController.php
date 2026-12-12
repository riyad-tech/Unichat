<?php

declare(strict_types=1);

namespace App\Modules\Notices\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeUserState;
use App\Modules\Notices\Services\NoticeCountdownCalculator;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SqlLikeEscaper;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * Personal Smart Academic Notice Center aggregating canonical notices across all joined groups
 * with 13 smart filters, per-user read/saved/acknowledged/completed states, and UTC countdowns.
 */
final class NoticeCenterController extends Controller
{
    public function __construct(
        private readonly NoticeCountdownCalculator $countdown,
    ) {}

    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $validated = $request->validate([
            'filter' => [
                'nullable',
                'string',
                'in:all,quiz,assignment,presentation,class_test,exam,lab_task,general,unread,upcoming,overdue,completed,saved',
            ],
            'course_id' => ['nullable', 'string'],
            'group_id' => ['nullable', 'string'],
            'search' => ['nullable', 'string', 'max:200'],
            'include_cancelled' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $filter = (string) ($validated['filter'] ?? 'all');
        $includeCancelled = (bool) ($validated['include_cancelled'] ?? ($filter === 'all'));
        $perPage = (int) ($validated['per_page'] ?? 25);

        $joinedGroupIds = GroupMembership::query()
            ->where('university_id', $membership->university_id)
            ->where('membership_id', $membership->id)
            ->where('status', 'active')
            ->pluck('group_id')
            ->all();

        $query = AcademicNotice::query()
            ->visibleToMembership($membership, includeCancelled: $includeCancelled)
            ->with([
                'course:id,code,title',
                'author.user:id,name',
                'groups:id,name,type',
                'attachments.fileObject:id,original_name,mime_type,size_bytes',
                'userStates' => static fn ($q) => $q->where('membership_id', $membership->id),
            ]);

        $this->applyFilter($query, $filter, $membership->id);

        if (! empty($validated['course_id'])) {
            $query->where('academic_notices.course_id', (string) $validated['course_id']);
        }

        if (! empty($validated['group_id'])) {
            $groupId = (string) $validated['group_id'];
            $query->whereHas('targetGroups', fn ($q) => $q->where('group_id', $groupId));
        }

        if (! empty($validated['search'])) {
            $term = SqlLikeEscaper::contains((string) $validated['search']);
            $query->where(static function (Builder $q) use ($term): void {
                $q->where('academic_notices.title', 'like', $term)
                    ->orWhere('academic_notices.body', 'like', $term);
            });
        }

        $paginator = $query
            ->orderByDesc('academic_notices.is_pinned')
            ->orderByRaw('CASE WHEN academic_notices.deadline_at IS NULL THEN 1 ELSE 0 END ASC')
            ->orderBy('academic_notices.deadline_at')
            ->orderByDesc('academic_notices.published_at')
            ->paginate($perPage);

        $displayTz = $request->user()?->preferred_timezone;
        $items = collect($paginator->items())
            ->map(fn (AcademicNotice $notice): array => $this->formatNotice($notice, $joinedGroupIds, $displayTz))
            ->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'Academic Notice Center feed retrieved successfully.');
    }

    public function show(Request $request, string $noticeId, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $notice = AcademicNotice::query()
            ->with([
                'course:id,code,title',
                'author.user:id,name',
                'groups:id,name,type',
                'attachments.fileObject:id,original_name,mime_type,size_bytes',
                'userStates' => static fn ($q) => $q->where('membership_id', $membership->id),
            ])
            ->where('university_id', $membership->university_id)
            ->find($noticeId);

        if ($notice === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic notice not found.', 404);
        }

        Gate::authorize('view', $notice);

        $joinedGroupIds = GroupMembership::query()
            ->where('university_id', $membership->university_id)
            ->where('membership_id', $membership->id)
            ->where('status', 'active')
            ->pluck('group_id')
            ->all();

        return ApiResponse::success(
            $this->formatNotice($notice, $joinedGroupIds, $request->user()?->preferred_timezone),
            'Academic notice details retrieved successfully.',
        );
    }

    public function markRead(string $noticeId, UniversityContext $context): JsonResponse
    {
        return $this->updateUserState($noticeId, $context, static function (NoticeUserState $state): void {
            if (! $state->is_read) {
                $state->is_read = true;
                $state->read_at = now()->utc();
            }
        }, 'Notice marked as read.');
    }

    public function toggleSave(Request $request, string $noticeId, UniversityContext $context): JsonResponse
    {
        $explicit = $request->has('is_saved') ? $request->boolean('is_saved') : null;

        return $this->updateUserState($noticeId, $context, static function (NoticeUserState $state) use ($explicit): void {
            $next = $explicit ?? ! $state->is_saved;
            $state->is_saved = $next;
            $state->saved_at = $next ? now()->utc() : null;
        }, 'Notice saved state updated.');
    }

    public function acknowledge(string $noticeId, UniversityContext $context): JsonResponse
    {
        return $this->updateUserState($noticeId, $context, static function (NoticeUserState $state): void {
            $now = now()->utc();
            $state->is_read = true;
            $state->read_at = $state->read_at ?? $now;
            $state->is_acknowledged = true;
            $state->acknowledged_at = $state->acknowledged_at ?? $now;
        }, 'Notice acknowledged.');
    }

    public function toggleComplete(Request $request, string $noticeId, UniversityContext $context): JsonResponse
    {
        $explicit = $request->has('is_completed') ? $request->boolean('is_completed') : null;

        return $this->updateUserState($noticeId, $context, static function (NoticeUserState $state) use ($explicit): void {
            $now = now()->utc();
            $next = $explicit ?? ! $state->is_completed;
            $state->is_read = true;
            $state->read_at = $state->read_at ?? $now;
            $state->is_completed = $next;
            $state->completed_at = $next ? $now : null;
        }, 'Notice completion status updated.');
    }

    /**
     * @param  callable(NoticeUserState): void  $mutator
     */
    private function updateUserState(string $noticeId, UniversityContext $context, callable $mutator, string $message): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $notice = AcademicNotice::query()
            ->where('university_id', $membership->university_id)
            ->find($noticeId);

        if ($notice === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic notice not found.', 404);
        }

        Gate::authorize('view', $notice);

        $state = NoticeUserState::query()->firstOrNew([
            'university_id' => $membership->university_id,
            'notice_id' => $notice->id,
            'membership_id' => $membership->id,
        ]);

        $mutator($state);
        $state->save();

        return ApiResponse::success([
            'notice_id' => $notice->id,
            'is_read' => $state->is_read,
            'read_at' => $state->read_at?->utc()->toIso8601ZuluString(),
            'is_saved' => $state->is_saved,
            'saved_at' => $state->saved_at?->utc()->toIso8601ZuluString(),
            'is_acknowledged' => $state->is_acknowledged,
            'acknowledged_at' => $state->acknowledged_at?->utc()->toIso8601ZuluString(),
            'is_completed' => $state->is_completed,
            'completed_at' => $state->completed_at?->utc()->toIso8601ZuluString(),
            'countdown' => $this->countdown->calculate($notice, $state),
        ], $message);
    }

    /**
     * @param  Builder<AcademicNotice>  $query
     */
    private function applyFilter(Builder $query, string $filter, string $membershipId): void
    {
        $nowUtc = now()->utc();

        match ($filter) {
            'quiz', 'assignment', 'presentation', 'class_test', 'lab_task' => $query->where('academic_notices.notice_type', $filter),
            'exam' => $query->whereIn('academic_notices.notice_type', ['midterm_exam', 'final_exam']),
            'general' => $query->where('academic_notices.notice_type', 'general_notice'),
            'unread' => $query->whereDoesntHave('userStates', static fn ($q) => $q->where('membership_id', $membershipId)->where('is_read', true)),
            'saved' => $query->whereHas('userStates', static fn ($q) => $q->where('membership_id', $membershipId)->where('is_saved', true)),
            'completed' => $query->whereHas('userStates', static fn ($q) => $q->where('membership_id', $membershipId)->where('is_completed', true)),
            'upcoming' => $query
                ->where('academic_notices.status', 'published')
                ->whereNotNull('academic_notices.deadline_at')
                ->where('academic_notices.deadline_at', '>', $nowUtc)
                ->whereDoesntHave('userStates', static fn ($q) => $q->where('membership_id', $membershipId)->where('is_completed', true)),
            'overdue' => $query
                ->where('academic_notices.status', 'published')
                ->whereNotNull('academic_notices.deadline_at')
                ->where('academic_notices.deadline_at', '<=', $nowUtc)
                ->whereDoesntHave('userStates', static fn ($q) => $q->where('membership_id', $membershipId)->where('is_completed', true)),
            default => null,
        };
    }

    /**
     * @param  list<string>  $joinedGroupIds
     * @return array<string, mixed>
     */
    private function formatNotice(AcademicNotice $notice, array $joinedGroupIds, ?string $displayTimezone): array
    {
        /** @var NoticeUserState|null $state */
        $state = $notice->userStates->first();

        $sourceGroups = $notice->groups
            ->filter(static fn ($g): bool => in_array($g->id, $joinedGroupIds, true))
            ->map(static fn ($g): array => $g->only(['id', 'name', 'type']))
            ->values()
            ->all();

        return [
            'id' => $notice->id,
            'title' => $notice->title,
            'body' => $notice->body,
            'notice_type' => $notice->notice_type,
            'priority' => $notice->priority,
            'status' => $notice->status,
            'is_pinned' => $notice->is_pinned,
            'requires_acknowledgement' => $notice->requires_acknowledgement,
            'course' => $notice->course?->only(['id', 'code', 'title']),
            'teacher' => [
                'membership_id' => $notice->author_membership_id,
                'name' => $notice->author?->user?->name,
            ],
            'source_groups' => $sourceGroups,
            'published_at' => $notice->published_at?->utc()->toIso8601ZuluString(),
            'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
            'cancelled_at' => $notice->cancelled_at?->utc()->toIso8601ZuluString(),
            'cancellation_reason' => $notice->cancellation_reason,
            'attachments' => $notice->attachments->map(static fn ($a): array => [
                'id' => $a->id,
                'file_object_id' => $a->file_object_id,
                'original_name' => $a->fileObject?->original_name,
                'mime_type' => $a->fileObject?->mime_type,
                'size_bytes' => $a->fileObject?->size_bytes,
            ])->values()->all(),
            'countdown' => $this->countdown->calculate($notice, $state, $displayTimezone),
            'user_state' => [
                'is_read' => (bool) ($state?->is_read ?? false),
                'read_at' => $state?->read_at?->utc()->toIso8601ZuluString(),
                'is_saved' => (bool) ($state?->is_saved ?? false),
                'saved_at' => $state?->saved_at?->utc()->toIso8601ZuluString(),
                'is_acknowledged' => (bool) ($state?->is_acknowledged ?? false),
                'acknowledged_at' => $state?->acknowledged_at?->utc()->toIso8601ZuluString(),
                'is_completed' => (bool) ($state?->is_completed ?? false),
                'completed_at' => $state?->completed_at?->utc()->toIso8601ZuluString(),
            ],
        ];
    }
}
