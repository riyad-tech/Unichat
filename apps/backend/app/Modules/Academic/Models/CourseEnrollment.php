<?php

declare(strict_types=1);

namespace App\Modules\Academic\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CourseEnrollment extends Model
{
    use BelongsToUniversity, HasUlids;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'course_offering_id',
        'membership_id',
        'enrollment_role',
        'status',
        'enrolled_at',
        'dropped_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'enrolled_at' => 'datetime',
            'dropped_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<CourseOffering, $this> */
    public function courseOffering(): BelongsTo
    {
        return $this->belongsTo(CourseOffering::class, 'course_offering_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function membership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'membership_id');
    }
}
