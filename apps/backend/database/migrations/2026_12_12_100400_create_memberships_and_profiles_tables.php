<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('university_memberships', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('primary_role_id')->constrained('roles')->restrictOnDelete();
            $table->string('status', 40)->default('pending_verification');
            $table->string('institutional_email', 255)->nullable();
            $table->timestamp('joined_at')->nullable();
            $table->foreignUlid('verified_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'user_id'], 'uq_memberships_univ_user');
            $table->unique(['university_id', 'id'], 'uq_memberships_univ_id');
            $table->unique(['university_id', 'institutional_email'], 'uq_memberships_univ_email');
            $table->index(['university_id', 'status'], 'idx_memberships_univ_status');
            $table->index(['user_id', 'status'], 'idx_memberships_user_status');
        });

        Schema::create('membership_roles', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('membership_id');
            $table->foreignUlid('role_id')->constrained('roles')->restrictOnDelete();
            $table->ulid('department_id')->nullable();
            $table->foreignUlid('assigned_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('assigned_at')->nullable();
            $table->timestamps();

            $table->unique(['university_id', 'membership_id', 'role_id'], 'uq_membership_roles_unique');
            $table->foreign(['university_id', 'membership_id'], 'fk_membership_roles_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'department_id'], 'fk_membership_roles_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
        });

        Schema::create('student_profiles', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('membership_id');
            $table->string('student_id', 64);
            $table->ulid('department_id');
            $table->ulid('program_id')->nullable();
            $table->string('batch_code', 32)->nullable();
            $table->string('section_code', 32)->nullable();
            $table->unsignedSmallInteger('admission_year')->nullable();
            $table->unsignedTinyInteger('current_semester_number')->nullable();
            $table->string('academic_status', 30)->default('active');
            $table->json('metadata_json')->nullable();
            $table->timestamps();
            $table->softDeletes();

            // Critical Requirement: Student ID uniqueness strictly scoped per university
            $table->unique(['university_id', 'student_id'], 'uq_student_profiles_univ_student_id');
            $table->unique(['university_id', 'membership_id'], 'uq_student_profiles_univ_member');
            $table->index(['university_id', 'department_id', 'batch_code'], 'idx_student_profiles_cohort');

            $table->foreign(['university_id', 'membership_id'], 'fk_student_profiles_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'department_id'], 'fk_student_profiles_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'program_id'], 'fk_student_profiles_program')
                ->references(['university_id', 'id'])
                ->on('academic_programs')
                ->restrictOnDelete();
        });

        Schema::create('teacher_profiles', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('membership_id');
            $table->string('employee_id', 64);
            $table->ulid('department_id');
            $table->string('designation', 100);
            $table->string('office_room', 60)->nullable();
            $table->json('office_hours_json')->nullable();
            $table->string('specialization', 200)->nullable();
            $table->string('employment_type', 30)->default('full_time');
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'employee_id'], 'uq_teacher_profiles_univ_emp_id');
            $table->unique(['university_id', 'membership_id'], 'uq_teacher_profiles_univ_member');
            $table->index(['university_id', 'department_id'], 'idx_teacher_profiles_univ_dept');

            $table->foreign(['university_id', 'membership_id'], 'fk_teacher_profiles_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'department_id'], 'fk_teacher_profiles_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
        });

        Schema::create('verification_requests', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('membership_id');
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('requested_role_slug', 64);
            $table->string('submitted_student_id', 64)->nullable();
            $table->string('submitted_employee_id', 64)->nullable();
            $table->string('submitted_institutional_email', 255)->nullable();
            $table->ulid('evidence_file_id')->nullable()->index();
            $table->string('status', 30)->default('pending');
            $table->foreignUlid('reviewed_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_notes')->nullable();
            $table->timestamps();

            $table->index(['university_id', 'status', 'created_at'], 'idx_verifications_univ_status');
            $table->foreign(['university_id', 'membership_id'], 'fk_verifications_member')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('verification_requests');
        Schema::dropIfExists('teacher_profiles');
        Schema::dropIfExists('student_profiles');
        Schema::dropIfExists('membership_roles');
        Schema::dropIfExists('university_memberships');
    }
};
