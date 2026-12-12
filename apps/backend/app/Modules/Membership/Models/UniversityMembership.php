<?php

declare(strict_types=1);

namespace App\Modules\Membership\Models;

use App\Models\User;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Notices\Models\NoticeUserState;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Database\Factories\UniversityMembershipFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class UniversityMembership extends Model
{
    /** @use HasFactory<UniversityMembershipFactory> */
    use BelongsToUniversity, HasFactory, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'user_id',
        'primary_role_id',
        'status',
        'institutional_email',
        'joined_at',
        'verified_by_user_id',
        'verified_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => MembershipStatus::class,
            'joined_at' => 'datetime',
            'verified_at' => 'datetime',
        ];
    }

    protected static function newFactory(): UniversityMembershipFactory
    {
        return UniversityMembershipFactory::new();
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** @return BelongsTo<Role, $this> */
    public function primaryRole(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'primary_role_id');
    }

    /** @return BelongsToMany<Role, $this> */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'membership_roles', 'membership_id', 'role_id')
            ->withPivot(['id', 'university_id', 'department_id', 'assigned_by_user_id', 'assigned_at'])
            ->withTimestamps();
    }

    /** @return HasOne<StudentProfile, $this> */
    public function studentProfile(): HasOne
    {
        return $this->hasOne(StudentProfile::class, 'membership_id');
    }

    /** @return HasOne<TeacherProfile, $this> */
    public function teacherProfile(): HasOne
    {
        return $this->hasOne(TeacherProfile::class, 'membership_id');
    }

    /** @return HasMany<VerificationRequest, $this> */
    public function verificationRequests(): HasMany
    {
        return $this->hasMany(VerificationRequest::class, 'membership_id');
    }

    /** @return HasMany<CourseEnrollment, $this> */
    public function courseEnrollments(): HasMany
    {
        return $this->hasMany(CourseEnrollment::class, 'membership_id');
    }

    /** @return HasMany<GroupMembership, $this> */
    public function groupMemberships(): HasMany
    {
        return $this->hasMany(GroupMembership::class, 'membership_id');
    }

    /** @return BelongsToMany<Group, $this> */
    public function groups(): BelongsToMany
    {
        return $this->belongsToMany(Group::class, 'group_memberships', 'membership_id', 'group_id')
            ->withPivot(['id', 'university_id', 'role', 'status', 'is_muted', 'joined_at'])
            ->withTimestamps();
    }

    /** @return HasMany<NoticeUserState, $this> */
    public function noticeUserStates(): HasMany
    {
        return $this->hasMany(NoticeUserState::class, 'membership_id');
    }
}
