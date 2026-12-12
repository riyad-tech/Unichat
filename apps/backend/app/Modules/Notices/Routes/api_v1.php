<?php

declare(strict_types=1);

use App\Modules\Notices\Http\Controllers\Api\V1\NoticeCenterController;
use App\Modules\Notices\Http\Controllers\Api\V1\NoticeController;
use App\Modules\Notices\Http\Controllers\Api\V1\TeacherNoticeStatsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'not_suspended', 'university.context'])->group(static function (): void {
    // Teacher / Admin canonical notice publishing, editing, cancelling & private attachment downloads
    Route::prefix('notices')->name('notices.')->group(static function (): void {
        Route::post('/', [NoticeController::class, 'store'])->name('store');
        Route::patch('/{noticeId}', [NoticeController::class, 'update'])->name('update');
        Route::post('/{noticeId}/cancel', [NoticeController::class, 'cancel'])->name('cancel');
        Route::get('/{noticeId}/attachments/{fileObjectId}', [NoticeController::class, 'downloadAttachment'])
            ->name('attachments.download');
    });

    // Teacher authored notices & read statistics
    Route::prefix('teacher/notices')->name('teacher.notices.')->group(static function (): void {
        Route::get('/', [TeacherNoticeStatsController::class, 'myNotices'])->name('index');
        Route::get('/{noticeId}/stats', [TeacherNoticeStatsController::class, 'showStats'])->name('stats');
    });

    // Personal Smart Academic Notice Center (aggregated across all joined groups)
    Route::prefix('notice-center')->name('notice-center.')->group(static function (): void {
        Route::get('/', [NoticeCenterController::class, 'index'])->name('index');
        Route::get('/{noticeId}', [NoticeCenterController::class, 'show'])->name('show');
        Route::post('/{noticeId}/read', [NoticeCenterController::class, 'markRead'])->name('read');
        Route::post('/{noticeId}/save', [NoticeCenterController::class, 'toggleSave'])->name('save');
        Route::post('/{noticeId}/acknowledge', [NoticeCenterController::class, 'acknowledge'])->name('acknowledge');
        Route::post('/{noticeId}/complete', [NoticeCenterController::class, 'toggleComplete'])->name('complete');
    });
});
