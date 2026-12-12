<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Services;

use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Support\Str;

/**
 * Strips private message bodies and sensitive fields before payloads are sent
 * over third-party push networks (FCM / APNs / Web Push).
 */
final class PushPayloadSanitizer
{
    /** @return array<string, mixed> */
    public function sanitize(UserNotification $notification): array
    {
        $type = NotificationType::tryFrom($notification->notification_type);
        $isPrivate = $type?->containsPrivateContent() ?? ($notification->category === 'message');

        $safeData = [
            'notification_id' => $notification->id,
            'notification_type' => $notification->notification_type,
            'category' => $notification->category,
            'university_id' => (string) ($notification->university_id ?? ''),
        ];

        // Allow only non-sensitive ID routing keys in push data payload
        $allowedRoutingKeys = ['conversation_id', 'group_id', 'notice_id', 'reminder_id', 'verification_request_id', 'announcement_id'];
        foreach ($allowedRoutingKeys as $key) {
            if (isset($notification->data_json[$key]) && is_scalar($notification->data_json[$key])) {
                $safeData[$key] = (string) $notification->data_json[$key];
            }
        }

        if ($isPrivate) {
            $title = $type === NotificationType::NewGroupMessage
                ? 'New group message'
                : 'New private message';

            $body = $type === NotificationType::NewGroupMessage
                ? 'You have a new message in your academic group. Open UniChat to view.'
                : 'You have a new private message. Open UniChat to view.';

            return [
                'title' => $title,
                'body' => $body,
                'data' => $safeData,
                'action_url' => $notification->action_url ?? '/chat',
                'android_channel_id' => 'unichat_messages',
            ];
        }

        return [
            'title' => Str::limit($notification->title, 100),
            'body' => Str::limit($notification->body, 180),
            'data' => $safeData,
            'action_url' => $notification->action_url ?? '/notifications',
            'android_channel_id' => 'unichat_academic',
        ];
    }
}
