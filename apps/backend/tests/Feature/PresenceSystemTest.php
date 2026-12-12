<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Events\UserPresence;
use App\Modules\Messaging\Models\PresenceConnection;
use App\Modules\Messaging\Services\PresenceService;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Event;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class PresenceSystemTest extends TestCase
{
    use RefreshDatabase;

    private University $univ;

    private User $teacherUser;

    private UniversityMembership $teacherMember;

    private User $studentUser;

    private UniversityMembership $studentMember;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $roles = Role::query()->where('scope_key', 'global')->get()->keyBy('slug');
        $this->univ = University::factory()->create(['code' => 'PRESU', 'slug' => 'pres-u', 'is_active' => true]);

        $this->teacherUser = User::factory()->create(['name' => 'Dr. Online Teacher', 'status' => 'approved']);
        $this->teacherMember = UniversityMembership::factory()->create([
            'university_id' => $this->univ->id,
            'user_id' => $this->teacherUser->id,
            'primary_role_id' => $roles['teacher']->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->studentUser = User::factory()->create(['name' => 'Observer Student', 'status' => 'approved']);
        $this->studentMember = UniversityMembership::factory()->create([
            'university_id' => $this->univ->id,
            'user_id' => $this->studentUser->id,
            'primary_role_id' => $roles['student']->id,
            'status' => MembershipStatus::Approved,
        ]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_multi_device_presence_disconnect_and_network_loss_expiry(): void
    {
        Event::fake([UserPresence::class]);

        // Device 1 connects
        Sanctum::actingAs($this->teacherUser);
        $this->withHeader('X-University-ID', $this->univ->id)
            ->postJson('/api/v1/presence/heartbeat', [
                'status' => 'online',
                'device_id' => 'laptop-chrome',
                'connection_id' => 'tab-1',
                'ttl_seconds' => 60,
            ])
            ->assertOk()
            ->assertJsonPath('data.is_online', true)
            ->assertJsonPath('data.active_connections', 1);

        // Device 2 connects simultaneously
        $this->withHeader('X-University-ID', $this->univ->id)
            ->postJson('/api/v1/presence/heartbeat', [
                'status' => 'online',
                'device_id' => 'iphone-app',
                'connection_id' => 'mobile-1',
                'ttl_seconds' => 60,
            ])
            ->assertOk()
            ->assertJsonPath('data.active_connections', 2);

        // Student queries presence -> Teacher is Active now
        Sanctum::actingAs($this->studentUser);
        $snap1 = $this->withHeader('X-University-ID', $this->univ->id)
            ->getJson('/api/v1/presence?membership_ids[]='.$this->teacherMember->id);
        $snap1->assertOk()
            ->assertJsonPath("data.{$this->teacherMember->id}.is_online", true)
            ->assertJsonPath("data.{$this->teacherMember->id}.status", 'online')
            ->assertJsonPath("data.{$this->teacherMember->id}.last_seen_label", 'Active now');

        // Device 1 disconnects -> Teacher MUST stay online because Device 2 is still connected
        Sanctum::actingAs($this->teacherUser);
        $this->withHeader('X-University-ID', $this->univ->id)
            ->postJson('/api/v1/presence/disconnect', ['connection_id' => 'tab-1'])
            ->assertOk()
            ->assertJsonPath('data.is_online', true)
            ->assertJsonPath('data.active_connections', 1);

        // Simulate unexpected network loss on Device 2 (advance time 5 minutes past 60s TTL)
        Carbon::setTestNow(now()->utc()->addMinutes(5));

        Sanctum::actingAs($this->studentUser);
        $snapExpired = $this->withHeader('X-University-ID', $this->univ->id)
            ->getJson('/api/v1/presence?membership_ids[]='.$this->teacherMember->id);
        $snapExpired->assertOk()
            ->assertJsonPath("data.{$this->teacherMember->id}.is_online", false)
            ->assertJsonPath("data.{$this->teacherMember->id}.status", 'offline')
            ->assertJsonPath("data.{$this->teacherMember->id}.last_seen_label", 'Active 5 minutes ago');

        // Scheduled prune removes stale connection rows cleanly
        $pruned = app(PresenceService::class)->pruneExpiredConnections();
        $this->assertSame(1, $pruned);
        $this->assertSame(0, PresenceConnection::query()->count());

        Event::assertDispatched(UserPresence::class);
    }

    public function test_last_seen_privacy_and_block_rules_are_enforced(): void
    {
        Sanctum::actingAs($this->teacherUser);
        $this->withHeader('X-University-ID', $this->univ->id)
            ->postJson('/api/v1/presence/heartbeat', [
                'status' => 'online',
                'device_id' => 'web-1',
                'connection_id' => 'conn-1',
            ])
            ->assertOk();

        // Teacher hides last seen via privacy settings
        $this->withHeader('X-University-ID', $this->univ->id)
            ->patchJson('/api/v1/presence/privacy', [
                'last_seen_visibility' => 'nobody',
                'availability_status' => 'office_hours',
            ])
            ->assertOk()
            ->assertJsonPath('data.last_seen_visibility', 'nobody')
            ->assertJsonPath('data.availability_status', 'office_hours');

        // Student sees hidden_by_privacy=true & Last seen hidden
        Sanctum::actingAs($this->studentUser);
        $this->withHeader('X-University-ID', $this->univ->id)
            ->getJson('/api/v1/presence?membership_ids[]='.$this->teacherMember->id)
            ->assertOk()
            ->assertJsonPath("data.{$this->teacherMember->id}.is_online", false)
            ->assertJsonPath("data.{$this->teacherMember->id}.hidden_by_privacy", true)
            ->assertJsonPath("data.{$this->teacherMember->id}.last_seen_label", 'Last seen hidden');

        // Teacher still sees their own online status
        Sanctum::actingAs($this->teacherUser);
        $this->withHeader('X-University-ID', $this->univ->id)
            ->getJson('/api/v1/presence?membership_ids[]='.$this->teacherMember->id)
            ->assertOk()
            ->assertJsonPath("data.{$this->teacherMember->id}.is_online", true);
    }
}
