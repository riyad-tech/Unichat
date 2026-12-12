<?php

declare(strict_types=1);

namespace App\Modules\Academic\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class RoutineEntry extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    protected $table = 'routine_entries';

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    public const DAYS_OF_WEEK = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
    ];

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'academic_routine_id',
        'semester_id',
        'course_offering_id',
        'course_id',
        'teacher_membership_id',
        'section_code',
        'day_of_week',
        'start_time',
        'end_time',
        'room_number',
        'building',
        'entry_type',
        'notes',
        'conflict_override_reason',
    ];

    /** @return BelongsTo<AcademicRoutine, $this> */
    public function routine(): BelongsTo
    {
        return $this->belongsTo(AcademicRoutine::class, 'academic_routine_id');
    }

    /** @return BelongsTo<Semester, $this> */
    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class, 'semester_id');
    }

    /** @return BelongsTo<CourseOffering, $this> */
    public function courseOffering(): BelongsTo
    {
        return $this->belongsTo(CourseOffering::class, 'course_offering_id');
    }

    /** @return BelongsTo<Course, $this> */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class, 'course_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function teacher(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'teacher_membership_id');
    }
}
