<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConversationParticipant extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'conversation_id',
        'membership_id',
        'is_muted',
        'muted_until',
        'is_pinned',
        'is_archived',
        'last_read_message_id',
        'last_read_at',
        'unread_count',
        'joined_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_muted' => 'boolean',
            'muted_until' => 'datetime',
            'is_pinned' => 'boolean',
            'is_archived' => 'boolean',
            'last_read_at' => 'datetime',
            'unread_count' => 'integer',
            'joined_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Conversation, $this> */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class, 'conversation_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function membership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'membership_id');
    }

    /** @return BelongsTo<Message, $this> */
    public function lastReadMessage(): BelongsTo
    {
        return $this->belongsTo(Message::class, 'last_read_message_id');
    }
}
