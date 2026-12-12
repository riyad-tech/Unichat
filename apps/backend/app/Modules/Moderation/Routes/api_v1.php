<?php

declare(strict_types=1);

use App\Modules\Moderation\Http\Controllers\Api\V1\ModerationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'not_suspended', 'university.context'])->group(static function (): void {
    Route::post('/reports', [ModerationController::class, 'submitReport'])->name('moderation.reports.store');

    Route::prefix('admin/reports')->name('admin.reports.')->group(static function (): void {
        Route::get('/', [ModerationController::class, 'indexUniversityReports'])->name('index');
        Route::post('/{reportId}/resolve', [ModerationController::class, 'resolveUniversityReport'])->name('resolve');
    });
});

Route::prefix('super-admin/reports')
    ->name('super-admin.reports.')
    ->middleware(['auth:sanctum', 'super_admin'])
    ->group(static function (): void {
        Route::get('/', [ModerationController::class, 'indexPlatformReports'])->name('index');
        Route::post('/{reportId}/resolve', [ModerationController::class, 'resolvePlatformReport'])->name('resolve');
    });
