<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

final class NotificationAlertMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $recipientName,
        public readonly string $notificationTitle,
        public readonly string $notificationBody,
        public readonly string $category,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "UniChat — {$this->notificationTitle}",
        );
    }

    public function content(): Content
    {
        return new Content(
            text: 'emails.notification-alert',
        );
    }
}
