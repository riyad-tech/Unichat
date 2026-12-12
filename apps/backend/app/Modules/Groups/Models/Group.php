<?php

declare(strict_types=1);

namespace App\Modules\Groups\Models;

use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Assignments\Models\AcademicTask;
use App\Modules\Departments\Models\Department;
use App\Modules\Files\Models\FileObject;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Database\Factories\GroupFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Group extends Model
{
    /** @use HasFactory<GroupFactory> */
    use BelongsToUniversity, HasFactory, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'type',
        'name',
        'slug',
        'description',
        'avatar_file_id',
        'department_id',
        'course_offering_id',
        'created_by_membership_id',
        'join_policy',
        'is_read_only',
        'is_private',
        'is_archived',
        'permissions_json',
        'member_count',
        'last_message_at',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_read_only' => 'boolean',
            'is_private' => 'boolean',
            'is_archived' => 'boolean',
            'permissions_json' => 'array',
            'member_count' => 'integer',
            'last_message_at' => 'datetime',
        ];
    }

    protected static function newFactory(): GroupFactory
    {
        return GroupFactory::new();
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

    /** @return BelongsTo<UniversityMembership, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'created_by_membership_id');
    }

    /** @return BelongsTo<FileObject, $this> */
    public function avatarFile(): BelongsTo
    {
        return $this->belongsTo(FileObject::class, 'avatar_file_id');
    }

    /** @return HasMany<GroupMembership, $this> */
    public function memberships(): HasMany
    {
        return $this->hasMany(GroupMembership::class, 'group_id');
    }

    /** @return BelongsToMany<UniversityMembership, $this> */
    public function members(): BelongsToMany
    {
        return $this->belongsToMany(UniversityMembership::class, 'group_memberships', 'group_id', 'membership_id')
            ->withPivot(['id', 'university_id', 'role', 'status', 'is_muted', 'joined_at'])
            ->withTimestamps();
    }

    /** @return HasMany<GroupInvitation, $this> */
    public function invitations(): HasMany
    {
        return $this->hasMany(GroupInvitation::class, 'group_id');
    }

    /** @return HasMany<GroupJoinRequest, $this> */
    public function joinRequests(): HasMany
    {
        return $this->hasMany(GroupJoinRequest::class, 'group_id');
    }

    /** @return HasOne<Conversation, $this> */
    public function conversation(): HasOne
    {
        return $this->hasOne(Conversation::class, 'group_id');
    }

    /** @return BelongsToMany<AcademicNotice, $this> */
    public function notices(): BelongsToMany
    {
        return $this->belongsToMany(AcademicNotice::class, 'notice_target_groups', 'group_id', 'notice_id');
    }

    /** @return HasMany<AcademicTask, $this> */
    public function tasks(): HasMany
    {
        return $this->hasMany(AcademicTask::class, 'group_id');
    }
}
