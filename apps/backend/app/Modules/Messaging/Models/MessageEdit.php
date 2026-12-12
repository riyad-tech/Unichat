<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MessageEdit extends Model
{
    use BelongsToUniversity, HasUlids;

    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'message_id',
        'edited_by_membership_id',
        'previous_body',
        'new_body',
        'edited_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'edited_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Message, $this> */
    public function message(): BelongsTo
    {
        return $this->belongsTo(Message::class, 'message_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function editor(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'edited_by_membership_id');
    }
}
