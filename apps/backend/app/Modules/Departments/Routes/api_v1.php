<?php

declare(strict_types=1);

use App\Modules\Departments\Http\Controllers\Api\V1\DepartmentController;
use App\Modules\Departments\Http\Controllers\Api\V1\ProgramController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'not_suspended', 'university.context'])->group(static function (): void {
    Route::post('/faculties', [DepartmentController::class, 'storeFaculty'])->name('faculties.store');

    Route::prefix('departments')->name('departments.')->group(static function (): void {
        Route::get('/', [DepartmentController::class, 'index'])->name('index');
        Route::post('/', [DepartmentController::class, 'store'])->name('store');
        Route::get('/{departmentId}', [DepartmentController::class, 'show'])->name('show');
        Route::patch('/{departmentId}', [DepartmentController::class, 'update'])->name('update');
        Route::delete('/{departmentId}', [DepartmentController::class, 'destroy'])->name('destroy');
    });

    Route::prefix('programs')->name('programs.')->group(static function (): void {
        Route::get('/', [ProgramController::class, 'index'])->name('index');
        Route::post('/', [ProgramController::class, 'store'])->name('store');
        Route::get('/{programId}', [ProgramController::class, 'show'])->name('show');
        Route::patch('/{programId}', [ProgramController::class, 'update'])->name('update');
        Route::delete('/{programId}', [ProgramController::class, 'destroy'])->name('destroy');
    });
});
