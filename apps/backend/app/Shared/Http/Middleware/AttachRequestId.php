<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

final class AttachRequestId
{
    public function handle(Request $request, Closure $next): Response
    {
        $headerName = (string) config('unichat.headers.request_id', 'X-Request-ID');
        $incoming = $request->header($headerName);
        $requestId = is_string($incoming) && trim($incoming) !== '' ? trim($incoming) : (string) Str::uuid();

        $request->attributes->set('request_id', $requestId);
        Log::shareContext(['request_id' => $requestId]);

        /** @var Response $response */
        $response = $next($request);
        $response->headers->set($headerName, $requestId);

        return $response;
    }
}
