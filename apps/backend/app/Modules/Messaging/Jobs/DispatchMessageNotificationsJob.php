<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Jobs;

use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Modules\Notifications\Models\UserNotification;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Str;

/**
 * Fans out message notifications asynchronously on the queue so POST /messages stays low-latency.
 */
final class DispatchMessageNotificationsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(
        public readonly string $universityId,
        public readonly string $conversationId,
        public readonly string $messageId,
        public readonly string $senderMembershipId,
    ) {
        $this->onQueue('notifications');
    }

    public function handle(): void
    {
        $message = Message::query()
            ->withoutGlobalScope('university')
            ->with(['sender.user:id,name', 'conversation.group:id,name'])
            ->where('university_id', $this->universityId)
            ->find($this->messageId);

        if ($message === null) {
            return;
        }

        $senderName = $message->sender?->user?->name ?? 'UniChat Member';
        $title = $message->conversation?->type === 'group' && $message->conversation->group !== null
            ? "{$senderName} in {$message->conversation->group->name}"
            : "New message from {$senderName}";

        $preview = is_string($message->body) && $message->body !== ''
            ? Str::limit($message->body, 140)
            : sprintf('Sent a %s attachment', $message->message_type);

        $now = now()->utc();

        ConversationParticipant::query()
            ->withoutGlobalScope('university')
            ->with('membership:id,user_id')
            ->where('university_id', $this->universityId)
            ->where('conversation_id', $this->conversationId)
            ->where('membership_id', '!=', $this->senderMembershipId)
            ->where('is_muted', false)
            ->chunkById(200, function ($participants) use ($title, $preview, $message, $now): void {
                foreach ($participants as $participant) {
                    $userId = $participant->membership?->user_id;
                    if (! is_string($userId)) {
                        continue;
                    }

                    UserNotification::create([
                        'user_id' => $userId,
                        'university_id' => $this->universityId,
                        'membership_id' => $participant->membership_id,
                        'category' => 'message',
                        'title' => $title,
                        'body' => $preview,
                        'data_json' => [
                            'conversation_id' => $this->conversationId,
                            'message_id' => $message->id,
                            'sender_membership_id' => $this->senderMembershipId,
                        ],
                        'created_at' => $now,
                    ]);
                }
            });
    }
}
