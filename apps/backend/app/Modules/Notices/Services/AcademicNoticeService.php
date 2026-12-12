<?php

declare(strict_types=1);

namespace App\Modules\Notices\Services;

use App\Modules\Administration\Models\AuditLog;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Files\Models\FileObject;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Events\NoticePublished;
use App\Modules\Notices\Jobs\NotifyNoticeUpdateJob;
use App\Modules\Notices\Jobs\ProcessPublishedNoticeJob;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeAttachment;
use App\Modules\Notices\Models\NoticeTargetGroup;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class AcademicNoticeService
{
    public function __construct(
        private readonly NoticeReminderScheduler $reminderScheduler,
    ) {}

    /**
     * Creates ONE canonical notice record targeted to 1..N groups, attaches private files,
     * syncs the academic calendar, and dispatches queued notification + reminder jobs.
     *
     * @param  array<string, mixed>  $data
     * @param  list<string>  $targetGroupIds
     * @param  list<UploadedFile>  $uploadedFiles
     */
    public function create(
        UniversityMembership $author,
        string $actorUserId,
        array $data,
        array $targetGroupIds,
        array $uploadedFiles = [],
        ?string $ip = null,
        ?string $userAgent = null,
    ): AcademicNotice {
        $notice = DB::transaction(function () use ($author, $actorUserId, $data, $targetGroupIds, $uploadedFiles, $ip, $userAgent): AcademicNotice {
            $nowUtc = now()->utc();
            $publishedAt = isset($data['published_at']) && $data['published_at'] !== null
                ? Carbon::parse((string) $data['published_at'])->utc()
                : $nowUtc;

            $deadlineAt = isset($data['deadline_at']) && $data['deadline_at'] !== null
                ? Carbon::parse((string) $data['deadline_at'])->utc()
                : null;

            $status = (string) ($data['status'] ?? ($publishedAt->isFuture() ? 'scheduled' : 'published'));
            $noticeType = (string) ($data['notice_type'] ?? 'general_notice');

            $notice = AcademicNotice::create([
                'university_id' => $author->university_id,
                'author_membership_id' => $author->id,
                'course_id' => $data['course_id'] ?? null,
                'course_offering_id' => $data['course_offering_id'] ?? null,
                'title' => trim((string) $data['title']),
                'body' => trim((string) $data['body']),
                'category' => (string) ($data['category'] ?? $this->mapNoticeTypeToCategory($noticeType)),
                'notice_type' => $noticeType,
                'priority' => (string) ($data['priority'] ?? 'normal'),
                'is_pinned' => (bool) ($data['is_pinned'] ?? false),
                'requires_acknowledgement' => (bool) ($data['requires_acknowledgement'] ?? false),
                'status' => $status,
                'published_at' => $publishedAt,
                'deadline_at' => $deadlineAt,
                'expires_at' => isset($data['expires_at']) && $data['expires_at'] !== null
                    ? Carbon::parse((string) $data['expires_at'])->utc()
                    : null,
            ]);

            $uniqueGroupIds = array_values(array_unique($targetGroupIds));
            foreach ($uniqueGroupIds as $groupId) {
                NoticeTargetGroup::create([
                    'university_id' => $author->university_id,
                    'notice_id' => $notice->id,
                    'group_id' => $groupId,
                    'added_by_membership_id' => $author->id,
                    'created_at' => $nowUtc,
                ]);
            }

            $disk = (string) config('unichat.auth.verification_disk', 'local');
            foreach ($uploadedFiles as $idx => $file) {
                $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
                $storageKey = "universities/{$author->university_id}/notices/{$notice->id}/".Str::ulid().".{$ext}";
                $contents = $file->get();
                Storage::disk($disk)->put($storageKey, $contents, ['visibility' => 'private']);

                $fileObject = FileObject::create([
                    'university_id' => $author->university_id,
                    'uploaded_by_user_id' => $actorUserId,
                    'disk' => $disk,
                    'storage_key' => $storageKey,
                    'original_name' => basename($file->getClientOriginalName()),
                    'mime_type' => (string) ($file->getMimeType() ?: 'application/octet-stream'),
                    'size_bytes' => (int) $file->getSize(),
                    'checksum_sha256' => hash('sha256', $contents),
                    'visibility' => 'private',
                    'scan_status' => 'clean',
                ]);

                NoticeAttachment::create([
                    'university_id' => $author->university_id,
                    'notice_id' => $notice->id,
                    'file_object_id' => $fileObject->id,
                    'sort_order' => $idx,
                ]);
            }

            $this->syncCalendarEvent($notice, $uniqueGroupIds[0] ?? null);

            AuditLog::create([
                'university_id' => $author->university_id,
                'actor_user_id' => $actorUserId,
                'actor_membership_id' => $author->id,
                'action' => 'notice.published',
                'auditable_type' => AcademicNotice::class,
                'auditable_id' => $notice->id,
                'after_json' => [
                    'title' => $notice->title,
                    'notice_type' => $notice->notice_type,
                    'target_group_ids' => $uniqueGroupIds,
                    'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
                ],
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => $nowUtc,
            ]);

            return $notice->load(['course:id,code,title', 'author.user:id,name', 'groups:id,name,type', 'attachments.fileObject:id,original_name,mime_type,size_bytes']);
        });

        if ($notice->status === 'published') {
            broadcast(new NoticePublished($notice))->toOthers();
            ProcessPublishedNoticeJob::dispatch($notice->university_id, $notice->id)->afterCommit();
        }

        return $notice;
    }

    /**
     * Edits canonical notice details; when deadline changes, updates affected calendar events
     * and dispatches queued job to reschedule reminders and notify eligible students.
     *
     * @param  array<string, mixed>  $data
     * @param  list<string>|null  $targetGroupIds
     */
    public function update(
        AcademicNotice $notice,
        ?string $actorUserId,
        ?string $actorMembershipId,
        array $data,
        ?array $targetGroupIds = null,
        ?string $ip = null,
        ?string $userAgent = null,
    ): AcademicNotice {
        $oldDeadline = $notice->deadline_at?->utc()->toIso8601ZuluString();
        $deadlineChanged = false;

        $updated = DB::transaction(function () use (
            $notice,
            $actorUserId,
            $actorMembershipId,
            $data,
            $targetGroupIds,
            $oldDeadline,
            &$deadlineChanged,
            $ip,
            $userAgent
        ): AcademicNotice {
            $before = $notice->only(['title', 'body', 'notice_type', 'priority', 'course_id', 'deadline_at', 'published_at']);

            $updates = [];
            foreach (['title', 'body', 'notice_type', 'priority', 'course_id', 'course_offering_id', 'is_pinned', 'requires_acknowledgement'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }

            if (array_key_exists('published_at', $data)) {
                $updates['published_at'] = $data['published_at'] !== null ? Carbon::parse((string) $data['published_at'])->utc() : null;
            }

            if (array_key_exists('deadline_at', $data)) {
                $newDeadline = $data['deadline_at'] !== null ? Carbon::parse((string) $data['deadline_at'])->utc() : null;
                $updates['deadline_at'] = $newDeadline;
                $deadlineChanged = $oldDeadline !== $newDeadline?->toIso8601ZuluString();
            }

            $notice->update($updates);
            $notice->refresh();

            $firstGroupId = null;
            if ($targetGroupIds !== null) {
                $uniqueIds = array_values(array_unique($targetGroupIds));
                NoticeTargetGroup::query()
                    ->where('university_id', $notice->university_id)
                    ->where('notice_id', $notice->id)
                    ->whereNotIn('group_id', $uniqueIds)
                    ->delete();

                foreach ($uniqueIds as $groupId) {
                    NoticeTargetGroup::query()->firstOrCreate(
                        [
                            'university_id' => $notice->university_id,
                            'notice_id' => $notice->id,
                            'group_id' => $groupId,
                        ],
                        [
                            'added_by_membership_id' => $actorMembershipId,
                            'created_at' => now()->utc(),
                        ],
                    );
                }
                $firstGroupId = $uniqueIds[0] ?? null;
            }

            $this->syncCalendarEvent($notice, $firstGroupId);

            AuditLog::create([
                'university_id' => $notice->university_id,
                'actor_user_id' => $actorUserId,
                'actor_membership_id' => $actorMembershipId,
                'action' => $deadlineChanged ? 'notice.deadline_updated' : 'notice.updated',
                'auditable_type' => AcademicNotice::class,
                'auditable_id' => $notice->id,
                'before_json' => $before,
                'after_json' => $notice->only(['title', 'body', 'notice_type', 'priority', 'course_id', 'deadline_at', 'published_at']),
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $notice->load(['course:id,code,title', 'author.user:id,name', 'groups:id,name,type', 'attachments.fileObject:id,original_name,mime_type,size_bytes']);
        });

        if ($deadlineChanged) {
            NotifyNoticeUpdateJob::dispatch($updated->university_id, $updated->id, 'deadline_updated')->afterCommit();
        }

        return $updated;
    }

    public function cancel(
        AcademicNotice $notice,
        ?string $actorUserId,
        ?string $actorMembershipId,
        string $reason,
        ?string $ip = null,
        ?string $userAgent = null,
    ): AcademicNotice {
        $cancelled = DB::transaction(function () use ($notice, $actorUserId, $actorMembershipId, $reason, $ip, $userAgent): AcademicNotice {
            $nowUtc = now()->utc();

            $notice->update([
                'status' => 'cancelled',
                'cancelled_at' => $nowUtc,
                'cancellation_reason' => $reason,
            ]);

            AcademicCalendarEvent::query()
                ->where('university_id', $notice->university_id)
                ->where('source_type', 'academic_notice')
                ->where('source_id', $notice->id)
                ->delete();

            $this->reminderScheduler->cancelPendingReminders($notice);

            AuditLog::create([
                'university_id' => $notice->university_id,
                'actor_user_id' => $actorUserId,
                'actor_membership_id' => $actorMembershipId,
                'action' => 'notice.cancelled',
                'auditable_type' => AcademicNotice::class,
                'auditable_id' => $notice->id,
                'metadata_json' => ['reason' => $reason],
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => $nowUtc,
            ]);

            return $notice->fresh(['course:id,code,title', 'author.user:id,name', 'groups:id,name,type']);
        });

        NotifyNoticeUpdateJob::dispatch($cancelled->university_id, $cancelled->id, 'cancelled')->afterCommit();

        return $cancelled;
    }

    private function syncCalendarEvent(AcademicNotice $notice, ?string $primaryGroupId): void
    {
        if ($notice->status === 'cancelled') {
            return;
        }

        $eventTime = $notice->deadline_at ?? $notice->published_at ?? now()->utc();

        $eventType = match ($notice->notice_type) {
            'quiz' => 'quiz',
            'class_test' => 'class_test',
            'assignment' => 'assignment',
            'lab_task' => 'lab_exam',
            'presentation' => 'presentation',
            'midterm_exam' => 'midterm',
            'final_exam' => 'final_exam',
            default => 'university_event',
        };

        AcademicCalendarEvent::query()->updateOrCreate(
            [
                'university_id' => $notice->university_id,
                'source_type' => 'academic_notice',
                'source_id' => $notice->id,
            ],
            [
                'event_type' => $eventType,
                'title' => $notice->title,
                'description' => Str::limit($notice->body, 500),
                'starts_at' => $eventTime,
                'ends_at' => $notice->deadline_at,
                'course_offering_id' => $notice->course_offering_id,
                'group_id' => $primaryGroupId,
                'created_by_membership_id' => $notice->author_membership_id,
            ],
        );
    }

    private function mapNoticeTypeToCategory(string $noticeType): string
    {
        return match ($noticeType) {
            'midterm_exam', 'final_exam', 'quiz', 'class_test' => 'exam',
            'assignment', 'lab_task', 'presentation' => 'assignment',
            default => 'general',
        };
    }
}
