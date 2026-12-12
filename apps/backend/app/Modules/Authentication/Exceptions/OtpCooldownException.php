<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Exceptions;

use RuntimeException;

final class OtpCooldownException extends RuntimeException
{
    public function __construct(
        public readonly int $retryAfterSeconds,
        string $message = 'Please wait before requesting another verification code.',
    ) {
        parent::__construct($message);
    }
}
