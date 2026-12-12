<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Assignments, Quizzes, Presentations, Lab Reports, Projects
        Schema::create('academic_tasks', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('course_offering_id');
            $table->ulid('group_id')->nullable();
            $table->ulid('created_by_membership_id');
            $table->string('task_type', 30); // assignment | quiz | presentation | lab_report | project
            $table->string('title', 240);
            $table->longText('instructions')->nullable();
            $table->decimal('max_score', 6, 2)->nullable();
            $table->decimal('weight_percentage', 5, 2)->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamp('due_at');
            $table->boolean('late_submission_allowed')->default(false);
            $table->timestamp('late_cutoff_at')->nullable();
            $table->string('status', 20)->default('draft'); // draft | published | closed
            $table->json('metadata_json')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_tasks_univ_id');
            $table->index(['university_id', 'course_offering_id', 'due_at'], 'idx_tasks_offering_due');
            $table->index(['university_id', 'task_type', 'status'], 'idx_tasks_type_status');

            $table->foreign(['university_id', 'course_offering_id'], 'fk_tasks_offering')
                ->references(['university_id', 'id'])
                ->on('course_offerings')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'group_id'], 'fk_tasks_group')
                ->references(['university_id', 'id'])
                ->on('groups')
                ->restrictOnDelete();
            $table->foreign(['university_id', 'created_by_membership_id'], 'fk_tasks_creator')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('academic_task_attachments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('academic_task_id');
            $table->foreignUlid('file_object_id')->constrained('file_objects')->restrictOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['university_id', 'academic_task_id', 'file_object_id'], 'uq_task_attachments_unique');
            $table->foreign(['university_id', 'academic_task_id'], 'fk_task_attachments_task')
                ->references(['university_id', 'id'])
                ->on('academic_tasks')
                ->cascadeOnDelete();
        });

        Schema::create('task_submissions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('academic_task_id');
            $table->ulid('student_membership_id');
            $table->unsignedSmallInteger('attempt_number')->default(1);
            $table->longText('submission_text')->nullable();
            $table->string('status', 30)->default('draft'); // draft | submitted | late | graded | returned
            $table->timestamp('submitted_at')->nullable();
            $table->boolean('is_late')->default(false);
            $table->decimal('score', 6, 2)->nullable();
            $table->text('feedback')->nullable();
            $table->ulid('graded_by_membership_id')->nullable();
            $table->timestamp('graded_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['university_id', 'id'], 'uq_submissions_univ_id');
            $table->unique(
                ['university_id', 'academic_task_id', 'student_membership_id', 'attempt_number'],
                'uq_submissions_attempt',
            );
            $table->index(['university_id', 'academic_task_id', 'status'], 'idx_submissions_task_status');

            $table->foreign(['university_id', 'academic_task_id'], 'fk_submissions_task')
                ->references(['university_id', 'id'])
                ->on('academic_tasks')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'student_membership_id'], 'fk_submissions_student')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->cascadeOnDelete();
            $table->foreign(['university_id', 'graded_by_membership_id'], 'fk_submissions_grader')
                ->references(['university_id', 'id'])
                ->on('university_memberships')
                ->restrictOnDelete();
        });

        Schema::create('task_submission_files', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('university_id')->constrained('universities')->cascadeOnDelete();
            $table->ulid('task_submission_id');
            $table->foreignUlid('file_object_id')->constrained('file_objects')->restrictOnDelete();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['university_id', 'task_submission_id', 'file_object_id'], 'uq_submission_files_unique');
            $table->foreign(['university_id', 'task_submission_id'], 'fk_submission_files_sub')
                ->references(['university_id', 'id'])
                ->on('task_submissions')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_submission_files');
        Schema::dropIfExists('task_submissions');
        Schema::dropIfExists('academic_task_attachments');
        Schema::dropIfExists('academic_tasks');
    }
};
