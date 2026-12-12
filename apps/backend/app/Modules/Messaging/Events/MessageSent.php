<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Events;

use App\Modules\Messaging\Models\Message;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

final class MessageSent implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public bool $afterCommit = true;

    public function __construct(
        public readonly Message $message,
    ) {}

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("university.{$this->message->university_id}.conversation.{$this->message->conversation_id}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'message.sent';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        $this->message->loadMissing([
            'sender.user:id,name,avatar_file_id',
            'attachments.fileObject:id,original_name,mime_type,size_bytes',
        ]);

        return [
            'id' => $this->message->id,
            'university_id' => $this->message->university_id,
            'conversation_id' => $this->message->conversation_id,
            'sender_membership_id' => $this->message->sender_membership_id,
            'sender_name' => $this->message->sender?->user?->name,
            'reply_to_message_id' => $this->message->reply_to_message_id,
            'message_type' => $this->message->message_type,
            'body' => $this->message->body,
            'metadata' => $this->message->metadata_json,
            'is_pinned' => $this->message->is_pinned,
            'attachments' => $this->message->attachments->map(static fn ($a): array => [
                'id' => $a->id,
                'file_object_id' => $a->file_object_id,
                'original_name' => $a->fileObject?->original_name,
                'mime_type' => $a->fileObject?->mime_type,
                'size_bytes' => $a->fileObject?->size_bytes,
                'caption' => $a->caption,
            ])->values()->all(),
            'created_at' => $this->message->created_at?->utc()->toIso8601ZuluString(),
        ];
    }
}
