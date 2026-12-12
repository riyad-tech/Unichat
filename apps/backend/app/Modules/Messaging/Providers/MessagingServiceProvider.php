<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Providers;

use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Policies\ConversationPolicy;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;

final class MessagingServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(Conversation::class, ConversationPolicy::class);
        Gate::policy(Message::class, ConversationPolicy::class);

        $rateLimitResponse = static fn (Request $request, array $headers) => ApiResponse::error(
            code: 'RATE_LIMITED',
            message: 'Too many messaging requests. Please slow down.',
            status: 429,
        )->withHeaders($headers);

        RateLimiter::for('messaging-send', static function (Request $request) use ($rateLimitResponse) {
            /** @var UniversityContext $context */
            $context = app(UniversityContext::class);
            $key = ($context->membershipId() ?? (string) $request->user()?->id).'|'.($request->ip() ?? 'unknown');

            return Limit::perMinute(30)->by($key)->response($rateLimitResponse);
        });

        RateLimiter::for('messaging-typing', static function (Request $request) use ($rateLimitResponse) {
            /** @var UniversityContext $context */
            $context = app(UniversityContext::class);
            $key = ($context->membershipId() ?? (string) $request->user()?->id).'|typing';

            return Limit::perMinute(60)->by($key)->response($rateLimitResponse);
        });
    }

    protected function moduleName(): string
    {
        return 'Messaging';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
