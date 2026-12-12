<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use App\Models\User;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Enums\UniversityRole;
use App\Shared\Http\Responses\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves and strictly enforces the active university tenant context from X-University-ID.
 * Requires an authenticated, non-suspended user holding an APPROVED membership in that university
 * (or a Super Admin acting on an active university).
 */
final class ResolveUniversityContext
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
        $user = $request->user();

        if (! $user instanceof User) {
            return ApiResponse::error(
                code: 'AUTH_UNAUTHENTICATED',
                message: 'Authentication is required to access university-scoped resources.',
                status: 401,
            );
        }

        if ($user->status === AccountStatus::Suspended->value) {
            return ApiResponse::error(
                code: 'ACCOUNT_SUSPENDED',
                message: 'Your account has been suspended.',
                status: 403,
            );
        }

        $isActiveUniversity = Cache::remember(
            "tenant:active:{$trimmed}",
            now()->addSeconds(60),
            static fn (): bool => University::query()
                ->where('id', $trimmed)
                ->where('is_active', true)
                ->exists(),
        );

        if (! $isActiveUniversity) {
            return ApiResponse::error(
                code: 'TENANT_ACCESS_DENIED',
                message: 'You do not have active access to the specified university.',
                status: 403,
            );
        }

        $membership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with(['primaryRole.permissions', 'roles.permissions', 'teacherProfile', 'studentProfile'])
            ->where('university_id', $trimmed)
            ->where('user_id', $user->id)
            ->where('status', MembershipStatus::Approved->value)
            ->first();

        if ($membership === null && ! $user->is_super_admin) {
            return ApiResponse::error(
                code: 'TENANT_ACCESS_DENIED',
                message: 'An approved university membership is required for this university.',
                status: 403,
            );
        }

        $roleEnum = null;
        $permissions = [];

        if ($membership !== null) {
            $primarySlug = $membership->primaryRole?->slug;
            $roleEnum = is_string($primarySlug) ? UniversityRole::tryFrom($primarySlug) : null;

            $permSlugs = $membership->primaryRole?->permissions->pluck('slug')->all() ?? [];
            foreach ($membership->roles as $extraRole) {
                $permSlugs = array_merge($permSlugs, $extraRole->permissions->pluck('slug')->all());
            }
            $permissions = array_values(array_unique($permSlugs));
        }

        $this->universityContext->set(
            universityId: $trimmed,
            membershipId: $membership?->id,
            role: $roleEnum,
            membership: $membership,
            permissions: $permissions,
        );

        Log::shareContext([
            'university_id' => $trimmed,
            'user_id' => $user->id,
            'membership_id' => $membership?->id,
        ]);

        try {
            return $next($request);
        } finally {
            $this->universityContext->reset();
        }
    }
}
