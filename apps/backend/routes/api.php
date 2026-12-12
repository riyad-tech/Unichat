<?php

declare(strict_types=1);

use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->group(static function (): void {
    Route::get('/health', static function (): JsonResponse {
        /** @var array<int, class-string> $modules */
        $modules = config('unichat.modules', []);

        return ApiResponse::success(
            data: [
                'service' => 'unichat-backend',
                'status' => 'ok',
                'api_version' => (string) config('unichat.api_version', 'v1'),
                'storage_timezone' => (string) config('app.timezone', 'UTC'),
                'default_display_timezone' => (string) config('unichat.default_display_timezone', 'Asia/Dhaka'),
                'modules_registered' => count($modules),
            ],
            message: 'UniChat API v1 is healthy.',
        );
    })->name('health');
});
