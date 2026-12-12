<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_presences', function (Blueprint $table) {
            $table->foreignUlid('user_id')->primary()->constrained('users')->cascadeOnDelete();
            $table->timestamp('last_seen_at')->nullable()->index();
            $table->string('last_seen_visibility', 24)->default('university'); // everyone | university | nobody
            $table->string('availability_status', 24)->default('available'); // available | in_class | office_hours | busy
            $table->string('email_visibility', 24)->default('university'); // university | enrolled_students | hidden
            $table->timestamps();
        });

        Schema::create('presence_connections', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('membership_id');
            $table->string('connection_id', 100);
            $table->string('device_id', 100);
            $table->string('device_label', 120)->nullable();
            $table->string('state', 20)->default('online'); // online | away
            $table->timestamp('connected_at');
            $table->timestamp('last_seen_at');
            $table->timestamp('expires_at');
            $table->timestamps();

            $table->unique(['user_id', 'connection_id'], 'uq_presence_conn_user_conn');
            $table->index(['user_id', 'expires_at'], 'idx_presence_conn_user_exp');
            $table->index(['university_id', 'membership_id', 'expires_at'], 'idx_presence_conn_member_exp');
            $table->index(['expires_at'], 'idx_presence_conn_expires');

            $table->foreign(['university_id', 'membership_id'], 'fk_presence_conn_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });

        Schema::create('user_blocks', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('blocker_membership_id');
            $table->ulid('blocked_membership_id');
            $table->string('reason', 300)->nullable();
            $table->timestamp('created_at')->nullable();

            $table->unique(
                ['university_id', 'blocker_membership_id', 'blocked_membership_id'],
                'uq_user_blocks_unique',
            );
            $table->index(['university_id', 'blocked_membership_id'], 'idx_user_blocks_blocked');

            $table->foreign(['university_id', 'blocker_membership_id'], 'fk_user_blocks_blocker')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'blocked_membership_id'], 'fk_user_blocks_blocked')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_blocks');
        Schema::dropIfExists('presence_connections');
        Schema::dropIfExists('user_presences');
    }
};
