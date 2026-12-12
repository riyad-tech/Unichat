<?php

declare(strict_types=1);

use App\Modules\Academic\Http\Controllers\Api\V1\AcademicTermController;
use App\Modules\Academic\Http\Controllers\Api\V1\CourseController;
use App\Modules\Academic\Http\Controllers\Api\V1\CourseOfferingController;
use App\Modules\Academic\Http\Controllers\Api\V1\SectionController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'not_suspended', 'university.context'])->group(static function (): void {
    // Academic Years
    Route::prefix('academic-years')->name('academic-years.')->group(static function (): void {
        Route::get('/', [AcademicTermController::class, 'indexYears'])->name('index');
        Route::post('/', [AcademicTermController::class, 'storeYear'])->name('store');
        Route::patch('/{academicYearId}', [AcademicTermController::class, 'updateYear'])->name('update');
        Route::delete('/{academicYearId}', [AcademicTermController::class, 'destroyYear'])->name('destroy');
    });

    // Semesters
    Route::prefix('semesters')->name('semesters.')->group(static function (): void {
        Route::get('/', [AcademicTermController::class, 'indexSemesters'])->name('index');
        Route::post('/', [AcademicTermController::class, 'storeSemester'])->name('store');
        Route::patch('/{semesterId}', [AcademicTermController::class, 'updateSemester'])->name('update');
        Route::delete('/{semesterId}', [AcademicTermController::class, 'destroySemester'])->name('destroy');
    });

    // Academic Sections
    Route::prefix('sections')->name('sections.')->group(static function (): void {
        Route::get('/', [SectionController::class, 'index'])->name('index');
        Route::post('/', [SectionController::class, 'store'])->name('store');
        Route::patch('/{sectionId}', [SectionController::class, 'update'])->name('update');
        Route::delete('/{sectionId}', [SectionController::class, 'destroy'])->name('destroy');
    });

    // Courses
    Route::prefix('courses')->name('courses.')->group(static function (): void {
        Route::get('/', [CourseController::class, 'index'])->name('index');
        Route::post('/', [CourseController::class, 'store'])->name('store');
        Route::get('/{courseId}', [CourseController::class, 'show'])->name('show');
        Route::patch('/{courseId}', [CourseController::class, 'update'])->name('update');
        Route::delete('/{courseId}', [CourseController::class, 'destroy'])->name('destroy');
    });

    // Course Offerings & Enrollments
    Route::prefix('course-offerings')->name('course-offerings.')->group(static function (): void {
        Route::get('/', [CourseOfferingController::class, 'index'])->name('index');
        Route::post('/', [CourseOfferingController::class, 'store'])->name('store');
        Route::get('/{offeringId}', [CourseOfferingController::class, 'show'])->name('show');
        Route::patch('/{offeringId}', [CourseOfferingController::class, 'update'])->name('update');
        Route::delete('/{offeringId}', [CourseOfferingController::class, 'destroy'])->name('destroy');

        Route::get('/{offeringId}/enrollments', [CourseOfferingController::class, 'indexEnrollments'])->name('enrollments.index');
        Route::post('/{offeringId}/enrollments', [CourseOfferingController::class, 'enroll'])->name('enrollments.store');
        Route::delete('/{offeringId}/enrollments/{enrollmentId}', [CourseOfferingController::class, 'dropEnrollment'])->name('enrollments.destroy');
    });
});
