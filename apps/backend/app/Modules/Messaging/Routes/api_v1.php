<?php

declare(strict_types=1);

use App\Modules\Messaging\Http\Controllers\Api\V1\ConversationController;
use App\Modules\Messaging\Http\Controllers\Api\V1\MessageController;
use App\Modules\Messaging\Http\Controllers\Api\V1\RealtimeSignalController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'not_suspended', 'university.context'])->group(static function (): void {
    // Conversations (Direct 1-on-1 & Group Chats)
    Route::prefix('conversations')->name('conversations.')->group(static function (): void {
        Route::get('/', [ConversationController::class, 'index'])->name('index');
        Route::post('/direct', [ConversationController::class, 'startDirect'])->name('direct.store');
        Route::get('/{conversationId}', [ConversationController::class, 'show'])->name('show');
        Route::post('/{conversationId}/read', [ConversationController::class, 'markRead'])->name('read');
        Route::get('/{conversationId}/pinned-messages', [ConversationController::class, 'pinnedMessages'])->name('pinned');
        Route::get('/{conversationId}/attachments/{fileObjectId}', [ConversationController::class, 'downloadAttachment'])
            ->name('attachments.download');

        // Typing indicator (cache-backed, zero DB hits on cache hit)
        Route::post('/{conversationId}/typing', [RealtimeSignalController::class, 'typing'])
            ->middleware('throttle:messaging-typing')
            ->name('typing');

        // Cursor-paginated messages, search, send, edit, delete, reactions, pin
        Route::get('/{conversationId}/messages', [MessageController::class, 'index'])->name('messages.index');
        Route::get('/{conversationId}/messages/search', [MessageController::class, 'search'])->name('messages.search');
        Route::post('/{conversationId}/messages', [MessageController::class, 'store'])
            ->middleware('throttle:messaging-send')
            ->name('messages.store');
        Route::patch('/{conversationId}/messages/{messageId}', [MessageController::class, 'update'])->name('messages.update');
        Route::delete('/{conversationId}/messages/{messageId}', [MessageController::class, 'destroy'])->name('messages.destroy');
        Route::post('/{conversationId}/messages/{messageId}/reactions', [MessageController::class, 'toggleReaction'])->name('messages.reactions.toggle');
        Route::post('/{conversationId}/messages/{messageId}/pin', [MessageController::class, 'pin'])->name('messages.pin');
        Route::delete('/{conversationId}/messages/{messageId}/pin', [MessageController::class, 'unpin'])->name('messages.unpin');
    });

    // Online / Away / Offline Presence (cache-backed, broadcasts UserPresence)
    Route::post('/presence', [RealtimeSignalController::class, 'updatePresence'])->name('presence.update');
    Route::get('/presence', [RealtimeSignalController::class, 'getPresence'])->name('presence.index');
});
