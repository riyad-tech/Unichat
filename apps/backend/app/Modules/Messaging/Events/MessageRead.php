<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

final class MessageRead implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(
        public readonly string $universityId,
        public readonly string $conversationId,
        public readonly string $messageId,
        public readonly string $readerMembershipId,
        public readonly string $readAtUtc,
    ) {}

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("university.{$this->universityId}.conversation.{$this->conversationId}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'message.read';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'university_id' => $this->universityId,
            'conversation_id' => $this->conversationId,
            'message_id' => $this->messageId,
            'reader_membership_id' => $this->readerMembershipId,
            'read_at' => $this->readAtUtc,
        ];
    }
}
