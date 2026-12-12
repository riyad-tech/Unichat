<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Departments\Models\Department;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Department>
 */
class DepartmentFactory extends Factory
{
    protected $model = Department::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $code = strtoupper(fake()->unique()->lexify('DEPT??'));

        return [
            'university_id' => University::factory(),
            'faculty_id' => null,
            'code' => $code,
            'name' => 'Department of '.fake()->words(2, true),
            'short_name' => $code,
            'is_active' => true,
        ];
    }
}
