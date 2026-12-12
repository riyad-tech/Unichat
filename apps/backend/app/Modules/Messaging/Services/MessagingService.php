<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Services;

use App\Modules\Administration\Models\AuditLog;
use App\Modules\Files\Models\FileObject;
use App\Modules\Groups\Models\Group;
use App\Modules\Messaging\Events\MessageRead;
use App\Modules\Messaging\Events\MessageSent;
use App\Modules\Messaging\Jobs\DispatchMessageNotificationsJob;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageAttachment;
use App\Modules\Messaging\Models\MessageEdit;
use App\Modules\Messaging\Models\MessageReadReceipt;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class MessagingService
{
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
                ->with(['sender.user:id,name,avatar_file_id', 'attachments.fileObject', 'replyTo'])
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

    public function editMessage(Message $message, string $editorMembershipId, string $newBody): Message
    {
        return DB::transaction(function () use ($message, $editorMembershipId, $newBody): Message {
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

            return $message->fresh(['edits', 'sender.user:id,name']);
        });
    }

    public function deleteMessage(
        Message $message,
        ?string $actorUserId,
        ?string $actorMembershipId,
        ?string $ip = null,
        ?string $userAgent = null,
    ): void {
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
