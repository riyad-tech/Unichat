<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Models;

use App\Models\User;
use App\Modules\Membership\Models\UniversityMembership;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PresenceConnection extends Model
{
    use HasUlids;

    protected $table = 'presence_connections';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'user_id',
        'university_id',
        'membership_id',
        'connection_id',
        'device_id',
        'device_label',
        'state',
        'connected_at',
        'last_seen_at',
        'expires_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'connected_at' => 'datetime',
            'last_seen_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function membership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'membership_id');
    }
}
