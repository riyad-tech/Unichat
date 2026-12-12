<?php

declare(strict_types=1);

namespace App\Modules\Academic\Models;

use App\Modules\Universities\Models\University;
use App\Shared\Models\Concerns\BelongsToUniversity;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Semester extends Model
{
    use BelongsToUniversity, HasUlids, SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    /** @var list<string> */
    protected $fillable = [
        'university_id',
        'academic_year_id',
        'code',
        'name',
        'term_order',
        'starts_on',
        'ends_on',
        'is_current',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'term_order' => 'integer',
            'starts_on' => 'date',
            'ends_on' => 'date',
            'is_current' => 'boolean',
        ];
    }

    /** @return BelongsTo<University, $this> */
    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    /** @return BelongsTo<AcademicYear, $this> */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class, 'academic_year_id');
    }

    /** @return HasMany<CourseOffering, $this> */
    public function courseOfferings(): HasMany
    {
        return $this->hasMany(CourseOffering::class, 'semester_id');
    }
}
