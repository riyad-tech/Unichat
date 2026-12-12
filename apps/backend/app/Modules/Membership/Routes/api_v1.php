<?php

declare(strict_types=1);

use App\Modules\Membership\Http\Controllers\Api\V1\MembershipGovernanceController;
use App\Modules\Membership\Http\Controllers\Api\V1\UniversityPeopleController;
use App\Modules\Membership\Http\Controllers\Api\V1\VerificationReviewController;
use Illuminate\Support\Facades\Route;

// University / Department Administration Plane (tenant-scoped via X-University-ID)
Route::prefix('admin')
    ->name('admin.')
    ->middleware(['auth:sanctum', 'not_suspended', 'university.context'])
    ->group(static function (): void {
        Route::get('/verification-requests', [VerificationReviewController::class, 'index'])
            ->name('verifications.index');

        Route::get('/verification-requests/{verificationRequestId}/id-card', [VerificationReviewController::class, 'downloadIdCard'])
            ->name('verifications.id-card');

        Route::post('/verification-requests/{verificationRequestId}/approve', [VerificationReviewController::class, 'approve'])
            ->name('verifications.approve');

        Route::post('/verification-requests/{verificationRequestId}/reject', [VerificationReviewController::class, 'reject'])
            ->name('verifications.reject');

        Route::post('/memberships/{membershipId}/suspend', [MembershipGovernanceController::class, 'suspendMembership'])
            ->name('memberships.suspend');

        Route::post('/memberships/{membershipId}/unsuspend', [MembershipGovernanceController::class, 'unsuspendMembership'])
            ->name('memberships.unsuspend');

        Route::patch('/memberships/{membershipId}/role', [MembershipGovernanceController::class, 'assignRole'])
            ->name('memberships.role');

        Route::get('/teachers', [UniversityPeopleController::class, 'indexTeachers'])->name('teachers.index');
        Route::post('/teachers', [UniversityPeopleController::class, 'storeTeacher'])->name('teachers.store');
        Route::patch('/teachers/{membershipId}', [UniversityPeopleController::class, 'updateTeacher'])->name('teachers.update');

        Route::get('/students', [UniversityPeopleController::class, 'indexStudents'])->name('students.index');
        Route::post('/students', [UniversityPeopleController::class, 'storeStudent'])->name('students.store');
        Route::patch('/students/{membershipId}', [UniversityPeopleController::class, 'updateStudent'])->name('students.update');
    });

// Super Administration Plane (platform-wide)
Route::prefix('super-admin')
    ->name('super-admin.')
    ->middleware(['auth:sanctum', 'super_admin'])
    ->group(static function (): void {
        Route::post('/users/{userId}/suspend', [MembershipGovernanceController::class, 'suspendUserPlatformWide'])
            ->name('users.suspend');

        Route::post('/users/{userId}/unsuspend', [MembershipGovernanceController::class, 'unsuspendUserPlatformWide'])
            ->name('users.unsuspend');
    });
