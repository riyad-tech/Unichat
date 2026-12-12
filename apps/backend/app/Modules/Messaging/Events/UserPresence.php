<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

final class UserPresence implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(
        public readonly string $universityId,
        public readonly string $membershipId,
        public readonly string $userId,
        public readonly string $userName,
        public readonly string $status,
        public readonly string $lastSeenAtUtc,
    ) {}

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("university.{$this->universityId}.presence"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'user.presence';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'university_id' => $this->universityId,
            'membership_id' => $this->membershipId,
            'user_id' => $this->userId,
            'user_name' => $this->userName,
            'status' => $this->status,
            'last_seen_at' => $this->lastSeenAtUtc,
        ];
    }
}
