<?php

declare(strict_types=1);

namespace App\Modules\Administration\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SqlLikeEscaper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class SuperAdminGovernanceController extends Controller
{
    public function listUsers(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = User::query()
            ->with([
                'memberships' => static fn ($q) => $q
                    ->withoutGlobalScope('university')
                    ->with(['university:id,code,name,short_name', 'primaryRole:id,slug,name']),
            ])
            ->latest('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('search')) {
            $term = SqlLikeEscaper::contains((string) $request->input('search'));
            $query->where(static function ($q) use ($term): void {
                $q->where('name', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhere('phone', 'like', $term);
            });
        }

        $paginator = $query->paginate($perPage);
        $items = collect($paginator->items())->map(static fn (User $u): array => [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone,
            'status' => $u->status,
            'is_super_admin' => $u->is_super_admin,
            'email_verified_at' => $u->email_verified_at?->utc()->toIso8601ZuluString(),
            'last_login_at' => $u->last_login_at?->utc()->toIso8601ZuluString(),
            'created_at' => $u->created_at?->utc()->toIso8601ZuluString(),
            'memberships' => $u->memberships->map(static fn (UniversityMembership $m): array => [
                'id' => $m->id,
                'university_id' => $m->university_id,
                'university_code' => $m->university?->code,
                'university_name' => $m->university?->name,
                'role' => $m->primaryRole?->slug,
                'status' => $m->status,
            ])->values()->all(),
        ])->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'Global users retrieved successfully.');
    }

    public function listAdmins(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with([
                'user:id,name,email,phone,status,last_login_at',
                'university:id,code,name,short_name,is_active',
                'primaryRole:id,slug,name',
            ])
            ->whereHas('primaryRole', static fn ($q) => $q->whereIn('slug', ['university_admin', 'department_admin']))
            ->latest('created_at');

        if ($request->filled('university_id')) {
            $query->where('university_id', (string) $request->input('university_id'));
        }

        if ($request->filled('search')) {
            $term = SqlLikeEscaper::contains((string) $request->input('search'));
            $query->whereHas('user', static fn ($q) => $q->where('name', 'like', $term)->orWhere('email', 'like', $term));
        }

        $paginator = $query->paginate($perPage);
        $items = collect($paginator->items())->map(static fn (UniversityMembership $m): array => [
            'membership_id' => $m->id,
            'status' => $m->status,
            'role' => $m->primaryRole?->slug,
            'role_name' => $m->primaryRole?->name,
            'user' => $m->user?->only(['id', 'name', 'email', 'phone', 'status', 'last_login_at']),
            'university' => $m->university?->only(['id', 'code', 'name', 'short_name', 'is_active']),
            'created_at' => $m->created_at?->utc()->toIso8601ZuluString(),
        ])->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'University administrators retrieved successfully.');
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 30)), 100);

        $query = AuditLog::query()
            ->with(['actorUser:id,name,email', 'university:id,code,name'])
            ->latest('created_at');

        if ($request->filled('university_id')) {
            $query->where('university_id', (string) $request->input('university_id'));
        }

        if ($request->filled('action')) {
            $query->where('action', 'like', SqlLikeEscaper::contains((string) $request->input('action')));
        }

        if ($request->filled('search')) {
            $term = SqlLikeEscaper::contains((string) $request->input('search'));
            $query->where(static function ($q) use ($term): void {
                $q->where('action', 'like', $term)
                    ->orWhere('auditable_type', 'like', $term)
                    ->orWhere('ip_address', 'like', $term);
            });
        }

        $paginator = $query->paginate($perPage);
        $items = collect($paginator->items())->map(static fn (AuditLog $log): array => [
            'id' => $log->id,
            'action' => $log->action,
            'auditable_type' => $log->auditable_type,
            'auditable_id' => $log->auditable_id,
            'university' => $log->university?->only(['id', 'code', 'name']),
            'actor' => $log->actorUser?->only(['id', 'name', 'email']),
            'before_json' => $log->before_json,
            'after_json' => $log->after_json,
            'metadata_json' => $log->metadata_json,
            'ip_address' => $log->ip_address,
            'created_at' => $log->created_at?->utc()->toIso8601ZuluString(),
        ])->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'Platform audit logs retrieved successfully.');
    }

    public function securityLogs(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 30)), 100);

        $query = SecurityLoginLog::query()
            ->with(['user:id,name,email', 'university:id,code,name'])
            ->latest('created_at');

        if ($request->filled('event_type')) {
            $query->where('event_type', (string) $request->input('event_type'));
        }

        if ($request->filled('succeeded')) {
            $query->where('succeeded', $request->boolean('succeeded'));
        }

        if ($request->filled('search')) {
            $term = SqlLikeEscaper::contains((string) $request->input('search'));
            $query->where(static function ($q) use ($term): void {
                $q->where('identifier_attempted', 'like', $term)
                    ->orWhere('ip_address', 'like', $term)
                    ->orWhere('failure_reason', 'like', $term);
            });
        }

        $paginator = $query->paginate($perPage);
        $items = collect($paginator->items())->map(static fn (SecurityLoginLog $log): array => [
            'id' => $log->id,
            'event_type' => $log->event_type,
            'identifier_attempted' => $log->identifier_attempted,
            'succeeded' => $log->succeeded,
            'failure_reason' => $log->failure_reason,
            'ip_address' => $log->ip_address,
            'user_agent' => $log->user_agent,
            'device_platform' => $log->device_platform,
            'user' => $log->user?->only(['id', 'name', 'email']),
            'university' => $log->university?->only(['id', 'code', 'name']),
            'created_at' => $log->created_at?->utc()->toIso8601ZuluString(),
        ])->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'Security logs retrieved successfully.');
    }
}
