<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserBlock extends Model
{
    use BelongsToUniversity, HasUlids;

    protected $table = 'user_blocks';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'blocker_membership_id',
        'blocked_membership_id',
        'reason',
        'created_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function blocker(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'blocker_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function blocked(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'blocked_membership_id');
    }
}
