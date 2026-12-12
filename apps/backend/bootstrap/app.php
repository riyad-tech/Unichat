<?php

declare(strict_types=1);

use App\Shared\Http\Middleware\AddSecurityHeaders;
use App\Shared\Http\Middleware\AttachRequestId;
use App\Shared\Http\Middleware\EnforceSuperAdmin;
use App\Shared\Http\Middleware\EnsureUniversityContextHeader;
use App\Shared\Http\Middleware\EnsureUserNotSuspended;
use App\Shared\Http\Middleware\ResolveUniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();

        $middleware->api(
            prepend: [
                AttachRequestId::class,
            ],
            append: [
                AddSecurityHeaders::class,
                'throttle:api',
            ],
        );

        $middleware->alias([
            'university.header' => EnsureUniversityContextHeader::class,
            'university.context' => ResolveUniversityContext::class,
            'super_admin' => EnforceSuperAdmin::class,
            'not_suspended' => EnsureUserNotSuspended::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request): bool => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (ValidationException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'VALIDATION_FAILED',
                message: 'The given data was invalid.',
                status: $e->status,
                fields: $e->errors(),
            );
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'AUTH_UNAUTHENTICATED',
                message: 'Authentication is required to access this resource.',
                status: 401,
            );
        });

        $exceptions->render(function (AuthorizationException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'FORBIDDEN',
                message: $e->getMessage() !== '' ? $e->getMessage() : 'You are not authorized to perform this action.',
                status: 403,
            );
        });

        $exceptions->render(function (AccessDeniedHttpException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'FORBIDDEN',
                message: $e->getMessage() !== '' ? $e->getMessage() : 'You are not authorized to perform this action.',
                status: 403,
            );
        });

        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'RESOURCE_NOT_FOUND',
                message: 'The requested resource was not found.',
                status: 404,
            );
        });

        $exceptions->render(function (TooManyRequestsHttpException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'RATE_LIMITED',
                message: 'Too many requests. Please slow down and try again shortly.',
                status: 429,
            )->withHeaders($e->getHeaders());
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return ApiResponse::error(
                code: 'HTTP_ERROR',
                message: $e->getMessage() !== '' ? $e->getMessage() : 'Request could not be processed.',
                status: $e->getStatusCode(),
            );
        });
    })->create();
