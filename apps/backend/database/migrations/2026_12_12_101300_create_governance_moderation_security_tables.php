<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Append-only operational & compliance audit trail
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->nullOnDelete();
            $table->foreignUlid('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->ulid('actor_membership_id')->nullable();
            $table->string('action', 100);
            $table->string('auditable_type', 120)->nullable();
            $table->ulid('auditable_id')->nullable();
            $table->json('before_json')->nullable();
            $table->json('after_json')->nullable();
            $table->json('metadata_json')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 512)->nullable();
            $table->string('request_id', 64)->nullable()->index();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['university_id', 'created_at'], 'idx_audit_univ_time');
            $table->index(['actor_user_id', 'created_at'], 'idx_audit_actor_time');
            $table->index(['action', 'created_at'], 'idx_audit_action_time');
            $table->index(['auditable_type', 'auditable_id'], 'idx_audit_entity');
        });

        Schema::create('moderation_reports', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('reporter_membership_id');
            $table->string('target_type', 40); // message | notice | group | membership | file
            $table->ulid('target_id');
            $table->string('reason', 40); // spam | harassment | inappropriate | misinformation | impersonation | other
            $table->text('details')->nullable();
            $table->string('status', 30)->default('open'); // open | in_review | resolved | dismissed
            $table->ulid('assigned_to_membership_id')->nullable();
            $table->ulid('resolved_by_membership_id')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->text('resolution_notes')->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'id'], 'uq_mod_reports_univ_id');
            $table->index(['university_id', 'status', 'created_at'], 'idx_mod_reports_queue');
            $table->index(['university_id', 'target_type', 'target_id'], 'idx_mod_reports_target');

            $table->foreign(['university_id', 'reporter_membership_id'], 'fk_mod_reports_reporter')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'assigned_to_membership_id'], 'fk_mod_reports_assignee')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'resolved_by_membership_id'], 'fk_mod_reports_resolver')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('moderation_actions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('report_id')->nullable();
            $table->ulid('moderator_membership_id');
            $table->ulid('target_membership_id')->nullable();
            $table->string('action_type', 40); // warn | delete_message | mute_group | mute_university | suspend_membership | ban_group | restore | dismiss
            $table->text('reason');
            $table->unsignedInteger('duration_minutes')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->json('metadata_json')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['university_id', 'target_membership_id', 'created_at'], 'idx_mod_actions_target');
            $table->index(['university_id', 'action_type', 'expires_at'], 'idx_mod_actions_active');

            $table->foreign(['university_id', 'report_id'], 'fk_mod_actions_report')
                ->references(['university_id', 'id'])
                ->on('moderation_reports')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'moderator_membership_id'], 'fk_mod_actions_moderator')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'target_membership_id'], 'fk_mod_actions_target_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('security_login_logs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->nullOnDelete();
            $table->string('identifier_attempted', 255);
            $table->string('event_type', 40); // login_success | login_failed | logout | password_reset_requested | password_changed | token_revoked | lockout_triggered
            $table->boolean('succeeded')->default(false);
            $table->string('failure_reason', 100)->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 512)->nullable();
            $table->string('device_platform', 20)->nullable();
            $table->string('request_id', 64)->nullable()->index();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['identifier_attempted', 'created_at'], 'idx_sec_login_identifier');
            $table->index(['user_id', 'created_at'], 'idx_sec_login_user');
            $table->index(['ip_address', 'created_at'], 'idx_sec_login_ip');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('security_login_logs');
        Schema::dropIfExists('moderation_actions');
        Schema::dropIfExists('moderation_reports');
        Schema::dropIfExists('audit_logs');
    }
};
