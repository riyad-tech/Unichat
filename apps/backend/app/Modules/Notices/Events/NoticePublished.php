<?php

declare(strict_types=1);

namespace App\Modules\Notices\Events;

use App\Modules\Notices\Models\AcademicNotice;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

final class NoticePublished implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public bool $afterCommit = true;

    public function __construct(
        public readonly AcademicNotice $notice,
    ) {}

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        $this->notice->loadMissing('targetGroups');

        $channels = [];
        foreach ($this->notice->targetGroups as $target) {
            $channels[] = new PrivateChannel("university.{$this->notice->university_id}.group.{$target->group_id}");
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'notice.published';
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        $this->notice->loadMissing(['author.user:id,name', 'course:id,code,title', 'targetGroups']);

        return [
            'id' => $this->notice->id,
            'university_id' => $this->notice->university_id,
            'title' => $this->notice->title,
            'notice_type' => $this->notice->notice_type,
            'priority' => $this->notice->priority,
            'course_name' => $this->notice->course?->title,
            'teacher_name' => $this->notice->author?->user?->name,
            'target_group_ids' => $this->notice->targetGroups->pluck('group_id')->values()->all(),
            'published_at' => $this->notice->published_at?->utc()->toIso8601ZuluString(),
            'deadline_at' => $this->notice->deadline_at?->utc()->toIso8601ZuluString(),
        ];
    }
}
