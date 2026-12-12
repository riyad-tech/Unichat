<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Models;

use App\Models\User;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Reminder extends Model
{
    use HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'user_id',
        'university_id',
        'remindable_type',
        'remindable_id',
        'remind_at',
        'offset_minutes',
        'channel',
        'status',
        'sent_at',
        'dedupe_key',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'remind_at' => 'datetime',
            'offset_minutes' => 'integer',
            'sent_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }
}
