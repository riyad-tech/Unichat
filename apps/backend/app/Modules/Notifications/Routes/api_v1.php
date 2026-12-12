<?php

declare(strict_types=1);

use App\Modules\Authentication\Http\Controllers\Api\V1\SessionAndDeviceController;
use App\Modules\Notifications\Http\Controllers\Api\V1\AdminNotificationController;
use App\Modules\Notifications\Http\Controllers\Api\V1\NotificationController;
use Illuminate\Support\Facades\Route;

// User Notification Center, Preferences, Delivery History & Device Token Management
Route::prefix('notifications')
    ->name('notifications.')
    ->middleware(['auth:sanctum', 'not_suspended'])
    ->group(static function (): void {
        Route::get('/', [NotificationController::class, 'index'])->name('index');
        Route::get('/unread-count', [NotificationController::class, 'unreadCount'])->name('unread-count');
        Route::post('/read-all', [NotificationController::class, 'markAllRead'])->name('read-all');
        Route::post('/{notificationId}/read', [NotificationController::class, 'markRead'])->name('read');

        Route::get('/preferences', [NotificationController::class, 'getPreferences'])->name('preferences.index');
        Route::put('/preferences', [NotificationController::class, 'updatePreferences'])->name('preferences.update');
        Route::get('/deliveries', [NotificationController::class, 'deliveryHistory'])->name('deliveries.index');

        // Device token management within notification namespace
        Route::get('/devices', [SessionAndDeviceController::class, 'listDevices'])->name('devices.index');
        Route::post('/devices', [SessionAndDeviceController::class, 'registerDevice'])->name('devices.store');
        Route::delete('/devices/{deviceId}', [SessionAndDeviceController::class, 'revokeDevice'])->name('devices.revoke');
    });

// University Admin Announcement & Failed Delivery Retry Plane
Route::prefix('admin')
    ->name('admin.notifications.')
    ->middleware(['auth:sanctum', 'not_suspended', 'university.context'])
    ->group(static function (): void {
        Route::post('/announcements', [AdminNotificationController::class, 'broadcastAnnouncement'])->name('announcements.store');
        Route::post('/notifications/retry-failed', [AdminNotificationController::class, 'retryFailed'])->name('retry-failed');
    });
