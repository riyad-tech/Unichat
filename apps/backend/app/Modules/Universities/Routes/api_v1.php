<?php

declare(strict_types=1);

use App\Modules\Universities\Http\Controllers\Api\V1\SuperAdminUniversityController;
use App\Modules\Universities\Http\Controllers\Api\V1\UniversityDirectoryController;
use Illuminate\Support\Facades\Route;

// Public university & academic catalog directory for registration forms
Route::prefix('universities')->name('universities.')->group(static function (): void {
    Route::get('/', [UniversityDirectoryController::class, 'index'])->name('index');
    Route::get('/{universityId}/academic-catalog', [UniversityDirectoryController::class, 'academicCatalog'])
        ->name('academic-catalog');
});

// Super Admin University Management Plane
Route::prefix('super-admin/universities')
    ->name('super-admin.universities.')
    ->middleware(['auth:sanctum', 'super_admin'])
    ->group(static function (): void {
        Route::get('/', [SuperAdminUniversityController::class, 'index'])->name('index');
        Route::post('/', [SuperAdminUniversityController::class, 'store'])->name('store');
        Route::get('/{universityId}', [SuperAdminUniversityController::class, 'show'])->name('show');
        Route::patch('/{universityId}', [SuperAdminUniversityController::class, 'update'])->name('update');
        Route::patch('/{universityId}/status', [SuperAdminUniversityController::class, 'updateStatus'])->name('status');
        Route::get('/{universityId}/admins', [SuperAdminUniversityController::class, 'listAdmins'])->name('admins.index');
        Route::post('/{universityId}/admins', [SuperAdminUniversityController::class, 'assignAdmin'])->name('admins.store');
    });
