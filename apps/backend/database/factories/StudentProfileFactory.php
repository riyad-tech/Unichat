<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\UniversityMembership;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentProfile>
 */
class StudentProfileFactory extends Factory
{
    protected $model = StudentProfile::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'university_id' => fn (array $attrs) => UniversityMembership::query()->findOrFail($attrs['membership_id'])->university_id,
            'membership_id' => UniversityMembership::factory(),
            'student_id' => fake()->unique()->numerify('221-15-####'),
            'department_id' => Department::factory(),
            'program_id' => null,
            'batch_code' => '61',
            'section_code' => 'A',
            'admission_year' => 2022,
            'current_semester_number' => 7,
            'academic_status' => 'active',
        ];
    }
}
