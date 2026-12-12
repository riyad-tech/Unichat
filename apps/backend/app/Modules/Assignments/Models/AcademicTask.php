<?php

declare(strict_types=1);

namespace App\Modules\Assignments\Models;

use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Database\Factories\AcademicTaskFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class AcademicTask extends Model
{
    /** @use HasFactory<AcademicTaskFactory> */
    use BelongsToUniversity, HasFactory, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'course_offering_id',
        'group_id',
        'created_by_membership_id',
        'task_type',
        'title',
        'instructions',
        'max_score',
        'weight_percentage',
        'published_at',
        'due_at',
        'late_submission_allowed',
        'late_cutoff_at',
        'status',
        'metadata_json',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'max_score' => 'decimal:2',
            'weight_percentage' => 'decimal:2',
            'published_at' => 'datetime',
            'due_at' => 'datetime',
            'late_submission_allowed' => 'boolean',
            'late_cutoff_at' => 'datetime',
            'metadata_json' => 'array',
        ];
    }

    protected static function newFactory(): AcademicTaskFactory
    {
        return AcademicTaskFactory::new();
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

    /** @return HasMany<AcademicTaskAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(AcademicTaskAttachment::class, 'academic_task_id');
    }

    /** @return HasMany<TaskSubmission, $this> */
    public function submissions(): HasMany
    {
        return $this->hasMany(TaskSubmission::class, 'academic_task_id');
    }
}
