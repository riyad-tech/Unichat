<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_routines', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('semester_id');
            $table->ulid('department_id')->nullable();
            $table->string('title', 180);
            $table->text('description')->nullable();
            $table->string('status', 24)->default('draft'); // draft | published | archived
            $table->timestamp('published_at')->nullable();
            $table->foreignUlid('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('updated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_academic_routines_univ_id');
            $table->index(['university_id', 'semester_id', 'status'], 'idx_academic_routines_sem_status');

            $table->foreign(['university_id', 'semester_id'], 'fk_academic_routines_semester')
                ->references(['university_id', 'id'])
                ->on('semesters')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'department_id'], 'fk_academic_routines_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
        });

        Schema::create('routine_entries', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('academic_routine_id');
            $table->ulid('semester_id');
            $table->ulid('course_offering_id');
            $table->ulid('course_id');
            $table->ulid('teacher_membership_id');
            $table->string('section_code', 32);
            $table->string('day_of_week', 16); // monday .. sunday
            $table->string('start_time', 8); // HH:MM
            $table->string('end_time', 8); // HH:MM
            $table->string('room_number', 60);
            $table->string('building', 100)->nullable();
            $table->string('entry_type', 24)->default('lecture'); // lecture | lab | tutorial | seminar
            $table->string('notes', 500)->nullable();
            $table->string('conflict_override_reason', 300)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_routine_entries_univ_id');
            $table->index(['university_id', 'academic_routine_id', 'day_of_week'], 'idx_routine_entries_routine_day');
            $table->index(['university_id', 'semester_id', 'day_of_week', 'start_time'], 'idx_routine_entries_sem_day');
            $table->index(['university_id', 'teacher_membership_id', 'day_of_week'], 'idx_routine_entries_teacher_day');
            $table->index(['university_id', 'room_number', 'day_of_week'], 'idx_routine_entries_room_day');
            $table->index(['university_id', 'course_offering_id'], 'idx_routine_entries_offering');

            $table->foreign(['university_id', 'academic_routine_id'], 'fk_routine_entries_routine')
                ->references(['university_id', 'id'])
                ->on('academic_routines')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'semester_id'], 'fk_routine_entries_semester')
                ->references(['university_id', 'id'])
                ->on('semesters')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'course_offering_id'], 'fk_routine_entries_offering')
                ->references(['university_id', 'id'])
                ->on('course_offerings')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'course_id'], 'fk_routine_entries_course')
                ->references(['university_id', 'id'])
                ->on('courses')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'teacher_membership_id'], 'fk_routine_entries_teacher')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('routine_entries');
        Schema::dropIfExists('academic_routines');
    }
};
