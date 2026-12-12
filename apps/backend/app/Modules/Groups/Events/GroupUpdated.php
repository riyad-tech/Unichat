<?php

declare(strict_types=1);

namespace App\Modules\Groups\Events;

use App\Modules\Groups\Models\Group;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

final class GroupUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public bool $afterCommit = true;

    /**
     * @param  list<string>  $changedFields
     */
    public function __construct(
        public readonly Group $group,
        public readonly string $changeType = 'updated',
        public readonly array $changedFields = [],
    ) {}

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        $channels = [
            new PrivateChannel("university.{$this->group->university_id}.group.{$this->group->id}"),
        ];

        $conversationId = $this->group->conversation?->id;
        if (is_string($conversationId) && $conversationId !== '') {
            $channels[] = new PrivateChannel("university.{$this->group->university_id}.conversation.{$conversationId}");
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'group.updated';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        return [
            'group_id' => $this->group->id,
            'university_id' => $this->group->university_id,
            'name' => $this->group->name,
            'description' => $this->group->description,
            'type' => $this->group->type,
            'join_policy' => $this->group->join_policy,
            'is_read_only' => $this->group->is_read_only,
            'is_archived' => $this->group->is_archived,
            'permissions' => $this->group->permissions_json,
            'member_count' => $this->group->member_count,
            'avatar_file_id' => $this->group->avatar_file_id,
            'change_type' => $this->changeType,
            'changed_fields' => $this->changedFields,
            'timestamp_utc' => now()->utc()->toIso8601ZuluString(),
        ];
    }
}
