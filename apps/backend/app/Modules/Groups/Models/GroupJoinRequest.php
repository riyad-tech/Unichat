<?php

declare(strict_types=1);

namespace App\Modules\Groups\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GroupJoinRequest extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'group_id',
        'requester_membership_id',
        'message',
        'status',
        'reviewed_by_membership_id',
        'reviewed_at',
        'review_notes',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'reviewed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Group, $this> */
    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function requester(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'requester_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'reviewed_by_membership_id');
    }
}
