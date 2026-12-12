<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Http\Requests\RegisterDeviceRequest;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Notifications\Models\PushDevice;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

final class SessionAndDeviceController extends Controller
{
    public function listSessions(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken instanceof PersonalAccessToken ? $currentToken->id : null;

        $sessions = $user->tokens()
            ->latest('created_at')
            ->get()
            ->map(static fn (PersonalAccessToken $token): array => [
                'id' => $token->id,
                'name' => $token->name,
                'abilities' => $token->abilities,
                'is_current' => $token->id === $currentTokenId,
                'last_used_at' => $token->last_used_at?->utc()->toIso8601ZuluString(),
                'expires_at' => $token->expires_at?->utc()->toIso8601ZuluString(),
                'created_at' => $token->created_at?->utc()->toIso8601ZuluString(),
            ])
            ->values();

        return ApiResponse::success($sessions, 'Active sessions retrieved successfully.');
    }

    public function revokeSession(Request $request, int $tokenId): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $token = $user->tokens()->where('id', $tokenId)->first();

        if ($token === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Session not found.', 404);
        }

        PushDevice::query()
            ->where('user_id', $user->id)
            ->where('personal_access_token_id', $token->id)
            ->update([
                'is_active' => false,
                'revoked_at' => now()->utc(),
            ]);

        $token->delete();

        SecurityLoginLog::create([
            'user_id' => $user->id,
            'identifier_attempted' => $user->email,
            'event_type' => 'token_revoked',
            'succeeded' => true,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::success(null, 'Session revoked successfully.');
    }

    public function revokeOtherSessions(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken instanceof PersonalAccessToken ? $currentToken->id : null;

        $query = $user->tokens();
        if ($currentTokenId !== null) {
            $query->where('id', '!=', $currentTokenId);
        }

        $revokedIds = $query->pluck('id')->all();
        if ($revokedIds !== []) {
            PushDevice::query()
                ->where('user_id', $user->id)
                ->whereIn('personal_access_token_id', $revokedIds)
                ->update([
                    'is_active' => false,
                    'revoked_at' => now()->utc(),
                ]);

            $user->tokens()->whereIn('id', $revokedIds)->delete();
        }

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'auth.sessions.revoked_others',
            'auditable_type' => User::class,
            'auditable_id' => $user->id,
            'metadata_json' => ['revoked_count' => count($revokedIds)],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::success(
            ['revoked_count' => count($revokedIds)],
            'Other active sessions have been revoked.',
        );
    }

    public function listDevices(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $devices = PushDevice::query()
            ->where('user_id', $user->id)
            ->latest('last_seen_at')
            ->get()
            ->map(static fn (PushDevice $device): array => [
                'id' => $device->id,
                'platform' => $device->platform,
                'device_name' => $device->device_name,
                'device_identifier' => $device->device_identifier,
                'app_version' => $device->app_version,
                'is_active' => $device->is_active,
                'last_seen_at' => $device->last_seen_at?->utc()->toIso8601ZuluString(),
                'revoked_at' => $device->revoked_at?->utc()->toIso8601ZuluString(),
            ])
            ->values();

        return ApiResponse::success($devices, 'Registered devices retrieved successfully.');
    }

    public function registerDevice(RegisterDeviceRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentToken = $user->currentAccessToken();
        $tokenId = ($currentToken instanceof PersonalAccessToken && $currentToken->exists && $currentToken->id > 0)
            ? $currentToken->id
            : null;

        $device = PushDevice::query()->updateOrCreate(
            ['fcm_token' => (string) $request->validated('fcm_token')],
            [
                'user_id' => $user->id,
                'personal_access_token_id' => $tokenId,
                'platform' => (string) $request->validated('platform'),
                'device_name' => $request->validated('device_name'),
                'device_identifier' => $request->validated('device_identifier'),
                'app_version' => $request->validated('app_version'),
                'is_active' => true,
                'last_seen_at' => now()->utc(),
                'revoked_at' => null,
            ],
        );

        return ApiResponse::created([
            'id' => $device->id,
            'platform' => $device->platform,
            'device_name' => $device->device_name,
            'is_active' => $device->is_active,
        ], 'Device registered successfully.');
    }

    public function revokeDevice(Request $request, string $deviceId): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $device = PushDevice::query()
            ->where('user_id', $user->id)
            ->where('id', $deviceId)
            ->first();

        if ($device === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Device not found.', 404);
        }

        $device->update([
            'is_active' => false,
            'revoked_at' => now()->utc(),
        ]);

        if ($device->personal_access_token_id !== null) {
            $user->tokens()->where('id', $device->personal_access_token_id)->delete();
        }

        return ApiResponse::success(null, 'Device revoked successfully.');
    }
}
