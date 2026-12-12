<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conversations', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->string('type', 20); // direct | group
            $table->ulid('group_id')->nullable();
            $table->char('direct_pair_hash', 64)->nullable();
            $table->ulid('created_by_membership_id');
            $table->ulid('last_message_id')->nullable()->index();
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_conversations_univ_id');
            $table->unique(['university_id', 'group_id'], 'uq_conversations_univ_group');
            $table->unique(['university_id', 'direct_pair_hash'], 'uq_conversations_direct_pair');
            $table->index(['university_id', 'last_message_at'], 'idx_conversations_activity');

            $table->foreign(['university_id', 'group_id'], 'fk_conversations_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'created_by_membership_id'], 'fk_conversations_creator')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('conversation_participants', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('conversation_id');
            $table->ulid('membership_id');
            $table->boolean('is_muted')->default(false);
            $table->timestamp('muted_until')->nullable();
            $table->boolean('is_pinned')->default(false);
            $table->boolean('is_archived')->default(false);
            $table->ulid('last_read_message_id')->nullable();
            $table->timestamp('last_read_at')->nullable();
            $table->unsignedInteger('unread_count')->default(0);
            $table->timestamp('joined_at')->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'conversation_id', 'membership_id'], 'uq_conv_participants_unique');
            $table->index(['university_id', 'membership_id', 'is_archived'], 'idx_conv_participants_inbox');

            $table->foreign(['university_id', 'conversation_id'], 'fk_conv_participants_conv')
                ->references(['university_id', 'id'])
                ->on('conversations')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_conv_participants_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });

        Schema::create('messages', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('conversation_id');
            $table->ulid('sender_membership_id');
            $table->ulid('reply_to_message_id')->nullable();
            $table->string('message_type', 40)->default('text');
            $table->text('body')->nullable();
            $table->json('metadata_json')->nullable();
            $table->string('idempotency_key', 64)->nullable();
            $table->boolean('is_pinned')->default(false);
            $table->timestamp('edited_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_messages_univ_id');
            $table->unique(
                ['university_id', 'conversation_id', 'sender_membership_id', 'idempotency_key'],
                'uq_messages_idempotency',
            );
            $table->index(['university_id', 'conversation_id', 'id'], 'idx_messages_stream');
            $table->index(['university_id', 'conversation_id', 'is_pinned'], 'idx_messages_pinned');

            $table->foreign(['university_id', 'conversation_id'], 'fk_messages_conv')
                ->references(['university_id', 'id'])
                ->on('conversations')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'sender_membership_id'], 'fk_messages_sender')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'reply_to_message_id'], 'fk_messages_reply')
                ->references(['university_id', 'id'])
                ->on('messages')
                ->restrictOnDelete();
        });

        Schema::create('message_edits', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('message_id');
            $table->ulid('edited_by_membership_id');
            $table->text('previous_body')->nullable();
            $table->text('new_body')->nullable();
            $table->timestamp('edited_at');

            $table->index(['university_id', 'message_id', 'edited_at'], 'idx_message_edits_history');

            $table->foreign(['university_id', 'message_id'], 'fk_message_edits_msg')
                ->references(['university_id', 'id'])
                ->on('messages')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'edited_by_membership_id'], 'fk_message_edits_editor')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('message_reactions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('message_id');
            $table->ulid('membership_id');
            $table->string('emoji', 16);
            $table->timestamp('created_at')->nullable();

            $table->unique(['university_id', 'message_id', 'membership_id', 'emoji'], 'uq_message_reactions_unique');
            $table->index(['university_id', 'message_id'], 'idx_message_reactions_msg');

            $table->foreign(['university_id', 'message_id'], 'fk_message_reactions_msg')
                ->references(['university_id', 'id'])
                ->on('messages')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_message_reactions_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });

        Schema::create('message_attachments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('message_id');
            $table->foreignUlid('file_object_id')->constrained('file_objects')->restrictOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->string('caption', 500)->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'message_id', 'file_object_id'], 'uq_message_attachments_unique');
            $table->foreign(['university_id', 'message_id'], 'fk_message_attachments_msg')
                ->references(['university_id', 'id'])
                ->on('messages')
                ->cascadeOnDelete();
        });

        Schema::create('message_read_receipts', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('message_id');
            $table->ulid('membership_id');
            $table->timestamp('read_at');

            $table->unique(['university_id', 'message_id', 'membership_id'], 'uq_message_reads_unique');
            $table->index(['university_id', 'membership_id', 'read_at'], 'idx_message_reads_member');

            $table->foreign(['university_id', 'message_id'], 'fk_message_reads_msg')
                ->references(['university_id', 'id'])
                ->on('messages')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_message_reads_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('message_read_receipts');
        Schema::dropIfExists('message_attachments');
        Schema::dropIfExists('message_reactions');
        Schema::dropIfExists('message_edits');

        if (Schema::hasTable('messages')) {
            DB::table('messages')->update(['reply_to_message_id' => null]);
        }

        Schema::dropIfExists('messages');
        Schema::dropIfExists('conversation_participants');
        Schema::dropIfExists('conversations');
    }
};
