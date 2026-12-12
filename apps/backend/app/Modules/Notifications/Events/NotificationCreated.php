<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Events;

use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

final class NotificationCreated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public bool $afterCommit = true;

    public function __construct(
        public readonly UserNotification $notification,
        public readonly int $unreadCount,
    ) {}

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        if ($this->notification->university_id === null) {
            return [];
        }

        return [
            new PrivateChannel("university.{$this->notification->university_id}.user.{$this->notification->user_id}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'notification.created';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->notification->id,
            'university_id' => $this->notification->university_id,
            'category' => $this->notification->category,
            'notification_type' => $this->notification->notification_type,
            'title' => $this->notification->title,
            'body' => $this->notification->body,
            'action_url' => $this->notification->action_url,
            'unread_count' => $this->unreadCount,
            'created_at' => $this->notification->created_at?->utc()->toIso8601ZuluString(),
        ];
    }
}
