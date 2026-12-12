<?php

declare(strict_types=1);

namespace Tests\Feature\Messaging;

use App\Models\User;
use App\Modules\Groups\Events\GroupUpdated;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Events\UserPresence;
use App\Modules\Messaging\Events\UserTyping;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class GroupFeaturesAndReverbEventsTest extends TestCase
{
    use RefreshDatabase;

    public function test_group_announcement_mode_permissions_moderators_avatars_invites_typing_and_presence(): void
    {
        Event::fake([GroupUpdated::class, UserTyping::class, UserPresence::class]);
        Queue::fake();
        Storage::fake('local');
        $this->seed(CoreRbacSeeder::class);

        $univ = University::factory()->create();
        $adminRole = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->firstOrFail();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $admin = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $admin->id,
            'primary_role_id' => $adminRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $memberUser = User::factory()->create(['name' => 'Student One', 'status' => AccountStatus::Approved->value]);
        $member = UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $memberUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $modUser = User::factory()->create(['name' => 'Student Mod', 'status' => AccountStatus::Approved->value]);
        $modMember = UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $modUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $headers = ['X-University-ID' => $univ->id];

        // Admin creates a study_group with voice disabled for regular members
        Sanctum::actingAs($admin);
        $groupResp = $this->withHeaders($headers)->postJson('/api/v1/groups', [
            'type' => 'study_group',
            'name' => 'Algorithms Study Group',
            'description' => 'Weekly DP & graph practice',
            'join_policy' => 'invite_only',
            'permissions_json' => [
                'can_send_messages' => true,
                'can_send_voice' => false,
            ],
        ])->assertCreated();

        $groupId = (string) $groupResp->json('data.id');
        $convId = (string) $groupResp->json('data.conversation.id');

        // Upload & download private group profile picture -> dispatches GroupUpdated
        $avatar = UploadedFile::fake()->create('group-avatar.png', 40, 'image/png');
        $this->withHeaders(array_merge($headers, ['Accept' => 'application/json']))
            ->post("/api/v1/groups/{$groupId}/avatar", ['avatar' => $avatar])
            ->assertCreated();

        $this->withHeaders($headers)->get("/api/v1/groups/{$groupId}/avatar")->assertOk();
        Event::assertDispatched(GroupUpdated::class);

        // Create revocable invitation link & add members
        $invResp = $this->withHeaders($headers)->postJson("/api/v1/groups/{$groupId}/invitations", [
            'generate_link_token' => true,
            'max_uses' => 10,
        ])->assertCreated();
        $invId = (string) $invResp->json('data.id');

        $this->withHeaders($headers)->deleteJson("/api/v1/groups/{$groupId}/invitations/{$invId}")
            ->assertOk();

        $this->withHeaders($headers)->postJson("/api/v1/groups/{$groupId}/members", [
            'membership_ids' => [$member->id, $modMember->id],
        ])->assertCreated();

        // Promote modMember to moderator
        $this->withHeaders($headers)->patchJson("/api/v1/groups/{$groupId}/members/{$modMember->id}/role", [
            'role' => 'moderator',
        ])->assertOk()
            ->assertJsonPath('data.role', 'moderator');

        // Regular member CAN send text, but CANNOT send voice (can_send_voice = false)
        Sanctum::actingAs($memberUser);
        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/messages", [
            'body' => 'Hello study group!',
        ])->assertCreated();

        $voice = UploadedFile::fake()->create('clip.ogg', 30, 'audio/ogg');
        $this->withHeaders(array_merge($headers, ['Accept' => 'application/json']))
            ->post("/api/v1/conversations/{$convId}/messages", [
                'message_type' => 'voice',
                'attachments' => [$voice],
            ])->assertForbidden();

        // Enable announcement-only mode -> regular member blocked, moderator still allowed
        Sanctum::actingAs($admin);
        $this->withHeaders($headers)->patchJson("/api/v1/groups/{$groupId}", [
            'is_read_only' => true,
        ])->assertOk();

        Sanctum::actingAs($memberUser);
        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/messages", [
            'body' => 'Should be blocked in announcement-only mode',
        ])->assertForbidden();

        Sanctum::actingAs($modUser);
        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/messages", [
            'body' => 'Official moderator announcement!',
        ])->assertCreated();

        // Typing indicator caches participation -> 2nd typing signal executes ZERO conversation_participants DB queries
        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/typing", [
            'is_typing' => true,
        ])->assertOk();

        DB::flushQueryLog();
        DB::enableQueryLog();

        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/typing", [
            'is_typing' => false,
        ])->assertOk();

        $queries = DB::getQueryLog();
        DB::disableQueryLog();

        $participantQueries = array_filter(
            $queries,
            static fn (array $q): bool => str_contains($q['query'], 'conversation_participants'),
        );
        $this->assertCount(0, $participantQueries);
        Event::assertDispatched(UserTyping::class);

        // Presence heartbeat & lookup
        $this->withHeaders($headers)->postJson('/api/v1/presence', [
            'status' => 'online',
        ])->assertOk()
            ->assertJsonPath('data.status', 'online');

        Event::assertDispatched(UserPresence::class);

        $this->withHeaders($headers)->getJson("/api/v1/presence?membership_ids[]={$modMember->id}&membership_ids[]={$member->id}")
            ->assertOk()
            ->assertJsonPath("data.{$modMember->id}.status", 'online')
            ->assertJsonPath("data.{$member->id}.status", 'offline');
    }
}
