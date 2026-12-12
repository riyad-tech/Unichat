<?php

declare(strict_types=1);

namespace Tests\Feature\Academic;

use App\Models\User;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use Database\Seeders\CoreRbacSeeder;
use Database\Seeders\GlobalSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class SuperAdminPlatformManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $superAdmin;

    private User $regularUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([CoreRbacSeeder::class, GlobalSettingSeeder::class]);

        $this->superAdmin = User::factory()->superAdmin()->create(['status' => AccountStatus::Approved->value]);
        $this->regularUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
    }

    public function test_super_admin_can_create_edit_toggle_status_and_assign_admin_for_university(): void
    {
        Sanctum::actingAs($this->superAdmin);

        $created = $this->postJson('/api/v1/super-admin/universities', [
            'code' => 'BUET',
            'name' => 'Bangladesh University of Engineering and Technology',
            'short_name' => 'BUET',
            'primary_domain' => 'buet.ac.bd',
            'domains' => ['cse.buet.ac.bd'],
            'default_timezone' => 'Asia/Dhaka',
        ])->assertCreated()
            ->assertJsonPath('data.code', 'BUET');

        $universityId = (string) $created->json('data.id');
        $this->assertDatabaseHas('university_domains', ['university_id' => $universityId, 'domain' => 'buet.ac.bd']);
        $this->assertDatabaseHas('university_domains', ['university_id' => $universityId, 'domain' => 'cse.buet.ac.bd']);

        // Edit details
        $this->patchJson("/api/v1/super-admin/universities/{$universityId}", [
            'short_name' => 'BUET Dhaka',
        ])->assertOk()
            ->assertJsonPath('data.short_name', 'BUET Dhaka');

        // Assign university admin
        $this->postJson("/api/v1/super-admin/universities/{$universityId}/admins", [
            'user_id' => $this->regularUser->id,
            'institutional_email' => 'registrar@buet.ac.bd',
        ])->assertCreated()
            ->assertJsonPath('data.primary_role.slug', 'university_admin');

        $this->getJson("/api/v1/super-admin/universities/{$universityId}/admins")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // Deactivate university -> disappears from public active directory
        $this->patchJson("/api/v1/super-admin/universities/{$universityId}/status", [
            'is_active' => false,
            'reason' => 'Onboarding paused',
        ])->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->getJson('/api/v1/universities')
            ->assertOk()
            ->assertJsonMissing(['code' => 'BUET']);

        // Re-activate -> visible in public directory
        $this->patchJson("/api/v1/super-admin/universities/{$universityId}/status", [
            'is_active' => true,
        ])->assertOk();

        $this->getJson('/api/v1/universities')
            ->assertOk()
            ->assertJsonFragment(['code' => 'BUET']);
    }

    public function test_super_admin_can_view_analytics_and_manage_global_settings(): void
    {
        University::factory()->create(['is_active' => true]);

        Sanctum::actingAs($this->superAdmin);

        $this->getJson('/api/v1/super-admin/analytics')
            ->assertOk()
            ->assertJsonPath('data.totals.universities_active', 1)
            ->assertJsonStructure([
                'data' => [
                    'totals' => [
                        'universities_total',
                        'users_total',
                        'memberships_approved',
                        'departments_total',
                        'courses_total',
                        'course_offerings_total',
                    ],
                    'universities',
                ],
            ]);

        $this->getJson('/api/v1/super-admin/settings')
            ->assertOk()
            ->assertJsonFragment(['key' => 'default_display_timezone']);

        $this->putJson('/api/v1/super-admin/settings', [
            'settings' => [
                ['key' => 'max_upload_size_mb', 'group' => 'storage', 'value' => 50],
                ['key' => 'maintenance_mode', 'group' => 'system', 'value' => true],
            ],
        ])->assertOk()
            ->assertJsonPath('data.max_upload_size_mb', 50)
            ->assertJsonPath('data.maintenance_mode', true);

        $this->assertDatabaseHas('audit_logs', ['action' => 'platform.settings.updated']);
    }

    public function test_non_super_admin_cannot_access_super_admin_platform_routes(): void
    {
        Sanctum::actingAs($this->regularUser);

        $this->getJson('/api/v1/super-admin/universities')->assertForbidden();
        $this->getJson('/api/v1/super-admin/analytics')->assertForbidden();
        $this->putJson('/api/v1/super-admin/settings', [
            'settings' => [['key' => 'maintenance_mode', 'value' => true]],
        ])->assertForbidden();
    }
}
