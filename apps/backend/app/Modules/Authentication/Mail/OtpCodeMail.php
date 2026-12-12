<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class OtpCodeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $otpCode,
        public readonly string $purpose,
        public readonly int $expiryMinutes,
        public readonly string $recipientName,
    ) {}

    public function envelope(): Envelope
    {
        $subject = match ($this->purpose) {
            'password_reset' => 'UniChat — Password Reset Verification Code',
            'account_recovery' => 'UniChat — Account Recovery Verification Code',
            default => 'UniChat — Verify Your University Email Address',
        };

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            text: 'emails.otp-code',
        );
    }
}
