<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_calendar_events', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->string('event_type', 40); // class_session | assignment_deadline | quiz | presentation | exam | holiday | semester_milestone | university_event
            $table->string('title', 240);
            $table->text('description')->nullable();
            $table->string('location', 160)->nullable();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at')->nullable();
            $table->boolean('is_all_day')->default(false);
            $table->ulid('department_id')->nullable();
            $table->ulid('course_offering_id')->nullable();
            $table->ulid('group_id')->nullable();
            $table->string('source_type', 60)->nullable();
            $table->ulid('source_id')->nullable();
            $table->ulid('created_by_membership_id')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_cal_events_univ_id');
            $table->index(['university_id', 'starts_at', 'ends_at'], 'idx_cal_events_range');
            $table->index(['university_id', 'source_type', 'source_id'], 'idx_cal_events_source');

            $table->foreign(['university_id', 'department_id'], 'fk_cal_events_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'course_offering_id'], 'fk_cal_events_offering')
                ->references(['university_id', 'id'])
                ->on('course_offerings')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'group_id'], 'fk_cal_events_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'created_by_membership_id'], 'fk_cal_events_creator')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('personal_events', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->nullOnDelete();
            $table->string('title', 240);
            $table->text('description')->nullable();
            $table->string('category', 30)->default('study'); // study | personal | deadline | meeting
            $table->timestamp('starts_at');
            $table->timestamp('ends_at')->nullable();
            $table->boolean('is_all_day')->default(false);
            $table->char('color_hex', 7)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['user_id', 'starts_at'], 'idx_personal_events_user_start');
            $table->index(['user_id', 'university_id'], 'idx_personal_events_user_univ');
        });

        Schema::create('reminders', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('university_id')->nullable()->constrained('universities')->cascadeOnDelete();
            $table->string('remindable_type', 60); // academic_calendar_event | personal_event | academic_task | academic_notice
            $table->ulid('remindable_id');
            $table->timestamp('remind_at');
            $table->unsignedInteger('offset_minutes')->nullable();
            $table->string('channel', 20)->default('push'); // push | in_app | email
            $table->string('status', 20)->default('pending'); // pending | sent | cancelled | failed
            $table->timestamp('sent_at')->nullable();
            $table->string('dedupe_key', 128)->unique();
            $table->timestamps();

            $table->index(['status', 'remind_at'], 'idx_reminders_dispatch');
            $table->index(['user_id', 'remind_at'], 'idx_reminders_user');
            $table->index(['remindable_type', 'remindable_id'], 'idx_reminders_target');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reminders');
        Schema::dropIfExists('personal_events');
        Schema::dropIfExists('academic_calendar_events');
    }
};
