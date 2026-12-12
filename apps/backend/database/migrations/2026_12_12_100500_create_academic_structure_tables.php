<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('academic_years', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->string('code', 32);
            $table->string('name', 120);
            $table->date('starts_on');
            $table->date('ends_on');
            $table->boolean('is_current')->default(false);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'code'], 'uq_academic_years_univ_code');
            $table->unique(['university_id', 'id'], 'uq_academic_years_univ_id');
            $table->index(['university_id', 'is_current'], 'idx_academic_years_current');
        });

        Schema::create('semesters', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('academic_year_id');
            $table->string('code', 40);
            $table->string('name', 120);
            $table->unsignedTinyInteger('term_order')->default(1);
            $table->date('starts_on');
            $table->date('ends_on');
            $table->boolean('is_current')->default(false);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'code'], 'uq_semesters_univ_code');
            $table->unique(['university_id', 'id'], 'uq_semesters_univ_id');
            $table->index(['university_id', 'is_current'], 'idx_semesters_current');

            $table->foreign(['university_id', 'academic_year_id'], 'fk_semesters_academic_year')
                ->references(['university_id', 'id'])
                ->on('academic_years')
                ->restrictOnDelete();
        });

        Schema::create('courses', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('department_id');
            $table->string('code', 32);
            $table->string('title', 200);
            $table->decimal('credits', 3, 1)->default(3.0);
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'code'], 'uq_courses_univ_code');
            $table->unique(['university_id', 'id'], 'uq_courses_univ_id');
            $table->index(['university_id', 'department_id'], 'idx_courses_univ_dept');

            $table->foreign(['university_id', 'department_id'], 'fk_courses_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
        });

        Schema::create('course_offerings', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('course_id');
            $table->ulid('semester_id');
            $table->string('section_code', 32);
            $table->string('batch_code', 32)->nullable();
            $table->ulid('lead_teacher_membership_id')->nullable();
            $table->string('room_code', 60)->nullable();
            $table->json('schedule_json')->nullable();
            $table->unsignedSmallInteger('max_students')->nullable();
            $table->string('status', 30)->default('active');
            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['university_id', 'course_id', 'semester_id', 'section_code'],
                'uq_offerings_course_sem_sec',
            );
            $table->unique(['university_id', 'id'], 'uq_offerings_univ_id');
            $table->index(['university_id', 'semester_id', 'status'], 'idx_offerings_sem_status');

            $table->foreign(['university_id', 'course_id'], 'fk_offerings_course')
                ->references(['university_id', 'id'])
                ->on('courses')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'semester_id'], 'fk_offerings_semester')
                ->references(['university_id', 'id'])
                ->on('semesters')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'lead_teacher_membership_id'], 'fk_offerings_teacher')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('course_enrollments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('course_offering_id');
            $table->ulid('membership_id');
            $table->string('enrollment_role', 30)->default('student');
            $table->string('status', 30)->default('enrolled');
            $table->timestamp('enrolled_at')->nullable();
            $table->timestamp('dropped_at')->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'course_offering_id', 'membership_id'], 'uq_enrollments_unique');
            $table->index(['university_id', 'membership_id', 'status'], 'idx_enrollments_member_status');

            $table->foreign(['university_id', 'course_offering_id'], 'fk_enrollments_offering')
                ->references(['university_id', 'id'])
                ->on('course_offerings')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'membership_id'], 'fk_enrollments_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('course_enrollments');
        Schema::dropIfExists('course_offerings');
        Schema::dropIfExists('courses');
        Schema::dropIfExists('semesters');
        Schema::dropIfExists('academic_years');
    }
};
