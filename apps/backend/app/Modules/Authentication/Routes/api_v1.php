<?php

declare(strict_types=1);

use App\Modules\Authentication\Http\Controllers\Api\V1\AuthController;
use App\Modules\Authentication\Http\Controllers\Api\V1\PasswordAndRecoveryController;
use App\Modules\Authentication\Http\Controllers\Api\V1\SessionAndDeviceController;
use App\Modules\Membership\Http\Controllers\Api\V1\VerificationReviewController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->name('auth.')->group(static function (): void {
    // Public registration, OTP verification, login, password reset & recovery
    Route::post('/register/student', [AuthController::class, 'registerStudent'])
        ->middleware('throttle:auth-register')
        ->name('register.student');

    Route::post('/register/teacher', [AuthController::class, 'registerTeacher'])
        ->middleware('throttle:auth-register')
        ->name('register.teacher');

    Route::post('/email/verify-otp', [AuthController::class, 'verifyEmailOtp'])
        ->middleware('throttle:auth-otp-verify')
        ->name('email.verify-otp');

    Route::post('/email/resend-otp', [AuthController::class, 'resendOtp'])
        ->middleware('throttle:auth-otp-resend')
        ->name('email.resend-otp');

    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:auth-login')
        ->name('login');

    Route::post('/password/forgot', [PasswordAndRecoveryController::class, 'forgotPassword'])
        ->middleware('throttle:auth-password-reset')
        ->name('password.forgot');

    Route::post('/password/reset', [PasswordAndRecoveryController::class, 'resetPassword'])
        ->middleware('throttle:auth-password-reset')
        ->name('password.reset');

    Route::post('/account/recovery/request', [PasswordAndRecoveryController::class, 'requestAccountRecovery'])
        ->middleware('throttle:auth-password-reset')
        ->name('recovery.request');

    Route::post('/account/recovery/confirm', [PasswordAndRecoveryController::class, 'confirmAccountRecovery'])
        ->middleware('throttle:auth-password-reset')
        ->name('recovery.confirm');

    // Authenticated user routes
    Route::middleware(['auth:sanctum', 'not_suspended'])->group(static function (): void {
        Route::get('/me', [AuthController::class, 'me'])->name('me');
        Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
        Route::post('/logout-all', [AuthController::class, 'logoutAll'])->name('logout-all');
        Route::delete('/account', [PasswordAndRecoveryController::class, 'deleteAccount'])->name('account.delete');

        // Session management
        Route::get('/sessions', [SessionAndDeviceController::class, 'listSessions'])->name('sessions.index');
        Route::delete('/sessions', [SessionAndDeviceController::class, 'revokeOtherSessions'])->name('sessions.revoke-others');
        Route::delete('/sessions/{tokenId}', [SessionAndDeviceController::class, 'revokeSession'])
            ->whereNumber('tokenId')
            ->name('sessions.revoke');

        // Device management
        Route::get('/devices', [SessionAndDeviceController::class, 'listDevices'])->name('devices.index');
        Route::post('/devices', [SessionAndDeviceController::class, 'registerDevice'])->name('devices.store');
        Route::delete('/devices/{deviceId}', [SessionAndDeviceController::class, 'revokeDevice'])->name('devices.revoke');

        // Applicant private ID card upload & self-download
        Route::post('/verification-requests/{verificationRequestId}/id-card', [VerificationReviewController::class, 'uploadIdCard'])
            ->name('verification.id-card.upload');
        Route::get('/verification-requests/{verificationRequestId}/id-card', [VerificationReviewController::class, 'downloadIdCard'])
            ->name('verification.id-card.download');
    });
});
