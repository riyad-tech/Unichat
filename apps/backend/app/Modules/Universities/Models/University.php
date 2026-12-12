<?php

declare(strict_types=1);

namespace App\Modules\Universities\Models;

use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Departments\Models\Department;
use App\Modules\Departments\Models\Faculty;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\AcademicNotice;
use Database\Factories\UniversityFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class University extends Model
{
    /** @use HasFactory<UniversityFactory> */
    use HasFactory, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'code',
        'slug',
        'name',
        'short_name',
        'primary_domain',
        'student_id_pattern',
        'default_timezone',
        'branding_json',
        'settings_json',
        'is_active',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'branding_json' => 'array',
            'settings_json' => 'array',
            'is_active' => 'boolean',
        ];
    }

    protected static function newFactory(): UniversityFactory
    {
        return UniversityFactory::new();
    }

    /** @return HasMany<UniversityDomain, $this> */
    public function domains(): HasMany
    {
        return $this->hasMany(UniversityDomain::class, 'university_id');
    }

    /** @return HasMany<Faculty, $this> */
    public function faculties(): HasMany
    {
        return $this->hasMany(Faculty::class, 'university_id');
    }

    /** @return HasMany<Department, $this> */
    public function departments(): HasMany
    {
        return $this->hasMany(Department::class, 'university_id');
    }

    /** @return HasMany<UniversityMembership, $this> */
    public function memberships(): HasMany
    {
        return $this->hasMany(UniversityMembership::class, 'university_id');
    }

    /** @return HasMany<AcademicYear, $this> */
    public function academicYears(): HasMany
    {
        return $this->hasMany(AcademicYear::class, 'university_id');
    }

    /** @return HasMany<Group, $this> */
    public function groups(): HasMany
    {
        return $this->hasMany(Group::class, 'university_id');
    }

    /** @return HasMany<AcademicNotice, $this> */
    public function notices(): HasMany
    {
        return $this->hasMany(AcademicNotice::class, 'university_id');
    }
}
