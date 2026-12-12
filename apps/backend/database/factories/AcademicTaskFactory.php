<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Assignments\Models\AcademicTask;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AcademicTask>
 */
class AcademicTaskFactory extends Factory
{
    protected $model = AcademicTask::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'task_type' => 'assignment',
            'title' => fake()->sentence(5),
            'instructions' => fake()->paragraph(),
            'max_score' => 20.00,
            'weight_percentage' => 10.00,
            'published_at' => now()->utc(),
            'due_at' => now()->utc()->addDays(7),
            'late_submission_allowed' => false,
            'status' => 'published',
        ];
    }
}
