<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AcademicNotice>
 */
class AcademicNoticeFactory extends Factory
{
    protected $model = AcademicNotice::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'university_id' => University::factory(),
            'author_membership_id' => UniversityMembership::factory(),
            'title' => fake()->sentence(6),
            'body' => fake()->paragraphs(2, true),
            'category' => 'general',
            'priority' => 'normal',
            'is_pinned' => false,
            'requires_acknowledgement' => false,
            'status' => 'published',
            'published_at' => now()->utc(),
        ];
    }
}
