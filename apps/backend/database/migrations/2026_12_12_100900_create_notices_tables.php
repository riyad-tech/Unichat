<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Canonical Academic Notice record (never duplicated per recipient)
        Schema::create('academic_notices', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('author_membership_id');
            $table->string('title', 240);
            $table->longText('body');
            $table->string('category', 40)->default('general');
            $table->string('priority', 20)->default('normal'); // normal | important | urgent
            $table->boolean('is_pinned')->default(false);
            $table->boolean('requires_acknowledgement')->default(false);
            $table->string('status', 20)->default('draft'); // draft | published | archived
            $table->timestamp('published_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_notices_univ_id');
            $table->index(['university_id', 'status', 'published_at'], 'idx_notices_feed');
            $table->index(['university_id', 'priority', 'is_pinned'], 'idx_notices_priority');

            $table->foreign(['university_id', 'author_membership_id'], 'fk_notices_author')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        // Targets one canonical notice to one or more groups within the same university
        Schema::create('notice_target_groups', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('notice_id');
            $table->ulid('group_id');
            $table->ulid('added_by_membership_id')->nullable();
            $table->timestamp('created_at')->nullable();

            $table->unique(['university_id', 'notice_id', 'group_id'], 'uq_notice_targets_unique');
            $table->index(['university_id', 'group_id'], 'idx_notice_targets_group');

            $table->foreign(['university_id', 'notice_id'], 'fk_notice_targets_notice')
                ->references(['university_id', 'id'])
                ->on('academic_notices')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'group_id'], 'fk_notice_targets_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'added_by_membership_id'], 'fk_notice_targets_adder')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('notice_attachments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('notice_id');
            $table->foreignUlid('file_object_id')->constrained('file_objects')->restrictOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['university_id', 'notice_id', 'file_object_id'], 'uq_notice_attachments_unique');
            $table->foreign(['university_id', 'notice_id'], 'fk_notice_attachments_notice')
                ->references(['university_id', 'id'])
                ->on('academic_notices')
                ->cascadeOnDelete();
        });

        // Separate per-user state table for read, saved, and acknowledged statuses
        Schema::create('notice_user_states', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('notice_id');
            $table->ulid('membership_id');
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->boolean('is_saved')->default(false);
            $table->timestamp('saved_at')->nullable();
            $table->boolean('is_acknowledged')->default(false);
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'notice_id', 'membership_id'], 'uq_notice_states_unique');
            $table->index(['university_id', 'membership_id', 'is_read'], 'idx_notice_states_unread');
            $table->index(['university_id', 'membership_id', 'is_saved'], 'idx_notice_states_saved');

            $table->foreign(['university_id', 'notice_id'], 'fk_notice_states_notice')
                ->references(['university_id', 'id'])
                ->on('academic_notices')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_notice_states_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notice_user_states');
        Schema::dropIfExists('notice_attachments');
        Schema::dropIfExists('notice_target_groups');
        Schema::dropIfExists('academic_notices');
    }
};
