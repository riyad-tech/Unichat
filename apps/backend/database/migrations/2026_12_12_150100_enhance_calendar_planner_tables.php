<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Prevent duplicate calendar events when a notice or task is edited
        Schema::table('academic_calendar_events', function (Blueprint $table) {
            $table->unique(
                ['university_id', 'source_type', 'source_id'],
                'uq_cal_events_univ_source',
            );
        });

        Schema::table('personal_events', function (Blueprint $table) {
            $table->boolean('is_completed')->default(false)->after('color_hex');
            $table->timestamp('completed_at')->nullable()->after('is_completed');
            $table->boolean('is_saved')->default(false)->after('completed_at');
            $table->timestamp('saved_at')->nullable()->after('is_saved');
        });

        Schema::create('calendar_event_user_states', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('calendar_event_id');
            $table->ulid('membership_id');
            $table->boolean('is_completed')->default(false);
            $table->timestamp('completed_at')->nullable();
            $table->boolean('is_saved')->default(false);
            $table->timestamp('saved_at')->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'calendar_event_id', 'membership_id'], 'uq_cal_user_states_unique');
            $table->index(['university_id', 'membership_id', 'is_saved'], 'idx_cal_user_states_saved');
            $table->index(['university_id', 'membership_id', 'is_completed'], 'idx_cal_user_states_completed');

            $table->foreign(['university_id', 'calendar_event_id'], 'fk_cal_user_states_event')
                ->references(['university_id', 'id'])
                ->on('academic_calendar_events')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_cal_user_states_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });

        Schema::create('calendar_reminder_preferences', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->json('default_offsets_minutes'); // e.g. [1440, 180, 30, 0]
            $table->string('default_channel', 20)->default('push'); // push | in_app | email
            $table->boolean('reminders_enabled')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calendar_reminder_preferences');
        Schema::dropIfExists('calendar_event_user_states');

        Schema::table('personal_events', function (Blueprint $table) {
            $table->dropColumn(['is_completed', 'completed_at', 'is_saved', 'saved_at']);
        });

        Schema::table('academic_calendar_events', function (Blueprint $table) {
            $table->dropUnique('uq_cal_events_univ_source');
        });
    }
};
