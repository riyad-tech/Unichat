<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

final class MessageReactionUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    /**
     * @param  list<array{emoji: string, count: int, membership_ids: list<string>, users: list<array{membership_id: string, name: string|null}>}>  $reactionSummary
     */
    public function __construct(
        public readonly string $universityId,
        public readonly string $conversationId,
        public readonly string $messageId,
        public readonly string $actorMembershipId,
        public readonly string $action,
        public readonly string $emoji,
        public readonly array $reactionSummary,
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
        return 'message.reaction.updated';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'university_id' => $this->universityId,
            'conversation_id' => $this->conversationId,
            'message_id' => $this->messageId,
            'actor_membership_id' => $this->actorMembershipId,
            'action' => $this->action,
            'emoji' => $this->emoji,
            'reactions_summary' => $this->reactionSummary,
        ];
    }
}
