<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Jobs;

use App\Modules\Notifications\Contracts\FcmClient;
use App\Modules\Notifications\Models\NotificationDeliveryLog;
use App\Modules\Notifications\Models\PushDevice;
use App\Modules\Notifications\Services\PushPayloadSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

final class DeliverPushNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public readonly string $deliveryLogId,
    ) {
        $this->onQueue('notifications');
    }

    public function handle(FcmClient $fcm, PushPayloadSanitizer $sanitizer): void
    {
        $log = NotificationDeliveryLog::query()
            ->with(['notification', 'pushDevice'])
            ->find($this->deliveryLogId);

        if ($log === null || $log->status === 'sent' || $log->status === 'skipped') {
            return;
        }

        $device = $log->pushDevice;
        $notification = $log->notification;

        if ($device === null || ! $device->is_active || $notification === null) {
            $log->update([
                'status' => 'skipped',
                'error_message' => 'Target push device is inactive or missing.',
                'last_attempted_at' => now()->utc(),
            ]);

            return;
        }

        $sanitizedPayload = $sanitizer->sanitize($notification);
        $now = now()->utc();
        $attemptNumber = $log->attempts + 1;

        $result = $fcm->send($device->fcm_token, $device->platform, $sanitizedPayload);

        if ($result['success']) {
            $log->update([
                'status' => 'sent',
                'attempts' => $attemptNumber,
                'provider_message_id' => $result['message_id'],
                'error_message' => null,
                'payload_json' => $sanitizedPayload,
                'last_attempted_at' => $now,
                'delivered_at' => $now,
            ]);

            return;
        }

        // Automatically deactivate permanently invalid / unregistered FCM tokens
        if ($result['token_invalid']) {
            PushDevice::query()
                ->where('id', $device->id)
                ->update([
                    'is_active' => false,
                    'revoked_at' => $now,
                ]);

            $log->update([
                'status' => 'failed',
                'attempts' => $attemptNumber,
                'error_message' => $result['error'] ?? 'Invalid FCM registration token.',
                'payload_json' => $sanitizedPayload,
                'last_attempted_at' => $now,
            ]);

            return;
        }

        $isFinalAttempt = $attemptNumber >= $this->tries;
        $log->update([
            'status' => $isFinalAttempt ? 'failed' : 'retrying',
            'attempts' => $attemptNumber,
            'error_message' => $result['error'] ?? 'Push delivery failed.',
            'payload_json' => $sanitizedPayload,
            'last_attempted_at' => $now,
        ]);

        if (! $isFinalAttempt && $this->job !== null && $this->job->getConnectionName() !== 'sync') {
            $delay = $this->backoff[$attemptNumber - 1] ?? 60;
            $this->release($delay);
        }
    }
}
