<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Message extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'conversation_id',
        'sender_membership_id',
        'reply_to_message_id',
        'message_type',
        'body',
        'metadata_json',
        'idempotency_key',
        'is_pinned',
        'edited_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'metadata_json' => 'array',
            'is_pinned' => 'boolean',
            'edited_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Conversation, $this> */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class, 'conversation_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'sender_membership_id');
    }

    /** @return BelongsTo<Message, $this> */
    public function replyTo(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reply_to_message_id');
    }

    /** @return HasMany<Message, $this> */
    public function replies(): HasMany
    {
        return $this->hasMany(self::class, 'reply_to_message_id');
    }

    /** @return HasMany<MessageEdit, $this> */
    public function edits(): HasMany
    {
        return $this->hasMany(MessageEdit::class, 'message_id');
    }

    /** @return HasMany<MessageReaction, $this> */
    public function reactions(): HasMany
    {
        return $this->hasMany(MessageReaction::class, 'message_id');
    }

    /** @return HasMany<MessageAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(MessageAttachment::class, 'message_id');
    }

    /** @return HasMany<MessageReadReceipt, $this> */
    public function readReceipts(): HasMany
    {
        return $this->hasMany(MessageReadReceipt::class, 'message_id');
    }
}
