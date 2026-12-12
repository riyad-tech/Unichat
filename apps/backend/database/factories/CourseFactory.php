<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Academic\Models\Course;
use App\Modules\Departments\Models\Department;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Course>
 */
class CourseFactory extends Factory
{
    protected $model = Course::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'university_id' => University::factory(),
            'department_id' => Department::factory(),
            'code' => strtoupper(fake()->unique()->bothify('CSE###')),
            'title' => fake()->sentence(3),
            'credits' => 3.0,
            'description' => fake()->paragraph(),
            'is_active' => true,
        ];
    }
}
