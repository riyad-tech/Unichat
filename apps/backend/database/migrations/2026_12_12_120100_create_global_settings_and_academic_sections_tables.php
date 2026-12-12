<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('global_settings', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('key', 100)->unique();
            $table->string('group', 60)->default('general')->index();
            $table->json('value_json')->nullable();
            $table->string('description', 255)->nullable();
            $table->foreignUlid('updated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('academic_sections', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('department_id');
            $table->ulid('program_id');
            $table->ulid('semester_id');
            $table->string('batch_code', 32);
            $table->string('code', 32);
            $table->ulid('advisor_membership_id')->nullable();
            $table->unsignedSmallInteger('max_capacity')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['university_id', 'program_id', 'semester_id', 'batch_code', 'code'],
                'uq_academic_sections_unique',
            );
            $table->unique(['university_id', 'id'], 'uq_academic_sections_univ_id');
            $table->index(['university_id', 'semester_id', 'is_active'], 'idx_academic_sections_sem');

            $table->foreign(['university_id', 'department_id'], 'fk_academic_sections_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'program_id'], 'fk_academic_sections_program')
                ->references(['university_id', 'id'])
                ->on('academic_programs')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'semester_id'], 'fk_academic_sections_semester')
                ->references(['university_id', 'id'])
                ->on('semesters')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'advisor_membership_id'], 'fk_academic_sections_advisor')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::table('courses', function (Blueprint $table) {
            $table->ulid('program_id')->nullable()->after('department_id');
            $table->index(['university_id', 'program_id'], 'idx_courses_univ_program');
        });

        Schema::table('course_offerings', function (Blueprint $table) {
            $table->ulid('academic_section_id')->nullable()->after('semester_id');
            $table->index(['university_id', 'academic_section_id'], 'idx_offerings_univ_section');
        });
    }

    public function down(): void
    {
        Schema::table('course_offerings', function (Blueprint $table) {
            $table->dropIndex('idx_offerings_univ_section');
            $table->dropColumn('academic_section_id');
        });

        Schema::table('courses', function (Blueprint $table) {
            $table->dropIndex('idx_courses_univ_program');
            $table->dropColumn('program_id');
        });

        Schema::dropIfExists('academic_sections');
        Schema::dropIfExists('global_settings');
    }
};
