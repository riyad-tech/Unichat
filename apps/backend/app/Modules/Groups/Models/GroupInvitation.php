<?php

declare(strict_types=1);

namespace App\Modules\Groups\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GroupInvitation extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'group_id',
        'invited_by_membership_id',
        'invitee_membership_id',
        'invite_token',
        'max_uses',
        'use_count',
        'status',
        'expires_at',
        'responded_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'max_uses' => 'integer',
            'use_count' => 'integer',
            'expires_at' => 'datetime',
            'responded_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Group, $this> */
    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function invitedBy(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'invited_by_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function invitee(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'invitee_membership_id');
    }
}
