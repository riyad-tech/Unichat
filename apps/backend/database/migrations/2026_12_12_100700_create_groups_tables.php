<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('groups', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->string('type', 40);
            $table->string('name', 160);
            $table->string('slug', 120)->nullable();
            $table->text('description')->nullable();
            $table->foreignUlid('avatar_file_id')->nullable()->constrained('file_objects')->nullOnDelete();
            $table->ulid('department_id')->nullable();
            $table->ulid('course_offering_id')->nullable();
            $table->ulid('created_by_membership_id');
            $table->string('join_policy', 40)->default('invite_only');
            $table->boolean('is_read_only')->default(false);
            $table->boolean('is_private')->default(true);
            $table->boolean('is_archived')->default(false);
            $table->unsignedInteger('member_count')->default(0);
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_groups_univ_id');
            $table->unique(['university_id', 'slug'], 'uq_groups_univ_slug');
            $table->index(['university_id', 'type', 'is_archived'], 'idx_groups_univ_type');
            $table->index(['university_id', 'last_message_at'], 'idx_groups_univ_activity');

            $table->foreign(['university_id', 'department_id'], 'fk_groups_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'course_offering_id'], 'fk_groups_offering')
                ->references(['university_id', 'id'])
                ->on('course_offerings')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'created_by_membership_id'], 'fk_groups_creator')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('group_memberships', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('group_id');
            $table->ulid('membership_id');
            $table->string('role', 30)->default('member');
            $table->string('status', 30)->default('active');
            $table->boolean('is_muted')->default(false);
            $table->timestamp('muted_until')->nullable();
            $table->timestamp('joined_at')->nullable();
            $table->timestamp('left_at')->nullable();
            $table->timestamps();

            // Critical Requirement: Prevent duplicate group memberships
            $table->unique(['university_id', 'group_id', 'membership_id'], 'uq_group_memberships_unique');
            $table->index(['university_id', 'membership_id', 'status'], 'idx_group_memberships_member');

            $table->foreign(['university_id', 'group_id'], 'fk_group_memberships_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_group_memberships_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });

        Schema::create('group_invitations', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('group_id');
            $table->ulid('invited_by_membership_id');
            $table->ulid('invitee_membership_id')->nullable();
            $table->char('invite_token', 64)->nullable()->unique();
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('use_count')->default(0);
            $table->string('status', 30)->default('pending');
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('responded_at')->nullable();
            $table->timestamps();

            $table->index(['university_id', 'group_id', 'status'], 'idx_group_invites_group_status');
            $table->index(['university_id', 'invitee_membership_id', 'status'], 'idx_group_invites_invitee');

            $table->foreign(['university_id', 'group_id'], 'fk_group_invites_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'invited_by_membership_id'], 'fk_group_invites_inviter')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'invitee_membership_id'], 'fk_group_invites_invitee')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });

        Schema::create('group_join_requests', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('group_id');
            $table->ulid('requester_membership_id');
            $table->text('message')->nullable();
            $table->string('status', 30)->default('pending');
            $table->ulid('reviewed_by_membership_id')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_notes')->nullable();
            $table->timestamps();

            $table->index(['university_id', 'group_id', 'status'], 'idx_group_join_req_group_status');
            $table->index(['university_id', 'group_id', 'requester_membership_id', 'status'], 'idx_group_join_req_lookup');

            $table->foreign(['university_id', 'group_id'], 'fk_group_join_req_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'requester_membership_id'], 'fk_group_join_req_requester')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'reviewed_by_membership_id'], 'fk_group_join_req_reviewer')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('group_join_requests');
        Schema::dropIfExists('group_invitations');
        Schema::dropIfExists('group_memberships');
        Schema::dropIfExists('groups');
    }
};
