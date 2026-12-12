<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_notifications', function (Blueprint $table) {
            $table->string('notification_type', 60)->default('university_announcement')->after('category');
            $table->string('idempotency_key', 128)->nullable()->unique()->after('action_url');

            $table->index(['user_id', 'notification_type', 'created_at'], 'idx_user_notifs_type');
        });

        Schema::create('notification_delivery_logs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_notification_id')->constrained('user_notifications')->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->string('channel', 20); // in_app | android_push | ios_push | web_push | email
            $table->foreignUlid('push_device_id')->nullable()->constrained('push_devices')->nullOnDelete();
            $table->string('idempotency_key', 160)->unique();
            $table->string('status', 20)->default('queued'); // queued | retrying | sent | failed | skipped
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->string('provider_message_id', 255)->nullable();
            $table->text('error_message')->nullable();
            $table->json('payload_json')->nullable();
            $table->timestamp('last_attempted_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'attempts', 'updated_at'], 'idx_notif_deliveries_retry');
            $table->index(['user_id', 'channel', 'created_at'], 'idx_notif_deliveries_user');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_delivery_logs');

        Schema::table('user_notifications', function (Blueprint $table) {
            $table->dropIndex('idx_user_notifs_type');
            $table->dropUnique(['idempotency_key']);
            $table->dropColumn(['notification_type', 'idempotency_key']);
        });
    }
};
