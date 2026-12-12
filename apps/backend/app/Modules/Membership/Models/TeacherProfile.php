<?php

declare(strict_types=1);

namespace App\Modules\Membership\Models;

use App\Modules\Departments\Models\Department;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Database\Factories\TeacherProfileFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class TeacherProfile extends Model
{
    /** @use HasFactory<TeacherProfileFactory> */
    use BelongsToUniversity, HasFactory, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'membership_id',
        'employee_id',
        'department_id',
        'designation',
        'office_room',
        'office_hours_json',
        'specialization',
        'employment_type',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'office_hours_json' => 'array',
        ];
    }

    protected static function newFactory(): TeacherProfileFactory
    {
        return TeacherProfileFactory::new();
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<UniversityMembership, $this> */
    public function membership(): BelongsTo
    {
        return $this->belongsTo(UniversityMembership::class, 'membership_id');
    }

    /** @return BelongsTo<Department, $this> */
    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }
}
