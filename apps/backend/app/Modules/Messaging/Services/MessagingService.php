<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Services;

use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Files\Models\FileObject;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Events\MessageDeleted;
use App\Modules\Messaging\Events\MessageRead;
use App\Modules\Messaging\Events\MessageSent;
use App\Modules\Messaging\Events\MessageUpdated;
use App\Modules\Messaging\Jobs\DispatchMessageNotificationsJob;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageAttachment;
use App\Modules\Messaging\Models\MessageEdit;
use App\Modules\Messaging\Models\MessageReaction;
use App\Modules\Messaging\Models\MessageReadReceipt;
use App\Modules\Messaging\Models\UserBlock;
use App\Modules\Universities\Models\University;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class MessagingService
{
    public function isBlockedBetween(string $universityId, string $membershipA, string $membershipB): bool
    {
        return UserBlock::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $universityId)
            ->where(static function ($q) use ($membershipA, $membershipB): void {
                $q->where(static function ($inner) use ($membershipA, $membershipB): void {
                    $inner->where('blocker_membership_id', $membershipA)
                        ->where('blocked_membership_id', $membershipB);
                })->orWhere(static function ($inner) use ($membershipA, $membershipB): void {
                    $inner->where('blocker_membership_id', $membershipB)
                        ->where('blocked_membership_id', $membershipA);
                });
            })
            ->exists();
    }

    /**
     * Enforce student-to-teacher and peer communication boundaries within a university.
     */
    public function canInitiateDirectChat(
        string $universityId,
        UniversityMembership $initiator,
        UniversityMembership $target,
    ): bool {
        if ($initiator->university_id !== $universityId || $target->university_id !== $universityId) {
            return false;
        }

        if ($this->isBlockedBetween($universityId, $initiator->id, $target->id)) {
            return false;
        }

        $initiator->loadMissing('primaryRole:id,slug');
        $target->loadMissing('primaryRole:id,slug');

        $initiatorRole = $initiator->primaryRole?->slug ?? 'student';
        $targetRole = $target->primaryRole?->slug ?? 'student';

        // University/Department admins can message any approved member of their university
        if (in_array($initiatorRole, ['university_admin', 'department_admin'], true)
            || in_array($targetRole, ['university_admin', 'department_admin'], true)) {
            return true;
        }

        // Already existing direct conversation remains accessible (unless blocked, checked above)
        $pairHash = Conversation::directPairHash($initiator->id, $target->id);
        $alreadyExists = Conversation::query()
            ->where('university_id', $universityId)
            ->where('direct_pair_hash', $pairHash)
            ->exists();
        if ($alreadyExists) {
            return true;
        }

        $studentRoles = ['student', 'cr_moderator'];
        $isStudentToTeacher = in_array($initiatorRole, $studentRoles, true) && $targetRole === 'teacher';
        $isTeacherToStudent = $initiatorRole === 'teacher' && in_array($targetRole, $studentRoles, true);

        if ($isStudentToTeacher || $isTeacherToStudent) {
            $studentMemberId = $isStudentToTeacher ? $initiator->id : $target->id;
            $teacherMemberId = $isStudentToTeacher ? $target->id : $initiator->id;

            // 1. Check enrolled course offering taught by this teacher
            $offeringIds = CourseOffering::query()
                ->where('university_id', $universityId)
                ->where('lead_teacher_membership_id', $teacherMemberId)
                ->pluck('id')
                ->all();

            if ($offeringIds !== []) {
                $enrolled = CourseEnrollment::query()
                    ->where('university_id', $universityId)
                    ->where('membership_id', $studentMemberId)
                    ->whereIn('course_offering_id', $offeringIds)
                    ->where('status', 'enrolled')
                    ->exists();
                if ($enrolled) {
                    return true;
                }
            }

            // 2. Check teacher enrolled with teacher/ta role in same offering as student
            $teacherOfferingIds = CourseEnrollment::query()
                ->where('university_id', $universityId)
                ->where('membership_id', $teacherMemberId)
                ->whereIn('enrollment_role', ['teacher', 'ta'])
                ->where('status', 'enrolled')
                ->pluck('course_offering_id')
                ->all();

            if ($teacherOfferingIds !== []) {
                $coEnrolled = CourseEnrollment::query()
                    ->where('university_id', $universityId)
                    ->where('membership_id', $studentMemberId)
                    ->whereIn('course_offering_id', $teacherOfferingIds)
                    ->where('status', 'enrolled')
                    ->exists();
                if ($coEnrolled) {
                    return true;
                }
            }

            // 3. Check shared active academic group
            $teacherGroupIds = GroupMembership::query()
                ->where('university_id', $universityId)
                ->where('membership_id', $teacherMemberId)
                ->where('status', 'active')
                ->pluck('group_id')
                ->all();

            if ($teacherGroupIds !== []) {
                $sharesGroup = GroupMembership::query()
                    ->where('university_id', $universityId)
                    ->where('membership_id', $studentMemberId)
                    ->whereIn('group_id', $teacherGroupIds)
                    ->where('status', 'active')
                    ->exists();
                if ($sharesGroup) {
                    return true;
                }
            }

            // 4. Optional university-wide setting explicitly allowing open teacher direct messages
            $university = University::query()->find($universityId);
            if (($university?->settings_json['allow_open_teacher_messaging'] ?? false) === true) {
                return true;
            }

            return false;
        }

        // Same-university peer chats (student-student or teacher-teacher)
        return true;
    }

    public function findOrCreateDirectConversation(
        string $universityId,
        string $senderMembershipId,
        string $targetMembershipId,
    ): Conversation {
        $pairHash = Conversation::directPairHash($senderMembershipId, $targetMembershipId);

        return DB::transaction(function () use ($universityId, $senderMembershipId, $targetMembershipId, $pairHash): Conversation {
            $conversation = Conversation::query()->firstOrCreate(
                [
                    'university_id' => $universityId,
                    'direct_pair_hash' => $pairHash,
                ],
                [
                    'type' => 'direct',
                    'created_by_membership_id' => $senderMembershipId,
                ],
            );

            foreach ([$senderMembershipId, $targetMembershipId] as $memberId) {
                ConversationParticipant::query()->firstOrCreate(
                    [
                        'university_id' => $universityId,
                        'conversation_id' => $conversation->id,
                        'membership_id' => $memberId,
                    ],
                    ['joined_at' => now()->utc()],
                );
            }

            return $conversation->load(['participants.membership.user:id,name,avatar_file_id']);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<UploadedFile>  $uploadedFiles
     * @return array{message: Message, duplicate: bool}
     */
    public function sendMessage(
        Conversation $conversation,
        string $senderUserId,
        string $senderMembershipId,
        array $data,
        array $uploadedFiles = [],
        ?string $idempotencyKey = null,
    ): array {
        $normalizedKey = is_string($idempotencyKey) && trim($idempotencyKey) !== ''
            ? trim($idempotencyKey)
            : (isset($data['idempotency_key']) && is_string($data['idempotency_key']) && trim($data['idempotency_key']) !== ''
                ? trim($data['idempotency_key'])
                : null);

        if ($normalizedKey !== null) {
            $existing = Message::query()
                ->with([
                    'sender.user:id,name,avatar_file_id',
                    'attachments.fileObject:id,original_name,mime_type,size_bytes',
                    'replyTo.sender.user:id,name',
                    'reactions.membership.user:id,name',
                ])
                ->where('university_id', $conversation->university_id)
                ->where('conversation_id', $conversation->id)
                ->where('sender_membership_id', $senderMembershipId)
                ->where('idempotency_key', $normalizedKey)
                ->first();

            if ($existing !== null) {
                return ['message' => $existing, 'duplicate' => true];
            }
        }

        $message = DB::transaction(function () use (
            $conversation,
            $senderUserId,
            $senderMembershipId,
            $data,
            $uploadedFiles,
            $normalizedKey
        ): Message {
            $now = now()->utc();
            $messageType = $this->resolveMessageType($data['message_type'] ?? null, $uploadedFiles);

            $message = Message::create([
                'university_id' => $conversation->university_id,
                'conversation_id' => $conversation->id,
                'sender_membership_id' => $senderMembershipId,
                'reply_to_message_id' => $data['reply_to_message_id'] ?? null,
                'message_type' => $messageType,
                'body' => isset($data['body']) ? (string) $data['body'] : null,
                'metadata_json' => $data['metadata_json'] ?? null,
                'idempotency_key' => $normalizedKey,
                'is_pinned' => false,
            ]);

            $disk = (string) config('unichat.auth.verification_disk', 'local');
            foreach ($uploadedFiles as $idx => $file) {
                $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
                $storageKey = sprintf(
                    'universities/%s/messaging/%s/%s.%s',
                    $conversation->university_id,
                    $conversation->id,
                    Str::ulid(),
                    $ext,
                );
                $contents = $file->get();
                Storage::disk($disk)->put($storageKey, $contents, ['visibility' => 'private']);

                $fileObject = FileObject::create([
                    'university_id' => $conversation->university_id,
                    'uploaded_by_user_id' => $senderUserId,
                    'disk' => $disk,
                    'storage_key' => $storageKey,
                    'original_name' => basename($file->getClientOriginalName()),
                    'mime_type' => (string) ($file->getMimeType() ?: 'application/octet-stream'),
                    'size_bytes' => (int) $file->getSize(),
                    'checksum_sha256' => hash('sha256', $contents),
                    'visibility' => 'private',
                    'scan_status' => 'clean',
                ]);

                MessageAttachment::create([
                    'university_id' => $conversation->university_id,
                    'message_id' => $message->id,
                    'file_object_id' => $fileObject->id,
                    'sort_order' => $idx,
                    'caption' => $data['caption'] ?? null,
                ]);
            }

            $conversation->update([
                'last_message_id' => $message->id,
                'last_message_at' => $now,
            ]);

            if ($conversation->group_id !== null) {
                Group::query()
                    ->where('university_id', $conversation->university_id)
                    ->where('id', $conversation->group_id)
                    ->update(['last_message_at' => $now]);
            }

            // Increment unread_count for all OTHER participants
            ConversationParticipant::query()
                ->where('university_id', $conversation->university_id)
                ->where('conversation_id', $conversation->id)
                ->where('membership_id', '!=', $senderMembershipId)
                ->increment('unread_count');

            // Sender has implicitly read their own message
            ConversationParticipant::query()
                ->where('university_id', $conversation->university_id)
                ->where('conversation_id', $conversation->id)
                ->where('membership_id', $senderMembershipId)
                ->update([
                    'last_read_message_id' => $message->id,
                    'last_read_at' => $now,
                    'unread_count' => 0,
                ]);

            return $message->load([
                'sender.user:id,name,avatar_file_id',
                'attachments.fileObject:id,original_name,mime_type,size_bytes',
                'replyTo:id,sender_membership_id,body,message_type',
                'replyTo.sender.user:id,name',
                'reactions.membership.user:id,name',
            ]);
        });

        broadcast(new MessageSent($message))->toOthers();

        DispatchMessageNotificationsJob::dispatch(
            universityId: $conversation->university_id,
            conversationId: $conversation->id,
            messageId: $message->id,
            senderMembershipId: $senderMembershipId,
        )->afterCommit();

        return ['message' => $message, 'duplicate' => false];
    }

    public function forwardMessage(
        Message $sourceMessage,
        Conversation $targetConversation,
        string $senderMembershipId,
    ): Message {
        $sourceMessage->loadMissing(['attachments', 'sender.user:id,name']);

        $forwarded = DB::transaction(function () use ($sourceMessage, $targetConversation, $senderMembershipId): Message {
            $now = now()->utc();
            $metadata = [
                'forwarded' => true,
                'forwarded_from_message_id' => $sourceMessage->id,
                'forwarded_from_sender_name' => $sourceMessage->sender?->user?->name,
            ];

            $message = Message::create([
                'university_id' => $targetConversation->university_id,
                'conversation_id' => $targetConversation->id,
                'sender_membership_id' => $senderMembershipId,
                'message_type' => $sourceMessage->message_type,
                'body' => $sourceMessage->body,
                'metadata_json' => $metadata,
                'is_pinned' => false,
            ]);

            foreach ($sourceMessage->attachments as $att) {
                MessageAttachment::create([
                    'university_id' => $targetConversation->university_id,
                    'message_id' => $message->id,
                    'file_object_id' => $att->file_object_id,
                    'sort_order' => $att->sort_order,
                    'caption' => $att->caption,
                ]);
            }

            $targetConversation->update([
                'last_message_id' => $message->id,
                'last_message_at' => $now,
            ]);

            ConversationParticipant::query()
                ->where('university_id', $targetConversation->university_id)
                ->where('conversation_id', $targetConversation->id)
                ->where('membership_id', '!=', $senderMembershipId)
                ->increment('unread_count');

            ConversationParticipant::query()
                ->where('university_id', $targetConversation->university_id)
                ->where('conversation_id', $targetConversation->id)
                ->where('membership_id', $senderMembershipId)
                ->update([
                    'last_read_message_id' => $message->id,
                    'last_read_at' => $now,
                    'unread_count' => 0,
                ]);

            return $message->load([
                'sender.user:id,name,avatar_file_id',
                'attachments.fileObject:id,original_name,mime_type,size_bytes',
                'reactions.membership.user:id,name',
            ]);
        });

        broadcast(new MessageSent($forwarded))->toOthers();

        DispatchMessageNotificationsJob::dispatch(
            universityId: $targetConversation->university_id,
            conversationId: $targetConversation->id,
            messageId: $forwarded->id,
            senderMembershipId: $senderMembershipId,
        )->afterCommit();

        return $forwarded;
    }

    public function editMessage(Message $message, string $editorMembershipId, string $newBody): Message
    {
        $updated = DB::transaction(function () use ($message, $editorMembershipId, $newBody): Message {
            $now = now()->utc();
            $previousBody = $message->body;

            MessageEdit::create([
                'university_id' => $message->university_id,
                'message_id' => $message->id,
                'edited_by_membership_id' => $editorMembershipId,
                'previous_body' => $previousBody,
                'new_body' => $newBody,
                'edited_at' => $now,
            ]);

            $message->update([
                'body' => $newBody,
                'edited_at' => $now,
            ]);

            return $message->fresh(['edits', 'sender.user:id,name', 'reactions.membership.user:id,name']);
        });

        broadcast(new MessageUpdated(
            universityId: $updated->university_id,
            conversationId: $updated->conversation_id,
            messageId: $updated->id,
            body: (string) $updated->body,
            editedAtUtc: $updated->edited_at?->utc()->toIso8601ZuluString() ?? now()->utc()->toIso8601ZuluString(),
        ))->toOthers();

        return $updated;
    }

    public function deleteMessage(
        Message $message,
        ?string $actorUserId,
        ?string $actorMembershipId,
        ?string $ip = null,
        ?string $userAgent = null,
    ): void {
        $universityId = $message->university_id;
        $conversationId = $message->conversation_id;
        $messageId = $message->id;

        DB::transaction(function () use ($message, $actorUserId, $actorMembershipId, $ip, $userAgent): void {
            $isModeratorAction = $actorMembershipId !== null && $message->sender_membership_id !== $actorMembershipId;
            $message->delete();

            if ($isModeratorAction) {
                AuditLog::create([
                    'university_id' => $message->university_id,
                    'actor_user_id' => $actorUserId,
                    'actor_membership_id' => $actorMembershipId,
                    'action' => 'message.deleted_by_moderator',
                    'auditable_type' => Message::class,
                    'auditable_id' => $message->id,
                    'metadata_json' => [
                        'conversation_id' => $message->conversation_id,
                        'original_sender_membership_id' => $message->sender_membership_id,
                    ],
                    'ip_address' => $ip,
                    'user_agent' => $userAgent,
                    'created_at' => now()->utc(),
                ]);
            }
        });

        broadcast(new MessageDeleted(
            universityId: $universityId,
            conversationId: $conversationId,
            messageId: $messageId,
        ))->toOthers();
    }

    /**
     * Build grouped emoji reactions summary with reactor names.
     *
     * @return list<array{
     *   emoji: string,
     *   count: int,
     *   membership_ids: list<string>,
     *   users: list<array{membership_id: string, name: string|null}>
     * }>
     */
    public function buildReactionSummary(string $universityId, string $messageId): array
    {
        $rows = MessageReaction::query()
            ->with('membership.user:id,name')
            ->where('university_id', $universityId)
            ->where('message_id', $messageId)
            ->orderBy('created_at')
            ->get();

        $grouped = [];
        foreach ($rows as $row) {
            if (! isset($grouped[$row->emoji])) {
                $grouped[$row->emoji] = [
                    'emoji' => $row->emoji,
                    'count' => 0,
                    'membership_ids' => [],
                    'users' => [],
                ];
            }
            $grouped[$row->emoji]['count']++;
            $grouped[$row->emoji]['membership_ids'][] = $row->membership_id;
            $grouped[$row->emoji]['users'][] = [
                'membership_id' => $row->membership_id,
                'name' => $row->membership?->user?->name,
            ];
        }

        return array_values($grouped);
    }

    public function markAsRead(Conversation $conversation, Message $message, string $readerMembershipId): void
    {
        $now = now()->utc();

        DB::transaction(function () use ($conversation, $message, $readerMembershipId, $now): void {
            MessageReadReceipt::query()->firstOrCreate(
                [
                    'university_id' => $conversation->university_id,
                    'message_id' => $message->id,
                    'membership_id' => $readerMembershipId,
                ],
                ['read_at' => $now],
            );

            ConversationParticipant::query()
                ->where('university_id', $conversation->university_id)
                ->where('conversation_id', $conversation->id)
                ->where('membership_id', $readerMembershipId)
                ->update([
                    'last_read_message_id' => $message->id,
                    'last_read_at' => $now,
                    'unread_count' => 0,
                ]);
        });

        broadcast(new MessageRead(
            universityId: $conversation->university_id,
            conversationId: $conversation->id,
            messageId: $message->id,
            readerMembershipId: $readerMembershipId,
            readAtUtc: $now->toIso8601ZuluString(),
        ))->toOthers();
    }

    /**
     * Caches conversation membership for 60s so rapid typing indicator bursts avoid repeated DB queries.
     */
    public function isCachedParticipant(string $universityId, string $conversationId, string $membershipId): bool
    {
        $cacheKey = "conv_member:{$universityId}:{$conversationId}:{$membershipId}";

        return (bool) Cache::remember($cacheKey, 60, static fn (): bool => ConversationParticipant::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversationId)
            ->where('membership_id', $membershipId)
            ->exists());
    }

    /**
     * @param  list<UploadedFile>  $uploadedFiles
     */
    private function resolveMessageType(mixed $requestedType, array $uploadedFiles): string
    {
        if (is_string($requestedType) && $requestedType !== '') {
            return $requestedType;
        }

        if ($uploadedFiles === []) {
            return 'text';
        }

        $mime = strtolower((string) $uploadedFiles[0]->getMimeType());
        if (str_starts_with($mime, 'image/')) {
            return 'image';
        }
        if ($mime === 'application/pdf') {
            return 'pdf';
        }
        if (str_starts_with($mime, 'audio/')) {
            return 'voice';
        }

        return 'document';
    }
}
