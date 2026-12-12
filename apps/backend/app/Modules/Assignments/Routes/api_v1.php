<?php

declare(strict_types=1);

use App\Modules\Assignments\Http\Controllers\Api\V1\TeacherAcademicController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'not_suspended', 'university.context'])->group(static function (): void {
    Route::prefix('teacher')->name('teacher.')->group(static function (): void {
        Route::get('/courses', [TeacherAcademicController::class, 'myCourses'])->name('courses.index');
        Route::get('/courses/{offeringId}/students', [TeacherAcademicController::class, 'courseStudents'])->name('courses.students');

        Route::get('/tasks', [TeacherAcademicController::class, 'indexTasks'])->name('tasks.index');
        Route::post('/tasks', [TeacherAcademicController::class, 'storeTask'])->name('tasks.store');
        Route::patch('/tasks/{taskId}', [TeacherAcademicController::class, 'updateTask'])->name('tasks.update');
        Route::delete('/tasks/{taskId}', [TeacherAcademicController::class, 'destroyTask'])->name('tasks.destroy');

        Route::get('/tasks/{taskId}/submissions', [TeacherAcademicController::class, 'listSubmissions'])->name('tasks.submissions');
        Route::patch('/submissions/{submissionId}/grade', [TeacherAcademicController::class, 'gradeSubmission'])->name('submissions.grade');
    });

    // Student academic tasks, submissions (text + private files), and authorized file downloads
    Route::get('/tasks', [TeacherAcademicController::class, 'studentTasks'])->name('tasks.student.index');
    Route::post('/tasks/{taskId}/submit', [TeacherAcademicController::class, 'submitTask'])->name('tasks.submit');
    Route::get('/submissions/{submissionId}/files/{fileObjectId}', [TeacherAcademicController::class, 'downloadSubmissionFile'])
        ->name('submissions.files.download');
});
