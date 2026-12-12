<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Jobs;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Services\NotificationDispatcherService;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

final class DispatchUniversityAnnouncementJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(
        public readonly string $universityId,
        public readonly string $announcementId,
        public readonly string $title,
        public readonly string $body,
    ) {
        $this->onQueue('notifications');
    }

    public function handle(NotificationDispatcherService $dispatcher): void
    {
        UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->universityId)
            ->where('status', MembershipStatus::Approved->value)
            ->chunkById(200, function ($memberships) use ($dispatcher): void {
                foreach ($memberships as $membership) {
                    $dispatcher->dispatch(
                        userId: $membership->user_id,
                        type: NotificationType::UniversityAnnouncement,
                        title: $this->title,
                        body: $this->body,
                        universityId: $this->universityId,
                        membershipId: $membership->id,
                        data: ['announcement_id' => $this->announcementId],
                        actionUrl: '/notifications',
                        idempotencyKey: "univ_announcement:{$this->announcementId}:user:{$membership->user_id}",
                    );
                }
            });
    }
}
