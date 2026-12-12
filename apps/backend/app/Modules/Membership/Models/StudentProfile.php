<?php

declare(strict_types=1);

namespace App\Modules\Membership\Models;

use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Database\Factories\StudentProfileFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class StudentProfile extends Model
{
    /** @use HasFactory<StudentProfileFactory> */
    use BelongsToUniversity, HasFactory, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'membership_id',
        'student_id',
        'department_id',
        'program_id',
        'batch_code',
        'section_code',
        'admission_year',
        'current_semester_number',
        'academic_status',
        'metadata_json',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'admission_year' => 'integer',
            'current_semester_number' => 'integer',
            'metadata_json' => 'array',
        ];
    }

    protected static function newFactory(): StudentProfileFactory
    {
        return StudentProfileFactory::new();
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

    /** @return BelongsTo<AcademicProgram, $this> */
    public function program(): BelongsTo
    {
        return $this->belongsTo(AcademicProgram::class, 'program_id');
    }
}
