<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Ensures X-University-ID is present on tenant-scoped endpoints and binds UniversityContext.
 * Phase 2 expands this middleware to verify active database membership against the university.
 */
final class EnsureUniversityContextHeader
{
    public function __construct(
        private readonly UniversityContext $universityContext,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $headerName = (string) config('unichat.headers.university_context', 'X-University-ID');
        $universityId = $request->header($headerName);

        if (! is_string($universityId) || trim($universityId) === '') {
            return ApiResponse::error(
                code: 'TENANT_CONTEXT_REQUIRED',
                message: "The {$headerName} header is required for university-scoped endpoints.",
                status: 400,
            );
        }

        $trimmed = trim($universityId);
        $this->universityContext->set($trimmed);
        Log::shareContext(['university_id' => $trimmed]);

        try {
            return $next($request);
        } finally {
            $this->universityContext->reset();
        }
    }
}
