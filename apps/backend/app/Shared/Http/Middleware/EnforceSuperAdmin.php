<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use App\Models\User;
use App\Shared\Enums\AccountStatus;
use App\Shared\Http\Responses\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class EnforceSuperAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user instanceof User) {
            return ApiResponse::error(
                code: 'AUTH_UNAUTHENTICATED',
                message: 'Authentication is required.',
                status: 401,
            );
        }

        if ($user->status === AccountStatus::Suspended->value || ! $user->is_super_admin) {
            return ApiResponse::error(
                code: 'FORBIDDEN',
                message: 'Super Administrator privileges are required for this operation.',
                status: 403,
            );
        }

        return $next($request);
    }
}
