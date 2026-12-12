<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Services;

use App\Modules\Notifications\Contracts\FcmClient;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Firebase Cloud Messaging HTTP v1 transport supporting Android, iOS (APNs), and Web Push.
 */
final class HttpFcmClient implements FcmClient
{
    public function send(string $fcmToken, string $platform, array $payload): array
    {
        $projectId = (string) config('unichat.fcm.project_id', '');
        $accessToken = (string) config('unichat.fcm.access_token', '');

        if ($projectId === '' || $accessToken === '') {
            return [
                'success' => false,
                'message_id' => null,
                'error' => 'Firebase Cloud Messaging credentials are not configured.',
                'token_invalid' => false,
            ];
        }

        $message = [
            'token' => $fcmToken,
            'notification' => [
                'title' => (string) ($payload['title'] ?? 'UniChat'),
                'body' => (string) ($payload['body'] ?? 'You have a new update.'),
            ],
            'data' => array_map(
                static fn (mixed $v): string => is_scalar($v) ? (string) $v : json_encode($v, JSON_THROW_ON_ERROR),
                is_array($payload['data'] ?? null) ? $payload['data'] : [],
            ),
        ];

        if ($platform === 'android') {
            $message['android'] = [
                'priority' => 'HIGH',
                'notification' => [
                    'channel_id' => (string) ($payload['android_channel_id'] ?? 'unichat_default'),
                    'sound' => 'default',
                ],
            ];
        } elseif ($platform === 'ios') {
            $message['apns'] = [
                'headers' => ['apns-priority' => '10'],
                'payload' => [
                    'aps' => [
                        'sound' => 'default',
                        'mutable-content' => 1,
                    ],
                ],
            ];
        } elseif ($platform === 'web') {
            $message['webpush'] = [
                'headers' => ['Urgency' => 'high'],
                'fcm_options' => [
                    'link' => (string) ($payload['action_url'] ?? '/'),
                ],
            ];
        }

        try {
            $endpoint = "https://fcm.googleapis.com/v1/projects/{$projectId}/messages:send";
            $response = Http::timeout(10)
                ->withToken($accessToken)
                ->post($endpoint, ['message' => $message]);

            if ($response->successful()) {
                return [
                    'success' => true,
                    'message_id' => is_string($response->json('name')) ? $response->json('name') : null,
                    'error' => null,
                    'token_invalid' => false,
                ];
            }

            $errorCode = (string) ($response->json('error.details.0.errorCode') ?? $response->json('error.status') ?? 'FCM_ERROR');
            $tokenInvalid = in_array($errorCode, ['UNREGISTERED', 'INVALID_ARGUMENT'], true);

            return [
                'success' => false,
                'message_id' => null,
                'error' => sprintf('FCM HTTP %d (%s): %s', $response->status(), $errorCode, (string) $response->json('error.message', 'Unknown error')),
                'token_invalid' => $tokenInvalid,
            ];
        } catch (Throwable $e) {
            return [
                'success' => false,
                'message_id' => null,
                'error' => $e->getMessage(),
                'token_invalid' => false,
            ];
        }
    }
}
