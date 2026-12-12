<?php

declare(strict_types=1);

namespace App\Modules\Moderation\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ModerationReport extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'reporter_membership_id',
        'target_type',
        'target_id',
        'reason',
        'details',
        'status',
        'assigned_to_membership_id',
        'resolved_by_membership_id',
        'resolved_at',
        'resolution_notes',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'resolved_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function reporter(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'reporter_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'assigned_to_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function resolver(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'resolved_by_membership_id');
    }

    /** @return HasMany<ModerationAction, $this> */
    public function actions(): HasMany
    {
        return $this->hasMany(ModerationAction::class, 'report_id');
    }
}
