<?php

declare(strict_types=1);

namespace App\Modules\Notices\Models;

use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Database\Factories\AcademicNoticeFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class AcademicNotice extends Model
{
    /** @use HasFactory<AcademicNoticeFactory> */
    use BelongsToUniversity, HasFactory, HasUlids, SoftDeletes;

    public const NOTICE_TYPES = [
        'quiz',
        'assignment',
        'presentation',
        'class_test',
        'lab_task',
        'midterm_exam',
        'final_exam',
        'general_notice',
    ];

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'author_membership_id',
        'course_id',
        'course_offering_id',
        'title',
        'body',
        'category',
        'notice_type',
        'priority',
        'is_pinned',
        'requires_acknowledgement',
        'status',
        'published_at',
        'deadline_at',
        'expires_at',
        'cancelled_at',
        'cancellation_reason',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_pinned' => 'boolean',
            'requires_acknowledgement' => 'boolean',
            'published_at' => 'datetime',
            'deadline_at' => 'datetime',
            'expires_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    protected static function newFactory(): AcademicNoticeFactory
    {
        return AcademicNoticeFactory::new();
    }

    /**
     * Resolves all canonical notices visible to a university member via their active groups
     * without duplicating notice records per recipient.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeVisibleToMembership(Builder $query, UniversityMembership $membership, bool $includeCancelled = false): Builder
    {
        $allowedStatuses = $includeCancelled ? ['published', 'cancelled'] : ['published'];

        return $query
            ->where('academic_notices.university_id', $membership->university_id)
            ->whereIn('academic_notices.status', $allowedStatuses)
            ->where(static function (Builder $q): void {
                $q->whereNull('academic_notices.published_at')
                    ->orWhere('academic_notices.published_at', '<=', now()->utc());
            })
            ->whereExists(function ($sub) use ($membership): void {
                $sub->selectRaw('1')
                    ->from('notice_target_groups')
                    ->join('group_memberships', function ($join): void {
                        $join->on('group_memberships.group_id', '=', 'notice_target_groups.group_id')
                            ->on('group_memberships.university_id', '=', 'notice_target_groups.university_id');
                    })
                    ->whereColumn('notice_target_groups.notice_id', 'academic_notices.id')
                    ->whereColumn('notice_target_groups.university_id', 'academic_notices.university_id')
                    ->where('group_memberships.membership_id', $membership->id)
                    ->where('group_memberships.status', 'active');
            });
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'author_membership_id');
    }

    /** @return BelongsTo<Course, $this> */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class, 'course_id');
    }

    /** @return BelongsTo<CourseOffering, $this> */
    public function courseOffering(): BelongsTo
    {
        return $this->belongsTo(CourseOffering::class, 'course_offering_id');
    }

    /** @return HasMany<NoticeTargetGroup, $this> */
    public function targetGroups(): HasMany
    {
        return $this->hasMany(NoticeTargetGroup::class, 'notice_id');
    }

    /** @return BelongsToMany<Group, $this> */
    public function groups(): BelongsToMany
    {
        return $this->belongsToMany(Group::class, 'notice_target_groups', 'notice_id', 'group_id');
    }

    /** @return HasMany<NoticeAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(NoticeAttachment::class, 'notice_id');
    }

    /** @return HasMany<NoticeUserState, $this> */
    public function userStates(): HasMany
    {
        return $this->hasMany(NoticeUserState::class, 'notice_id');
    }
}
