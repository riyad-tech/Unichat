<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Jobs;

use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\PersonalEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;

/**
 * Claims and dispatches due UTC reminders atomically with idempotency protection
 * across academic notices, academic calendar events, and personal events.
 */
final class DispatchDueRemindersJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct()
    {
        $this->onQueue('notifications');
    }

    public function handle(): void
    {
        $now = now()->utc();

        Reminder::query()
            ->where('status', 'pending')
            ->where('remind_at', '<=', $now)
            ->orderBy('remind_at')
            ->chunkById(100, function ($reminders) use ($now): void {
                foreach ($reminders as $reminder) {
                    DB::transaction(function () use ($reminder, $now): void {
                        // Atomic claim prevents duplicate delivery across concurrent workers
                        $claimed = Reminder::query()
                            ->where('id', $reminder->id)
                            ->where('status', 'pending')
                            ->update([
                                'status' => 'sent',
                                'sent_at' => $now,
                            ]);

                        if ($claimed !== 1) {
                            return;
                        }

                        $payload = $this->resolveNotificationContent($reminder);
                        if ($payload === null) {
                            return;
                        }

                        UserNotification::create([
                            'user_id' => $reminder->user_id,
                            'university_id' => $reminder->university_id,
                            'category' => 'reminder',
                            'title' => $payload['title'],
                            'body' => $payload['body'],
                            'data_json' => [
                                'reminder_id' => $reminder->id,
                                'remindable_type' => $reminder->remindable_type,
                                'remindable_id' => $reminder->remindable_id,
                                'offset_minutes' => $reminder->offset_minutes,
                                'channel' => $reminder->channel,
                            ],
                            'created_at' => $now,
                        ]);
                    });
                }
            });
    }

    /** @return array{title: string, body: string}|null */
    private function resolveNotificationContent(Reminder $reminder): ?array
    {
        $offsetLabel = match ($reminder->offset_minutes) {
            1440 => '24 hours left',
            180 => '3 hours left',
            30 => '30 minutes left',
            0 => 'Deadline reached',
            default => 'Reminder',
        };

        if ($reminder->remindable_type === 'academic_notice') {
            $notice = AcademicNotice::query()
                ->withoutGlobalScope('university')
                ->find($reminder->remindable_id);

            if ($notice === null || $notice->status !== 'published') {
                return null;
            }

            return [
                'title' => "{$offsetLabel}: {$notice->title}",
                'body' => sprintf(
                    'Deadline: %s (Asia/Dhaka)',
                    $notice->deadline_at?->copy()->setTimezone('Asia/Dhaka')->format('Y-m-d h:i A') ?? 'Now',
                ),
            ];
        }

        if ($reminder->remindable_type === 'academic_calendar_event') {
            $event = AcademicCalendarEvent::query()
                ->withoutGlobalScope('university')
                ->find($reminder->remindable_id);

            if ($event === null) {
                return null;
            }

            return [
                'title' => "{$offsetLabel}: {$event->title}",
                'body' => sprintf(
                    'Starts at %s (Asia/Dhaka)',
                    $event->starts_at->copy()->setTimezone('Asia/Dhaka')->format('Y-m-d h:i A'),
                ),
            ];
        }

        if ($reminder->remindable_type === 'personal_event') {
            $event = PersonalEvent::query()->find($reminder->remindable_id);
            if ($event === null || $event->is_completed) {
                return null;
            }

            return [
                'title' => "Personal Reminder: {$event->title}",
                'body' => sprintf(
                    'Scheduled for %s (Asia/Dhaka)',
                    $event->starts_at->copy()->setTimezone('Asia/Dhaka')->format('Y-m-d h:i A'),
                ),
            ];
        }

        return [
            'title' => 'Upcoming Academic Reminder',
            'body' => 'You have an upcoming academic deadline.',
        ];
    }
}
