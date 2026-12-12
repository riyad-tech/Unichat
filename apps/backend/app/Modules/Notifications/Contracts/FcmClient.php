<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Contracts;

interface FcmClient
{
    /**
     * Send a push notification via Firebase Cloud Messaging HTTP v1 API.
     *
     * @param  array<string, mixed>  $payload  Sanitized notification payload (title, body, data, platform)
     * @return array{success: bool, message_id: string|null, error: string|null, token_invalid: bool}
     */
    public function send(string $fcmToken, string $platform, array $payload): array;
}
