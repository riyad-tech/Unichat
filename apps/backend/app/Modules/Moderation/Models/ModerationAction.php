<?php

declare(strict_types=1);

namespace App\Modules\Moderation\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ModerationAction extends Model
{
    use BelongsToUniversity, HasUlids;

    public const UPDATED_AT = null;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'report_id',
        'moderator_membership_id',
        'target_membership_id',
        'action_type',
        'reason',
        'duration_minutes',
        'expires_at',
        'metadata_json',
        'created_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'duration_minutes' => 'integer',
            'expires_at' => 'datetime',
            'metadata_json' => 'array',
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<ModerationReport, $this> */
    public function report(): BelongsTo
    {
        return $this->belongsTo(ModerationReport::class, 'report_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function moderator(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'moderator_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function target(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'target_membership_id');
    }
}
