<?php

declare(strict_types=1);

namespace Tests\Feature\Messaging;

use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Events\MessageRead;
use App\Modules\Messaging\Events\MessageSent;
use App\Modules\Messaging\Jobs\DispatchMessageNotificationsJob;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class DirectAndGroupMessagingTest extends TestCase
{
    use RefreshDatabase;

    private University $university;

    private User $alice;

    private UniversityMembership $aliceMember;

    private User $bob;

    private UniversityMembership $bobMember;

    private User $outsider;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->university = University::factory()->create();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $this->alice = User::factory()->create(['name' => 'Alice Student', 'status' => AccountStatus::Approved->value]);
        $this->aliceMember = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->alice->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->bob = User::factory()->create(['name' => 'Bob Student', 'status' => AccountStatus::Approved->value]);
        $this->bobMember = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->bob->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->outsider = User::factory()->create(['name' => 'Outsider Student', 'status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->outsider->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);
    }

    public function test_direct_chat_text_attachments_replies_edits_reactions_pins_cursor_pagination_and_read_receipts(): void
    {
        Event::fake([MessageSent::class, MessageRead::class]);
        Queue::fake();
        Storage::fake('local');

        $headers = ['X-University-ID' => $this->university->id];
        Sanctum::actingAs($this->alice);

        // Start 1-on-1 direct chat (calling twice returns identical conversation)
        $convResp1 = $this->withHeaders($headers)->postJson('/api/v1/conversations/direct', [
            'target_membership_id' => $this->bobMember->id,
        ])->assertCreated();
        $convId = (string) $convResp1->json('data.id');

        $convResp2 = $this->withHeaders($headers)->postJson('/api/v1/conversations/direct', [
            'target_membership_id' => $this->bobMember->id,
        ])->assertCreated();
        $this->assertSame($convId, $convResp2->json('data.id'));

        // Send message with Idempotency-Key -> duplicate submission returns existing message
        $msg1Resp = $this->withHeaders(array_merge($headers, ['Idempotency-Key' => 'idem-msg-001']))
            ->postJson("/api/v1/conversations/{$convId}/messages", [
                'body' => 'Hey Bob, here are the database normalization notes!',
            ])->assertCreated();
        $msg1Id = (string) $msg1Resp->json('data.id');

        Event::assertDispatched(MessageSent::class, fn (MessageSent $e): bool => $e->message->id === $msg1Id);
        Queue::assertPushedOn('notifications', DispatchMessageNotificationsJob::class);

        $dupResp = $this->withHeaders(array_merge($headers, ['Idempotency-Key' => 'idem-msg-001']))
            ->postJson("/api/v1/conversations/{$convId}/messages", [
                'body' => 'Hey Bob, here are the database normalization notes!',
            ])->assertOk();
        $this->assertSame($msg1Id, $dupResp->json('data.id'));
        $this->assertDatabaseCount('messages', 1);

        // Send PDF & voice attachments privately
        $this->flushHeaders();
        $pdf = UploadedFile::fake()->create('slides.pdf', 300, 'application/pdf');
        $pdfMsg = $this->withHeaders(array_merge($headers, ['Accept' => 'application/json']))
            ->post("/api/v1/conversations/{$convId}/messages", [
                'body' => 'Lecture 4 PDF',
                'attachments' => [$pdf],
            ])->assertCreated();
        $pdfFileId = (string) $pdfMsg->json('data.attachments.0.file_object_id');
        $this->assertSame('pdf', $pdfMsg->json('data.message_type'));

        // Voice message with duration metadata
        $voice = UploadedFile::fake()->create('voice-note.ogg', 150, 'audio/ogg');
        $voiceMsg = $this->withHeaders(array_merge($headers, ['Accept' => 'application/json']))
            ->post("/api/v1/conversations/{$convId}/messages", [
                'message_type' => 'voice',
                'metadata_json' => ['duration_seconds' => 14.5],
                'attachments' => [$voice],
            ])->assertCreated();
        $this->assertSame('voice', $voiceMsg->json('data.message_type'));

        // Reject disallowed executable file type
        $exe = UploadedFile::fake()->create('malware.exe', 50, 'application/x-msdownload');
        $this->withHeaders(array_merge($headers, ['Accept' => 'application/json']))
            ->post("/api/v1/conversations/{$convId}/messages", [
                'attachments' => [$exe],
            ])->assertStatus(422);

        // Outsider MUST be forbidden from reading messages or downloading attachments
        Sanctum::actingAs($this->outsider);
        $this->withHeaders($headers)->getJson("/api/v1/conversations/{$convId}/messages")->assertForbidden();
        $this->withHeaders($headers)->get("/api/v1/conversations/{$convId}/attachments/{$pdfFileId}", ['Accept' => 'application/json'])->assertForbidden();

        // Bob reads conversation, sees unread_count == 3, downloads PDF, reacts, replies, and marks read
        Sanctum::actingAs($this->bob);
        $this->withHeaders($headers)->getJson('/api/v1/conversations')
            ->assertOk()
            ->assertJsonPath('data.0.unread_count', 3);

        $this->withHeaders($headers)->get("/api/v1/conversations/{$convId}/attachments/{$pdfFileId}")
            ->assertOk();

        // Bob CANNOT edit or delete Alice's message
        $this->withHeaders($headers)->patchJson("/api/v1/conversations/{$convId}/messages/{$msg1Id}", [
            'body' => 'Tampered by Bob',
        ])->assertForbidden();
        $this->withHeaders($headers)->deleteJson("/api/v1/conversations/{$convId}/messages/{$msg1Id}")
            ->assertForbidden();

        // Bob replies to Alice's message, reacts, pins, searches, and marks as read
        $replyResp = $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/messages", [
            'body' => 'Thanks Alice! Reviewing the normalization diagram now.',
            'reply_to_message_id' => $msg1Id,
        ])->assertCreated();
        $replyId = (string) $replyResp->json('data.id');

        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/messages/{$msg1Id}/reactions", [
            'emoji' => '👍',
        ])->assertCreated();

        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/messages/{$msg1Id}/pin")
            ->assertOk()
            ->assertJsonPath('data.is_pinned', true);

        $this->withHeaders($headers)->getJson("/api/v1/conversations/{$convId}/pinned-messages")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->withHeaders($headers)->getJson("/api/v1/conversations/{$convId}/messages/search?q=normalization")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->withHeaders($headers)->postJson("/api/v1/conversations/{$convId}/read", [
            'message_id' => $replyId,
        ])->assertOk()
            ->assertJsonPath('data.unread_count', 0);

        Event::assertDispatched(MessageRead::class);

        // Cursor pagination across 4 messages (per_page = 2 -> page 1 has next_cursor, page 2 returns remaining 2)
        $page1 = $this->withHeaders($headers)->getJson("/api/v1/conversations/{$convId}/messages?per_page=2")
            ->assertOk()
            ->assertJsonPath('pagination.type', 'cursor')
            ->assertJsonCount(2, 'data');

        $nextCursor = (string) $page1->json('pagination.next_cursor');
        $this->assertNotEmpty($nextCursor);

        $this->withHeaders($headers)->getJson("/api/v1/conversations/{$convId}/messages?per_page=2&cursor={$nextCursor}")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Alice edits her own message (edit history saved) & deletes it
        Sanctum::actingAs($this->alice);
        $this->withHeaders($headers)->patchJson("/api/v1/conversations/{$convId}/messages/{$msg1Id}", [
            'body' => 'Hey Bob, updated normalization notes!',
        ])->assertOk()
            ->assertJsonPath('data.body', 'Hey Bob, updated normalization notes!');

        $this->assertDatabaseHas('message_edits', [
            'message_id' => $msg1Id,
            'previous_body' => 'Hey Bob, here are the database normalization notes!',
        ]);

        $this->withHeaders($headers)->deleteJson("/api/v1/conversations/{$convId}/messages/{$msg1Id}")
            ->assertOk();
        $this->assertSoftDeleted('messages', ['id' => $msg1Id]);
    }
}
