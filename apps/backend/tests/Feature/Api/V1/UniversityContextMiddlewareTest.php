<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1;

use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class UniversityContextMiddlewareTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        Route::middleware(['api', 'auth:sanctum', 'university.context'])
            ->get('/api/v1/_test/tenant-echo', static fn () => ApiResponse::success(['ok' => true]));
    }

    public function test_tenant_route_rejects_missing_university_header(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/_test/tenant-echo')
            ->assertStatus(400)
            ->assertJson([
                'success' => false,
                'error' => ['code' => 'TENANT_CONTEXT_REQUIRED'],
            ]);
    }

    public function test_tenant_route_rejects_user_without_approved_membership(): void
    {
        $user = User::factory()->create();
        $university = University::factory()->create();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        UniversityMembership::create([
            'university_id' => $university->id,
            'user_id' => $user->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::PendingVerification,
        ]);

        Sanctum::actingAs($user);

        $this->withHeaders(['X-University-ID' => $university->id])
            ->getJson('/api/v1/_test/tenant-echo')
            ->assertForbidden()
            ->assertJson([
                'success' => false,
                'error' => ['code' => 'TENANT_ACCESS_DENIED'],
            ]);
    }

    public function test_tenant_route_binds_approved_membership_into_meta(): void
    {
        $user = User::factory()->create();
        $university = University::factory()->create();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        UniversityMembership::create([
            'university_id' => $university->id,
            'user_id' => $user->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        Sanctum::actingAs($user);

        $this->withHeaders(['X-University-ID' => $university->id])
            ->getJson('/api/v1/_test/tenant-echo')
            ->assertOk()
            ->assertJson([
                'success' => true,
                'data' => ['ok' => true],
                'meta' => ['university_id' => $university->id],
            ]);
    }
}
