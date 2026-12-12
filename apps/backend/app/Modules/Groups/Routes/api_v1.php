<?php

declare(strict_types=1);

use App\Modules\Groups\Http\Controllers\Api\V1\GroupAdministrationController;
use App\Modules\Groups\Http\Controllers\Api\V1\GroupController;
use Illuminate\Support\Facades\Route;

Route::prefix('groups')
    ->name('groups.')
    ->middleware(['auth:sanctum', 'not_suspended', 'university.context'])
    ->group(static function (): void {
        Route::get('/', [GroupController::class, 'index'])->name('index');
        Route::get('/my', [GroupController::class, 'myGroups'])->name('my');
        Route::post('/', [GroupController::class, 'store'])->name('store');
        Route::get('/{groupId}', [GroupController::class, 'show'])->name('show');
        Route::patch('/{groupId}', [GroupController::class, 'update'])->name('update');
        Route::delete('/{groupId}', [GroupController::class, 'destroy'])->name('destroy');

        Route::post('/{groupId}/avatar', [GroupAdministrationController::class, 'uploadAvatar'])->name('avatar.upload');
        Route::get('/{groupId}/avatar', [GroupAdministrationController::class, 'downloadAvatar'])->name('avatar.download');

        Route::get('/{groupId}/members', [GroupAdministrationController::class, 'listMembers'])->name('members.index');
        Route::post('/{groupId}/members', [GroupController::class, 'addMembers'])->name('members.store');
        Route::patch('/{groupId}/members/{membershipId}/role', [GroupAdministrationController::class, 'updateMemberRole'])->name('members.role');
        Route::delete('/{groupId}/members/{membershipId}', [GroupController::class, 'removeMember'])->name('members.destroy');

        Route::get('/{groupId}/invitations', [GroupAdministrationController::class, 'listInvitations'])->name('invitations.index');
        Route::post('/{groupId}/invitations', [GroupAdministrationController::class, 'createInvitation'])->name('invitations.store');
        Route::delete('/{groupId}/invitations/{invitationId}', [GroupAdministrationController::class, 'revokeInvitation'])->name('invitations.revoke');

        Route::post('/{groupId}/join', [GroupController::class, 'join'])->name('join');
        Route::get('/{groupId}/join-requests', [GroupAdministrationController::class, 'listJoinRequests'])->name('join-requests.index');
        Route::post('/{groupId}/join-requests/{requestId}/approve', [GroupController::class, 'approveJoinRequest'])->name('join-requests.approve');
        Route::post('/{groupId}/join-requests/{requestId}/reject', [GroupController::class, 'rejectJoinRequest'])->name('join-requests.reject');
    });
