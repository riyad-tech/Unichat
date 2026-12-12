<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('faculties', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->string('code', 32);
            $table->string('name', 200);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'code'], 'uq_faculties_univ_code');
            $table->unique(['university_id', 'id'], 'uq_faculties_univ_id');
            $table->index(['university_id', 'is_active'], 'idx_faculties_univ_active');
        });

        Schema::create('departments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('faculty_id')->nullable();
            $table->string('code', 32);
            $table->string('name', 200);
            $table->string('short_name', 60)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'code'], 'uq_departments_univ_code');
            $table->unique(['university_id', 'id'], 'uq_departments_univ_id');
            $table->index(['university_id', 'is_active'], 'idx_departments_univ_active');
            $table->foreign(['university_id', 'faculty_id'], 'fk_departments_univ_faculty')
                ->references(['university_id', 'id'])
                ->on('faculties')
                ->restrictOnDelete();
        });

        Schema::create('academic_programs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('department_id');
            $table->string('code', 40);
            $table->string('name', 200);
            $table->string('degree_level', 40)->default('undergraduate');
            $table->unsignedTinyInteger('duration_years')->default(4);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'code'], 'uq_programs_univ_code');
            $table->unique(['university_id', 'id'], 'uq_programs_univ_id');
            $table->index(['university_id', 'department_id'], 'idx_programs_univ_dept');
            $table->foreign(['university_id', 'department_id'], 'fk_programs_univ_dept')
                ->references(['university_id', 'id'])
                ->on('departments')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_programs');
        Schema::dropIfExists('departments');
        Schema::dropIfExists('faculties');
    }
};
