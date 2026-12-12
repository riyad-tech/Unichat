<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Messaging\Events\UserTyping;
use App\Modules\Messaging\Services\MessagingService;
use App\Modules\Messaging\Services\PresenceService;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Real-time signaling (typing indicators & multi-device connection-backed presence).
 */
final class RealtimeSignalController extends Controller
{
    public function __construct(
        private readonly MessagingService $messagingService,
        private readonly PresenceService $presenceService,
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
            'status' => ['sometimes', 'string', 'in:online,away,offline'],
            'connection_id' => ['nullable', 'string', 'max:100'],
            'device_id' => ['nullable', 'string', 'max:100'],
            'device_label' => ['nullable', 'string', 'max:120'],
            'ttl_seconds' => ['nullable', 'integer', 'min:15', 'max:300'],
        ]);

        $status = (string) ($validated['status'] ?? 'online');
        $deviceId = (string) ($validated['device_id'] ?? ('token-'.($user->currentAccessToken()?->id ?? 'web')));
        $connectionId = (string) ($validated['connection_id'] ?? $deviceId);

        $snapshot = $this->presenceService->heartbeat(
            user: $user,
            universityId: $universityId,
            membershipId: $membershipId,
            connectionId: $connectionId,
            deviceId: $deviceId,
            state: $status,
            deviceLabel: isset($validated['device_label']) ? (string) $validated['device_label'] : null,
            ttlSeconds: isset($validated['ttl_seconds']) ? (int) $validated['ttl_seconds'] : null,
        );

        return ApiResponse::success($snapshot, 'Presence updated.');
    }

    public function disconnectPresence(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();
        $user = $request->user();

        if ($membershipId === null || $user === null) {
            return ApiResponse::error('FORBIDDEN', 'Active university membership required.', 403);
        }

        $validated = $request->validate([
            'connection_id' => ['required', 'string', 'max:100'],
        ]);

        $snapshot = $this->presenceService->disconnect(
            user: $user,
            universityId: $universityId,
            membershipId: $membershipId,
            connectionId: (string) $validated['connection_id'],
        );

        return ApiResponse::success($snapshot, 'Presence connection disconnected.');
    }

    public function getPresence(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();

        $validated = $request->validate([
            'membership_ids' => ['required', 'array', 'min:1', 'max:100'],
            'membership_ids.*' => ['required', 'string'],
        ]);

        $tz = (string) ($request->user()?->preferred_timezone ?? 'Asia/Dhaka');
        $statuses = $this->presenceService->snapshotForMemberships(
            universityId: $universityId,
            viewerMembershipId: $context->membershipId(),
            membershipIds: $validated['membership_ids'],
            displayTimezone: $tz,
        );

        return ApiResponse::success($statuses, 'Presence snapshot retrieved.');
    }

    public function showPrivacy(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null) {
            return ApiResponse::error('UNAUTHENTICATED', 'Authentication required.', 401);
        }

        $record = $this->presenceService->getOrCreatePrivacySettings((string) $user->id);

        return ApiResponse::success([
            'last_seen_visibility' => $record->last_seen_visibility,
            'availability_status' => $record->availability_status,
            'email_visibility' => $record->email_visibility,
            'last_seen_at' => $record->last_seen_at?->utc()->toIso8601ZuluString(),
        ], 'Presence privacy settings retrieved.');
    }

    public function updatePrivacy(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user === null) {
            return ApiResponse::error('UNAUTHENTICATED', 'Authentication required.', 401);
        }

        $validated = $request->validate([
            'last_seen_visibility' => ['sometimes', 'string', 'in:everyone,university,nobody'],
            'availability_status' => ['sometimes', 'string', 'in:available,in_class,office_hours,busy'],
            'email_visibility' => ['sometimes', 'string', 'in:university,enrolled_students,hidden'],
        ]);

        $record = $this->presenceService->updatePrivacySettings((string) $user->id, $validated);

        return ApiResponse::success([
            'last_seen_visibility' => $record->last_seen_visibility,
            'availability_status' => $record->availability_status,
            'email_visibility' => $record->email_visibility,
        ], 'Presence privacy settings updated.');
    }
}
