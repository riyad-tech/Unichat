<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CalendarReminderPreference extends Model
{
    use HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'user_id',
        'default_offsets_minutes',
        'default_channel',
        'reminders_enabled',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'default_offsets_minutes' => 'array',
            'reminders_enabled' => 'boolean',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
