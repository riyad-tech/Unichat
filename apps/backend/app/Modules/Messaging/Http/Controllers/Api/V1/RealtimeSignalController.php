<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Messaging\Events\UserPresence;
use App\Modules\Messaging\Events\UserTyping;
use App\Modules\Messaging\Services\MessagingService;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Ephemeral real-time signaling (typing indicators & online/offline presence).
 * Uses Cache/Redis rather than writing to MySQL to avoid unnecessary DB queries under high concurrency.
 */
final class RealtimeSignalController extends Controller
{
    public function __construct(
        private readonly MessagingService $messagingService,
    ) {}

    public function typing(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null || ! $this->messagingService->isCachedParticipant($universityId, $conversationId, $membershipId)) {
            return ApiResponse::error('FORBIDDEN', 'You are not a participant of this conversation.', 403);
        }

        $validated = $request->validate([
            'is_typing' => ['required', 'boolean'],
        ]);

        broadcast(new UserTyping(
            universityId: $universityId,
            conversationId: $conversationId,
            membershipId: $membershipId,
            userName: (string) ($request->user()?->name ?? 'Member'),
            isTyping: (bool) $validated['is_typing'],
        ))->toOthers();

        return ApiResponse::success(['dispatched' => true], 'Typing status broadcast.');
    }

    public function updatePresence(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();
        $user = $request->user();

        if ($membershipId === null || $user === null) {
            return ApiResponse::error('FORBIDDEN', 'Active university membership required for presence updates.', 403);
        }

        $validated = $request->validate([
            'status' => ['required', 'string', 'in:online,away,offline'],
        ]);

        $status = (string) $validated['status'];
        $nowUtc = now()->utc()->toIso8601ZuluString();
        $cacheKey = "presence:{$universityId}:{$membershipId}";

        if ($status === 'offline') {
            Cache::put($cacheKey, ['status' => 'offline', 'last_seen_at' => $nowUtc], 3600);
        } else {
            // Online/away entries auto-expire after 90s unless refreshed by heartbeat
            Cache::put($cacheKey, ['status' => $status, 'last_seen_at' => $nowUtc], 90);
        }

        broadcast(new UserPresence(
            universityId: $universityId,
            membershipId: $membershipId,
            userId: (string) $user->id,
            userName: $user->name,
            status: $status,
            lastSeenAtUtc: $nowUtc,
        ))->toOthers();

        return ApiResponse::success([
            'membership_id' => $membershipId,
            'status' => $status,
            'last_seen_at' => $nowUtc,
        ], 'Presence updated.');
    }

    public function getPresence(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'membership_ids' => ['required', 'array', 'min:1', 'max:100'],
            'membership_ids.*' => ['required', 'string'],
        ]);

        $statuses = [];
        foreach ($validated['membership_ids'] as $memberId) {
            $cached = Cache::get("presence:{$universityId}:{$memberId}");
            $statuses[$memberId] = is_array($cached)
                ? $cached
                : ['status' => 'offline', 'last_seen_at' => null];
        }

        return ApiResponse::success($statuses, 'Presence snapshot retrieved.');
    }
}
