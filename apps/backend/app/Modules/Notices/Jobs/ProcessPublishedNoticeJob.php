<?php

declare(strict_types=1);

namespace App\Modules\Notices\Jobs;

use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Services\NoticeReminderScheduler;
use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

final class ProcessPublishedNoticeJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(
        public readonly string $universityId,
        public readonly string $noticeId,
    ) {
        $this->onQueue('notifications');
    }

    public function handle(NoticeReminderScheduler $scheduler): void
    {
        $notice = AcademicNotice::query()
            ->withoutGlobalScope('university')
            ->with('course:id,code,title')
            ->where('university_id', $this->universityId)
            ->find($this->noticeId);

        if ($notice === null || $notice->status !== 'published') {
            return;
        }

        $members = $scheduler->eligibleMembers($notice, excludeAuthor: true);
        $now = now()->utc();

        foreach ($members as $member) {
            UserNotification::create([
                'user_id' => $member->user_id,
                'university_id' => $notice->university_id,
                'membership_id' => $member->membership_id,
                'category' => 'notice',
                'title' => sprintf('New %s: %s', str_replace('_', ' ', ucfirst($notice->notice_type)), $notice->title),
                'body' => $notice->course !== null
                    ? "{$notice->course->code} — {$notice->title}"
                    : $notice->title,
                'data_json' => [
                    'notice_id' => $notice->id,
                    'notice_type' => $notice->notice_type,
                    'deadline_at' => $notice->deadline_at?->utc()->toIso8601ZuluString(),
                ],
                'created_at' => $now,
            ]);
        }

        $scheduler->scheduleForNotice($notice);
    }
}
