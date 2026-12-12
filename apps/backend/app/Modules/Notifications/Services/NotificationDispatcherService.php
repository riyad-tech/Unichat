<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Services;

use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Notifications\Jobs\DeliverEmailNotificationJob;
use App\Modules\Notifications\Jobs\DeliverPushNotificationJob;
use App\Modules\Notifications\Models\NotificationDeliveryLog;
use App\Modules\Notifications\Models\NotificationPreference;
use App\Modules\Notifications\Models\PushDevice;
use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Unified, idempotent, preference-aware multi-channel notification dispatcher
 * across In-App (Reverb), Android Push (FCM), iOS Push (FCM/APNs), Web Push (FCM), and Email.
 */
final class NotificationDispatcherService
{
    public function __construct(
        private readonly PushPayloadSanitizer $sanitizer,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{notification: UserNotification, duplicate: bool, queued_deliveries: int}
     */
    public function dispatch(
        string $userId,
        NotificationType $type,
        string $title,
        string $body,
        ?string $universityId = null,
        ?string $membershipId = null,
        array $data = [],
        ?string $actionUrl = null,
        ?string $idempotencyKey = null,
    ): array {
        $category = $type->category();
        $resolvedKey = is_string($idempotencyKey) && trim($idempotencyKey) !== ''
            ? trim($idempotencyKey)
            : sprintf('notif:%s:%s:%s', $type->value, $userId, Str::ulid());

        $existing = UserNotification::query()->where('idempotency_key', $resolvedKey)->first();
        if ($existing !== null) {
            return [
                'notification' => $existing,
                'duplicate' => true,
                'queued_deliveries' => 0,
            ];
        }

        $pref = $this->resolvePreference($userId, $universityId, $category);
        $inAppEnabled = $pref['in_app_enabled'];
        $pushEnabled = $pref['push_enabled'];
        $emailEnabled = $pref['email_enabled'];

        $queuedPushLogIds = [];
        $queuedEmailLogId = null;

        $notification = DB::transaction(function () use (
            $userId,
            $universityId,
            $membershipId,
            $category,
            $type,
            $title,
            $body,
            $data,
            $actionUrl,
            $resolvedKey,
            $inAppEnabled,
            $pushEnabled,
            $emailEnabled,
            &$queuedPushLogIds,
            &$queuedEmailLogId
        ): UserNotification {
            $now = now()->utc();

            $notification = UserNotification::create([
                'user_id' => $userId,
                'university_id' => $universityId,
                'membership_id' => $membershipId,
                'category' => $category,
                'notification_type' => $type->value,
                'title' => $title,
                'body' => $body,
                'data_json' => $data,
                'action_url' => $actionUrl,
                'idempotency_key' => $resolvedKey,
                'read_at' => $inAppEnabled ? null : $now,
                'created_at' => $now,
            ]);

            NotificationDeliveryLog::create([
                'user_notification_id' => $notification->id,
                'user_id' => $userId,
                'university_id' => $universityId,
                'channel' => 'in_app',
                'idempotency_key' => "{$resolvedKey}:in_app",
                'status' => $inAppEnabled ? 'sent' : 'skipped',
                'attempts' => $inAppEnabled ? 1 : 0,
                'last_attempted_at' => $now,
                'delivered_at' => $inAppEnabled ? $now : null,
            ]);

            $sanitizedPayload = $this->sanitizer->sanitize($notification);

            if ($pushEnabled) {
                $devices = PushDevice::query()
                    ->where('user_id', $userId)
                    ->where('is_active', true)
                    ->get();

                foreach ($devices as $device) {
                    $channel = match ($device->platform) {
                        'android' => 'android_push',
                        'ios' => 'ios_push',
                        default => 'web_push',
                    };

                    $pushLog = NotificationDeliveryLog::create([
                        'user_notification_id' => $notification->id,
                        'user_id' => $userId,
                        'university_id' => $universityId,
                        'channel' => $channel,
                        'push_device_id' => $device->id,
                        'idempotency_key' => "{$resolvedKey}:{$channel}:{$device->id}",
                        'status' => 'queued',
                        'attempts' => 0,
                        'payload_json' => $sanitizedPayload,
                    ]);

                    $queuedPushLogIds[] = $pushLog->id;
                }
            }

            if ($emailEnabled) {
                $emailLog = NotificationDeliveryLog::create([
                    'user_notification_id' => $notification->id,
                    'user_id' => $userId,
                    'university_id' => $universityId,
                    'channel' => 'email',
                    'idempotency_key' => "{$resolvedKey}:email",
                    'status' => 'queued',
                    'attempts' => 0,
                    'payload_json' => ['title' => $sanitizedPayload['title'], 'category' => $category],
                ]);

                $queuedEmailLogId = $emailLog->id;
            }

            return $notification;
        });

        if ($inAppEnabled && $universityId !== null) {
            $unreadCount = UserNotification::query()
                ->where('user_id', $userId)
                ->whereNull('read_at')
                ->count();

            broadcast(new NotificationCreated($notification, $unreadCount));
        }

        foreach ($queuedPushLogIds as $logId) {
            DeliverPushNotificationJob::dispatch($logId)->afterCommit();
        }

        if ($queuedEmailLogId !== null) {
            DeliverEmailNotificationJob::dispatch($queuedEmailLogId)->afterCommit();
        }

        return [
            'notification' => $notification,
            'duplicate' => false,
            'queued_deliveries' => count($queuedPushLogIds) + ($queuedEmailLogId !== null ? 1 : 0),
        ];
    }

    /**
     * Re-queues eligible failed push and email deliveries.
     */
    public function retryFailedDeliveries(?string $universityId = null, int $limit = 100): int
    {
        $query = NotificationDeliveryLog::query()
            ->whereIn('status', ['failed', 'retrying'])
            ->whereIn('channel', ['android_push', 'ios_push', 'web_push', 'email'])
            ->orderBy('updated_at')
            ->limit($limit);

        if ($universityId !== null) {
            $query->where('university_id', $universityId);
        }

        $logs = $query->get();
        $requeued = 0;

        foreach ($logs as $log) {
            if (in_array($log->channel, ['android_push', 'ios_push', 'web_push'], true)) {
                $deviceActive = $log->push_device_id !== null
                    && PushDevice::query()->where('id', $log->push_device_id)->where('is_active', true)->exists();

                if (! $deviceActive) {
                    continue;
                }

                $log->update(['status' => 'queued', 'attempts' => 0]);
                DeliverPushNotificationJob::dispatch($log->id);
                $requeued++;
            } elseif ($log->channel === 'email') {
                $log->update(['status' => 'queued', 'attempts' => 0]);
                DeliverEmailNotificationJob::dispatch($log->id);
                $requeued++;
            }
        }

        return $requeued;
    }

    /** @return array{in_app_enabled: bool, push_enabled: bool, email_enabled: bool} */
    private function resolvePreference(string $userId, ?string $universityId, string $category): array
    {
        $pref = null;

        if ($universityId !== null) {
            $pref = NotificationPreference::query()
                ->where('user_id', $userId)
                ->where('scope_key', $universityId)
                ->where('category', $category)
                ->first();
        }

        if ($pref === null) {
            $pref = NotificationPreference::query()
                ->where('user_id', $userId)
                ->where('scope_key', 'global')
                ->where('category', $category)
                ->first();
        }

        return [
            'in_app_enabled' => $pref?->in_app_enabled ?? true,
            'push_enabled' => $pref?->push_enabled ?? true,
            'email_enabled' => $pref?->email_enabled ?? false,
        ];
    }
}
