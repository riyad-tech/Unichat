<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<UniversityMembership>
 */
class UniversityMembershipFactory extends Factory
{
    protected $model = UniversityMembership::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $role = Role::query()->firstOrCreate(
            ['scope_key' => 'global', 'slug' => 'student'],
            ['name' => 'Student', 'scope' => 'university', 'is_system' => true],
        );

        return [
            'university_id' => University::factory(),
            'user_id' => User::factory(),
            'primary_role_id' => $role->id,
            'status' => MembershipStatus::Approved,
            'institutional_email' => fake()->unique()->safeEmail(),
            'joined_at' => now()->utc(),
            'verified_at' => now()->utc(),
        ];
    }
}
