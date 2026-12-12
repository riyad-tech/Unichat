<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Jobs;

use App\Modules\Notifications\Mail\NotificationAlertMail;
use App\Modules\Notifications\Models\NotificationDeliveryLog;
use App\Modules\Notifications\Services\PushPayloadSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Mail;
use Throwable;

final class DeliverEmailNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [30, 120, 300];

    public function __construct(
        public readonly string $deliveryLogId,
    ) {
        $this->onQueue('notifications');
    }

    public function handle(PushPayloadSanitizer $sanitizer): void
    {
        $log = NotificationDeliveryLog::query()
            ->with(['user', 'notification'])
            ->find($this->deliveryLogId);

        if ($log === null || $log->status === 'sent' || $log->status === 'skipped') {
            return;
        }

        if ($log->user === null || $log->notification === null) {
            $log->update([
                'status' => 'skipped',
                'error_message' => 'User or notification record missing.',
                'last_attempted_at' => now()->utc(),
            ]);

            return;
        }

        // Reuse sanitizer so private chat messages are never leaked verbatim in email alerts either
        $safe = $sanitizer->sanitize($log->notification);
        $attemptNumber = $log->attempts + 1;
        $now = now()->utc();

        try {
            Mail::to($log->user->email)->send(new NotificationAlertMail(
                recipientName: $log->user->name,
                notificationTitle: (string) $safe['title'],
                notificationBody: (string) $safe['body'],
                category: $log->notification->category,
            ));

            $log->update([
                'status' => 'sent',
                'attempts' => $attemptNumber,
                'error_message' => null,
                'payload_json' => ['title' => $safe['title'], 'category' => $log->notification->category],
                'last_attempted_at' => $now,
                'delivered_at' => $now,
            ]);
        } catch (Throwable $e) {
            $isFinalAttempt = $attemptNumber >= $this->tries;
            $log->update([
                'status' => $isFinalAttempt ? 'failed' : 'retrying',
                'attempts' => $attemptNumber,
                'error_message' => $e->getMessage(),
                'last_attempted_at' => $now,
            ]);

            if (! $isFinalAttempt && $this->job !== null && $this->job->getConnectionName() !== 'sync') {
                $delay = $this->backoff[$attemptNumber - 1] ?? 60;
                $this->release($delay);
            }
        }
    }
}
