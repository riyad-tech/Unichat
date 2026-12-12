<?php

declare(strict_types=1);

namespace App\Modules\Administration\Models;

use App\Models\User;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AuditLog extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'actor_user_id',
        'actor_membership_id',
        'action',
        'auditable_type',
        'auditable_id',
        'before_json',
        'after_json',
        'metadata_json',
        'ip_address',
        'user_agent',
        'request_id',
        'created_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'before_json' => 'array',
            'after_json' => 'array',
            'metadata_json' => 'array',
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<User, $this> */
    public function actorUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function actorMembership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'actor_membership_id');
    }
}
