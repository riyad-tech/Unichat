<?php

declare(strict_types=1);

namespace App\Modules\Notices\Models;

use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NoticeTargetGroup extends Model
{
    use BelongsToUniversity, HasUlids;

    public const UPDATED_AT = null;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'notice_id',
        'group_id',
        'added_by_membership_id',
        'created_at',
    ];

    /** @return BelongsTo<AcademicNotice, $this> */
    public function notice(): BelongsTo
    {
        return $this->belongsTo(AcademicNotice::class, 'notice_id');
    }

    /** @return BelongsTo<Group, $this> */
    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function addedBy(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'added_by_membership_id');
    }
}
