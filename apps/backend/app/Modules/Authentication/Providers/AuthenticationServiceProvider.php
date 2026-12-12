<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Providers;

use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

final class AuthenticationServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        $rateLimitResponse = static fn (Request $request, array $headers) => ApiResponse::error(
            code: 'RATE_LIMITED',
            message: 'Too many requests. Please slow down and try again shortly.',
            status: 429,
        )->withHeaders($headers);

        RateLimiter::for('api', static fn (Request $request) => Limit::perMinute(120)
            ->by($request->user()?->id ? 'user:'.$request->user()->id : 'ip:'.($request->ip() ?? 'unknown'))
            ->response($rateLimitResponse));

        RateLimiter::for('auth-register', static fn (Request $request) => Limit::perMinute(10)
            ->by($request->ip() ?? 'unknown')
            ->response($rateLimitResponse));

        RateLimiter::for('auth-otp-verify', static fn (Request $request) => Limit::perMinute(10)
            ->by(strtolower((string) $request->input('email', '')).'|'.($request->ip() ?? 'unknown'))
            ->response($rateLimitResponse));

        RateLimiter::for('auth-otp-resend', static fn (Request $request) => Limit::perMinute(5)
            ->by(strtolower((string) $request->input('email', '')).'|'.($request->ip() ?? 'unknown'))
            ->response($rateLimitResponse));

        RateLimiter::for('auth-password-reset', static fn (Request $request) => Limit::perMinute(5)
            ->by(strtolower((string) $request->input('email', '')).'|'.($request->ip() ?? 'unknown'))
            ->response($rateLimitResponse));

        RateLimiter::for('auth-login', static fn (Request $request) => Limit::perMinute(20)
            ->by($request->ip() ?? 'unknown')
            ->response($rateLimitResponse));
    }

    protected function moduleName(): string
    {
        return 'Authentication';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
