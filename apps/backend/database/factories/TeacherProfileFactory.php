<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TeacherProfile>
 */
class TeacherProfileFactory extends Factory
{
    protected $model = TeacherProfile::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'university_id' => fn (array $attrs) => UniversityMembership::query()->findOrFail($attrs['membership_id'])->university_id,
            'membership_id' => UniversityMembership::factory(),
            'employee_id' => fake()->unique()->numerify('EMP-####'),
            'department_id' => Department::factory(),
            'designation' => 'Assistant Professor',
            'office_room' => 'AB4-'.fake()->numerify('###'),
            'specialization' => 'Software Engineering',
            'employment_type' => 'full_time',
        ];
    }
}
