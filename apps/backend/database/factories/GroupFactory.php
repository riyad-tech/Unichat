<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Group>
 */
class GroupFactory extends Factory
{
    protected $model = Group::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $name = fake()->words(3, true).' Group';

        return [
            'university_id' => University::factory(),
            'type' => 'course',
            'name' => $name,
            'slug' => Str::slug($name.'-'.Str::random(6)),
            'description' => fake()->sentence(),
            'created_by_membership_id' => UniversityMembership::factory(),
            'join_policy' => 'invite_only',
            'is_read_only' => false,
            'is_private' => true,
            'is_archived' => false,
            'member_count' => 1,
        ];
    }
}
