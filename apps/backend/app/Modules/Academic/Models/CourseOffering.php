<?php

declare(strict_types=1);

namespace App\Modules\Academic\Models;

use App\Modules\Assignments\Models\AcademicTask;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CourseOffering extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'course_id',
        'semester_id',
        'academic_section_id',
        'section_code',
        'batch_code',
        'lead_teacher_membership_id',
        'room_code',
        'schedule_json',
        'max_students',
        'status',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'schedule_json' => 'array',
            'max_students' => 'integer',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<Course, $this> */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class, 'course_id');
    }

    /** @return BelongsTo<Semester, $this> */
    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class, 'semester_id');
    }

    /** @return BelongsTo<AcademicSection, $this> */
    public function academicSection(): BelongsTo
    {
        return $this->belongsTo(AcademicSection::class, 'academic_section_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function leadTeacher(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'lead_teacher_membership_id');
    }

    /** @return HasMany<CourseEnrollment, $this> */
    public function enrollments(): HasMany
    {
        return $this->hasMany(CourseEnrollment::class, 'course_offering_id');
    }

    /** @return HasMany<Group, $this> */
    public function groups(): HasMany
    {
        return $this->hasMany(Group::class, 'course_offering_id');
    }

    /** @return HasMany<AcademicTask, $this> */
    public function tasks(): HasMany
    {
        return $this->hasMany(AcademicTask::class, 'course_offering_id');
    }

    /** @return HasMany<AcademicCalendarEvent, $this> */
    public function calendarEvents(): HasMany
    {
        return $this->hasMany(AcademicCalendarEvent::class, 'course_offering_id');
    }
}
