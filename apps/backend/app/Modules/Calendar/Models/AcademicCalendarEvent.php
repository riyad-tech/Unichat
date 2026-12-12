<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Models;

use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Departments\Models\Department;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class AcademicCalendarEvent extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    public const EVENT_TYPES = [
        'quiz',
        'assignment',
        'presentation',
        'class_test',
        'lab_exam',
        'midterm',
        'final_exam',
        'class_schedule',
        'university_event',
        'personal_reminder',
    ];

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'event_type',
        'title',
        'description',
        'location',
        'starts_at',
        'ends_at',
        'is_all_day',
        'department_id',
        'course_offering_id',
        'group_id',
        'source_type',
        'source_id',
        'created_by_membership_id',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'is_all_day' => 'boolean',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<Department, $this> */
    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    /** @return BelongsTo<CourseOffering, $this> */
    public function courseOffering(): BelongsTo
    {
        return $this->belongsTo(CourseOffering::class, 'course_offering_id');
    }

    /** @return BelongsTo<Group, $this> */
    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'created_by_membership_id');
    }

    /** @return HasMany<CalendarEventUserState, $this> */
    public function userStates(): HasMany
    {
        return $this->hasMany(CalendarEventUserState::class, 'calendar_event_id');
    }
}
