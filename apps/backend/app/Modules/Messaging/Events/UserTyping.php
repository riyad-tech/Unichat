<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

final class UserTyping implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(
        public readonly string $universityId,
        public readonly string $conversationId,
        public readonly string $membershipId,
        public readonly string $userName,
        public readonly bool $isTyping,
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
        return 'user.typing';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'university_id' => $this->universityId,
            'conversation_id' => $this->conversationId,
            'membership_id' => $this->membershipId,
            'user_name' => $this->userName,
            'is_typing' => $this->isTyping,
            'timestamp_utc' => now()->utc()->toIso8601ZuluString(),
        ];
    }
}
