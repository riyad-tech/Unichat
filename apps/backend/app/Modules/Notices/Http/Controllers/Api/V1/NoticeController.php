<?php

declare(strict_types=1);

namespace App\Modules\Notices\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Files\Models\FileObject;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeAttachment;
use App\Modules\Notices\Services\AcademicNoticeService;
use App\Modules\Notices\Services\NoticeCountdownCalculator;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SafeFilename;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class NoticeController extends Controller
{
    public function __construct(
        private readonly AcademicNoticeService $service,
        private readonly NoticeCountdownCalculator $countdown,
    ) {}

    public function store(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('publish', AcademicNotice::class);

        $universityId = $context->requireUniversityId();
        $authorMembership = $context->membership();

        if ($authorMembership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required to publish notices.', 403);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'min:3', 'max:240'],
            'body' => ['required', 'string', 'min:3'],
            'notice_type' => ['required', 'string', Rule::in(AcademicNotice::NOTICE_TYPES)],
            'priority' => ['nullable', 'string', 'in:normal,important,urgent'],
            'course_id' => ['nullable', 'string', Rule::exists('courses', 'id')->where('university_id', $universityId)],
            'course_offering_id' => ['nullable', 'string', Rule::exists('course_offerings', 'id')->where('university_id', $universityId)],
            'target_group_ids' => ['required', 'array', 'min:1', 'max:50'],
            'target_group_ids.*' => ['required', 'string', Rule::exists('groups', 'id')->where('university_id', $universityId)],
            'published_at' => ['nullable', 'date'],
            'deadline_at' => ['nullable', 'date'],
            'expires_at' => ['nullable', 'date'],
            'is_pinned' => ['nullable', 'boolean'],
            'requires_acknowledgement' => ['nullable', 'boolean'],
            'attachments' => ['nullable', 'array', 'max:5'],
            'attachments.*' => [
                'file',
                'max:25600',
                'mimes:jpg,jpeg,png,webp,pdf,doc,docx,ppt,pptx,xls,xlsx,txt,csv,zip',
            ],
        ]);

        /** @var list<string> $targetGroupIds */
        $targetGroupIds = array_values(array_unique($validated['target_group_ids']));

        // Non-admin teachers/CRs can only target groups they belong to within this university
        $isUniversityAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('memberships.manage');
        if (! $isUniversityAdmin) {
            $joinedCount = GroupMembership::query()
                ->where('university_id', $universityId)
                ->where('membership_id', $authorMembership->id)
                ->where('status', 'active')
                ->whereIn('group_id', $targetGroupIds)
                ->count();

            if ($joinedCount !== count($targetGroupIds)) {
                return ApiResponse::error('FORBIDDEN', 'You may only publish notices to groups you are an active member of.', 403);
            }
        }

        /** @var list<UploadedFile> $uploadedFiles */
        $uploadedFiles = $request->file('attachments', []);
        if (! is_array($uploadedFiles)) {
            $uploadedFiles = [$uploadedFiles];
        }

        $notice = $this->service->create(
            author: $authorMembership,
            actorUserId: (string) $request->user()?->id,
            data: $validated,
            targetGroupIds: $targetGroupIds,
            uploadedFiles: $uploadedFiles,
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created([
            'id' => $notice->id,
            'title' => $notice->title,
            'body' => $notice->body,
            'notice_type' => $notice->notice_type,
            'priority' => $notice->priority,
            'status' => $notice->status,
            'course' => $notice->course?->only(['id', 'code', 'title']),
            'teacher' => [
                'membership_id' => $notice->author_membership_id,
                'name' => $notice->author?->user?->name,
            ],
            'target_groups' => $notice->groups->map(static fn ($g): array => $g->only(['id', 'name', 'type']))->values()->all(),
            'attachments' => $notice->attachments->map(static fn ($a): array => [
                'id' => $a->id,
                'file_object_id' => $a->file_object_id,
                'original_name' => $a->fileObject?->original_name,
                'mime_type' => $a->fileObject?->mime_type,
                'size_bytes' => $a->fileObject?->size_bytes,
            ])->values()->all(),
            'published_at' => $notice->published_at?->utc()->toIso8601ZuluString(),
            'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
            'countdown' => $this->countdown->calculate($notice, null, $request->user()?->preferred_timezone),
        ], 'Academic notice published successfully.');
    }

    public function update(Request $request, string $noticeId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $notice = AcademicNotice::query()->where('university_id', $universityId)->find($noticeId);

        if ($notice === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic notice not found.', 404);
        }

        Gate::authorize('manage', $notice);

        if ($notice->status === 'cancelled') {
            return ApiResponse::error('CONFLICT', 'Cancelled notices cannot be edited.', 409);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'min:3', 'max:240'],
            'body' => ['sometimes', 'string', 'min:3'],
            'notice_type' => ['sometimes', 'string', Rule::in(AcademicNotice::NOTICE_TYPES)],
            'priority' => ['sometimes', 'string', 'in:normal,important,urgent'],
            'course_id' => ['nullable', 'string', Rule::exists('courses', 'id')->where('university_id', $universityId)],
            'course_offering_id' => ['nullable', 'string', Rule::exists('course_offerings', 'id')->where('university_id', $universityId)],
            'published_at' => ['nullable', 'date'],
            'deadline_at' => ['nullable', 'date'],
            'is_pinned' => ['sometimes', 'boolean'],
            'requires_acknowledgement' => ['sometimes', 'boolean'],
            'target_group_ids' => ['sometimes', 'array', 'min:1', 'max:50'],
            'target_group_ids.*' => ['required', 'string', Rule::exists('groups', 'id')->where('university_id', $universityId)],
        ]);

        $targetGroupIds = isset($validated['target_group_ids'])
            ? array_values(array_unique($validated['target_group_ids']))
            : null;

        $updated = $this->service->update(
            notice: $notice,
            actorUserId: $request->user()?->id,
            actorMembershipId: $context->membershipId(),
            data: $validated,
            targetGroupIds: $targetGroupIds,
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::success([
            'id' => $updated->id,
            'title' => $updated->title,
            'body' => $updated->body,
            'notice_type' => $updated->notice_type,
            'priority' => $updated->priority,
            'status' => $updated->status,
            'deadline_at' => $updated->deadline_at?->utc()->toIso8601ZuluString(),
            'target_groups' => $updated->groups->map(static fn ($g): array => $g->only(['id', 'name', 'type']))->values()->all(),
            'countdown' => $this->countdown->calculate($updated, null, $request->user()?->preferred_timezone),
        ], 'Academic notice updated successfully.');
    }

    public function cancel(Request $request, string $noticeId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $notice = AcademicNotice::query()->where('university_id', $universityId)->find($noticeId);

        if ($notice === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic notice not found.', 404);
        }

        Gate::authorize('manage', $notice);

        if ($notice->status === 'cancelled') {
            return ApiResponse::error('CONFLICT', 'Notice is already cancelled.', 409);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $cancelled = $this->service->cancel(
            notice: $notice,
            actorUserId: $request->user()?->id,
            actorMembershipId: $context->membershipId(),
            reason: (string) $validated['reason'],
            ip: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::success([
            'id' => $cancelled->id,
            'status' => $cancelled->status,
            'cancelled_at' => $cancelled->cancelled_at?->utc()->toIso8601ZuluString(),
            'cancellation_reason' => $cancelled->cancellation_reason,
            'countdown' => $this->countdown->calculate($cancelled, null, $request->user()?->preferred_timezone),
        ], 'Academic notice cancelled successfully.');
    }

    public function downloadAttachment(string $noticeId, string $fileObjectId, UniversityContext $context): StreamedResponse|JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $notice = AcademicNotice::query()->where('university_id', $universityId)->find($noticeId);

        if ($notice === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic notice not found.', 404);
        }

        Gate::authorize('view', $notice);

        $linked = NoticeAttachment::query()
            ->where('university_id', $universityId)
            ->where('notice_id', $notice->id)
            ->where('file_object_id', $fileObjectId)
            ->exists();

        if (! $linked) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Notice attachment not found.', 404);
        }

        $file = FileObject::query()->where('university_id', $universityId)->find($fileObjectId);
        if ($file === null || ! Storage::disk($file->disk)->exists($file->storage_key)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Attachment file not found.', 404);
        }

        return Storage::disk($file->disk)->download($file->storage_key, SafeFilename::sanitize($file->original_name, 'notice-attachment'), [
            'Content-Type' => $file->mime_type,
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
