<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_notifications', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->ulid('membership_id')->nullable();
            $table->string('category', 40); // message | notice | assessment | calendar | reminder | moderation | system
            $table->string('title', 200);
            $table->text('body');
            $table->json('data_json')->nullable();
            $table->string('action_url', 500)->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'read_at', 'created_at'], 'idx_user_notifs_inbox');
            $table->index(['university_id', 'user_id', 'created_at'], 'idx_user_notifs_univ');
        });

        Schema::create('notification_preferences', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->string('scope_key', 32)->default('global');
            $table->string('category', 40);
            $table->boolean('in_app_enabled')->default(true);
            $table->boolean('push_enabled')->default(true);
            $table->boolean('email_enabled')->default(false);
            $table->time('quiet_hours_start')->nullable();
            $table->time('quiet_hours_end')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'scope_key', 'category'], 'uq_notif_prefs_unique');
        });

        Schema::create('push_devices', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('personal_access_token_id')
                ->nullable()
                ->constrained('personal_access_tokens')
                ->nullOnDelete();
            $table->string('platform', 20); // android | ios | web
            $table->string('device_name', 120)->nullable();
            $table->string('device_identifier', 128)->nullable();
            $table->string('fcm_token', 512)->unique();
            $table->string('app_version', 32)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'is_active'], 'idx_push_devices_user_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('push_devices');
        Schema::dropIfExists('notification_preferences');
        Schema::dropIfExists('user_notifications');
    }
};
