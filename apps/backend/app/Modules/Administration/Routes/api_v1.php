<?php

declare(strict_types=1);

use App\Modules\Administration\Http\Controllers\Api\V1\SuperAdminGovernanceController;
use App\Modules\Administration\Http\Controllers\Api\V1\SuperAdminPlatformController;
use App\Modules\Administration\Http\Controllers\Api\V1\UniversityAdminDashboardController;
use Illuminate\Support\Facades\Route;

Route::prefix('super-admin')
    ->name('super-admin.')
    ->middleware(['auth:sanctum', 'super_admin'])
    ->group(static function (): void {
        Route::get('/analytics', [SuperAdminPlatformController::class, 'analytics'])->name('analytics');
        Route::get('/settings', [SuperAdminPlatformController::class, 'listSettings'])->name('settings.index');
        Route::put('/settings', [SuperAdminPlatformController::class, 'updateSettings'])->name('settings.update');

        Route::get('/users', [SuperAdminGovernanceController::class, 'listUsers'])->name('users.index');
        Route::get('/admins', [SuperAdminGovernanceController::class, 'listAdmins'])->name('admins.index');
        Route::get('/audit-logs', [SuperAdminGovernanceController::class, 'auditLogs'])->name('audit-logs.index');
        Route::get('/security-logs', [SuperAdminGovernanceController::class, 'securityLogs'])->name('security-logs.index');
    });

Route::prefix('admin')
    ->name('admin.')
    ->middleware(['auth:sanctum', 'not_suspended', 'university.context'])
    ->group(static function (): void {
        Route::get('/dashboard', [UniversityAdminDashboardController::class, 'overview'])->name('dashboard');
    });
