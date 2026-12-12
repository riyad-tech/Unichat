<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Models;

use App\Models\User;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class UserNotification extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'user_id',
        'university_id',
        'membership_id',
        'category',
        'notification_type',
        'title',
        'body',
        'data_json',
        'action_url',
        'idempotency_key',
        'read_at',
        'created_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'data_json' => 'array',
            'read_at' => 'datetime',
            'created_at' => 'datetime',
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

    /** @return BelongsTo<UniversityMembership, $this> */
    public function membership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'membership_id');
    }

    /** @return HasMany<NotificationDeliveryLog, $this> */
    public function deliveryLogs(): HasMany
    {
        return $this->hasMany(NotificationDeliveryLog::class, 'user_notification_id');
    }
}
