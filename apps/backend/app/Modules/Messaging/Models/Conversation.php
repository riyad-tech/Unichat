<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Models;

use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Conversation extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'type',
        'group_id',
        'direct_pair_hash',
        'created_by_membership_id',
        'last_message_id',
        'last_message_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'last_message_at' => 'datetime',
        ];
    }

    /**
     * Deterministic hash for 1-on-1 personal chats so duplicate direct conversations cannot be created.
     */
    public static function directPairHash(string $membershipIdA, string $membershipIdB): string
    {
        $pair = [$membershipIdA, $membershipIdB];
        sort($pair, SORT_STRING);

        return hash('sha256', $pair[0].':'.$pair[1]);
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<Group, $this> */
    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'created_by_membership_id');
    }

    /** @return BelongsTo<Message, $this> */
    public function lastMessage(): BelongsTo
    {
        return $this->belongsTo(Message::class, 'last_message_id');
    }

    /** @return HasMany<ConversationParticipant, $this> */
    public function participants(): HasMany
    {
        return $this->hasMany(ConversationParticipant::class, 'conversation_id');
    }

    /** @return HasMany<Message, $this> */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class, 'conversation_id');
    }
}
