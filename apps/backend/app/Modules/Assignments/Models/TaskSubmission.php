<?php

declare(strict_types=1);

namespace App\Modules\Assignments\Models;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class TaskSubmission extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'academic_task_id',
        'student_membership_id',
        'attempt_number',
        'submission_text',
        'status',
        'submitted_at',
        'is_late',
        'score',
        'feedback',
        'graded_by_membership_id',
        'graded_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'attempt_number' => 'integer',
            'submitted_at' => 'datetime',
            'is_late' => 'boolean',
            'score' => 'decimal:2',
            'graded_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<AcademicTask, $this> */
    public function task(): BelongsTo
    {
        return $this->belongsTo(AcademicTask::class, 'academic_task_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function student(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'student_membership_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function grader(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'graded_by_membership_id');
    }

    /** @return HasMany<TaskSubmissionFile, $this> */
    public function files(): HasMany
    {
        return $this->hasMany(TaskSubmissionFile::class, 'task_submission_id');
    }
}
