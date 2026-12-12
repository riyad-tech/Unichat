<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Modules\Files\Models\FileObject;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageAttachment;
use App\Modules\Messaging\Models\MessageEdit;
use App\Modules\Messaging\Models\MessageReaction;
use App\Modules\Messaging\Models\MessageReadReceipt;
use App\Modules\Universities\Models\University;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class GroupAndMessagingConstraintsTest extends TestCase
{
    use RefreshDatabase;

    private Role $studentRole;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);
        $this->studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();
    }

    public function test_duplicate_group_membership_is_prevented_by_unique_constraint(): void
    {
        $univ = University::factory()->create();
        $member = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $group = Group::factory()->create([
            'university_id' => $univ->id,
            'created_by_membership_id' => $member->id,
        ]);

        GroupMembership::create([
            'university_id' => $univ->id,
            'group_id' => $group->id,
            'membership_id' => $member->id,
            'role' => 'member',
            'status' => 'active',
        ]);

        $this->expectException(QueryException::class);

        GroupMembership::create([
            'university_id' => $univ->id,
            'group_id' => $group->id,
            'membership_id' => $member->id,
            'role' => 'member',
            'status' => 'active',
        ]);
    }

    public function test_cross_university_member_cannot_join_another_university_group(): void
    {
        $univA = University::factory()->create();
        $univB = University::factory()->create();

        $ownerA = UniversityMembership::factory()->create([
            'university_id' => $univA->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $outsiderB = UniversityMembership::factory()->create([
            'university_id' => $univB->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $groupA = Group::factory()->create([
            'university_id' => $univA->id,
            'created_by_membership_id' => $ownerA->id,
        ]);

        $this->expectException(QueryException::class);

        GroupMembership::create([
            'university_id' => $univA->id,
            'group_id' => $groupA->id,
            'membership_id' => $outsiderB->id,
            'role' => 'member',
            'status' => 'active',
        ]);
    }

    public function test_direct_conversation_pair_hash_prevents_duplicate_personal_chats(): void
    {
        $univ = University::factory()->create();
        $memberA = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $memberB = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);

        $hash1 = Conversation::directPairHash($memberA->id, $memberB->id);
        $hash2 = Conversation::directPairHash($memberB->id, $memberA->id);

        $this->assertSame($hash1, $hash2);

        Conversation::create([
            'university_id' => $univ->id,
            'type' => 'direct',
            'direct_pair_hash' => $hash1,
            'created_by_membership_id' => $memberA->id,
        ]);

        $this->expectException(QueryException::class);

        Conversation::create([
            'university_id' => $univ->id,
            'type' => 'direct',
            'direct_pair_hash' => $hash2,
            'created_by_membership_id' => $memberB->id,
        ]);
    }

    public function test_messaging_relations_and_cascade_prevent_orphans(): void
    {
        $univ = University::factory()->create();
        $sender = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $reader = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);

        $conversation = Conversation::create([
            'university_id' => $univ->id,
            'type' => 'direct',
            'direct_pair_hash' => Conversation::directPairHash($sender->id, $reader->id),
            'created_by_membership_id' => $sender->id,
        ]);

        $file = FileObject::factory()->create([
            'university_id' => $univ->id,
            'uploaded_by_user_id' => $sender->user_id,
        ]);

        $msg = Message::create([
            'university_id' => $univ->id,
            'conversation_id' => $conversation->id,
            'sender_membership_id' => $sender->id,
            'message_type' => 'text',
            'body' => 'Original text',
            'idempotency_key' => 'idem-001',
        ]);

        $reply = Message::create([
            'university_id' => $univ->id,
            'conversation_id' => $conversation->id,
            'sender_membership_id' => $reader->id,
            'reply_to_message_id' => $msg->id,
            'message_type' => 'text',
            'body' => 'Reply text',
        ]);

        MessageEdit::create([
            'university_id' => $univ->id,
            'message_id' => $msg->id,
            'edited_by_membership_id' => $sender->id,
            'previous_body' => 'Original text',
            'new_body' => 'Edited text',
            'edited_at' => now()->utc(),
        ]);

        MessageReaction::create([
            'university_id' => $univ->id,
            'message_id' => $msg->id,
            'membership_id' => $reader->id,
            'emoji' => '🔥',
            'created_at' => now()->utc(),
        ]);

        MessageAttachment::create([
            'university_id' => $univ->id,
            'message_id' => $msg->id,
            'file_object_id' => $file->id,
        ]);

        MessageReadReceipt::create([
            'university_id' => $univ->id,
            'message_id' => $msg->id,
            'membership_id' => $reader->id,
            'read_at' => now()->utc(),
        ]);

        $this->assertSame($msg->id, $reply->replyTo?->id);
        $this->assertSame(1, $msg->edits()->count());
        $this->assertSame(1, $msg->reactions()->count());
        $this->assertSame(1, $msg->attachments()->count());
        $this->assertSame(1, $msg->readReceipts()->count());

        // Force delete child reply then conversation to verify zero orphaned reactions/receipts
        $reply->forceDelete();
        $conversation->forceDelete();

        $this->assertDatabaseCount('messages', 0);
        $this->assertDatabaseCount('message_edits', 0);
        $this->assertDatabaseCount('message_reactions', 0);
        $this->assertDatabaseCount('message_read_receipts', 0);
    }
}
