<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use App\Models\User;
use App\Shared\Enums\AccountStatus;
use App\Shared\Http\Responses\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnsureUserNotSuspended
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof User && $user->status === AccountStatus::Suspended->value) {
            return ApiResponse::error(
                code: 'ACCOUNT_SUSPENDED',
                message: 'Your account has been suspended. Please contact your university administrator.',
                status: 403,
            );
        }

        return $next($request);
    }
}
