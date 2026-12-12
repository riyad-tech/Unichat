<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Services;

use App\Models\User;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Events\UserPresence;
use App\Modules\Messaging\Models\PresenceConnection;
use App\Modules\Messaging\Models\UserBlock;
use App\Modules\Messaging\Models\UserPresenceRecord;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class PresenceService
{
    public const CONNECTION_TTL_SECONDS = 75;

    /**
     * Record or refresh an active device connection heartbeat.
     *
     * @return array{
     *   membership_id: string,
     *   user_id: string,
     *   connection_id: string,
     *   device_id: string,
     *   status: string,
     *   is_online: bool,
     *   active_connections: int,
     *   last_seen_at: string,
     *   expires_at: string
     * }
     */
    public function heartbeat(
        User $user,
        string $universityId,
        string $membershipId,
        string $connectionId,
        string $deviceId,
        string $state = 'online',
        ?string $deviceLabel = null,
        ?int $ttlSeconds = null,
    ): array {
        $now = now()->utc();
        $ttl = max(15, min(300, $ttlSeconds ?? self::CONNECTION_TTL_SECONDS));

        if ($state === 'offline') {
            return $this->disconnect($user, $universityId, $membershipId, $connectionId);
        }

        $expiresAt = $now->copy()->addSeconds($ttl);
        $normalizedState = $state === 'away' ? 'away' : 'online';

        $activeCount = DB::transaction(function () use (
            $user,
            $universityId,
            $membershipId,
            $connectionId,
            $deviceId,
            $deviceLabel,
            $normalizedState,
            $now,
            $expiresAt
        ): int {
            // Opportunistically clean expired connections for this user
            PresenceConnection::query()
                ->where('user_id', $user->id)
                ->where('expires_at', '<=', $now)
                ->delete();

            $existing = PresenceConnection::query()
                ->where('user_id', $user->id)
                ->where('connection_id', $connectionId)
                ->first();

            if ($existing !== null) {
                $existing->update([
                    'university_id' => $universityId,
                    'membership_id' => $membershipId,
                    'device_id' => $deviceId,
                    'device_label' => $deviceLabel ?? $existing->device_label,
                    'state' => $normalizedState,
                    'last_seen_at' => $now,
                    'expires_at' => $expiresAt,
                ]);
            } else {
                PresenceConnection::create([
                    'user_id' => $user->id,
                    'university_id' => $universityId,
                    'membership_id' => $membershipId,
                    'connection_id' => $connectionId,
                    'device_id' => $deviceId,
                    'device_label' => $deviceLabel,
                    'state' => $normalizedState,
                    'connected_at' => $now,
                    'last_seen_at' => $now,
                    'expires_at' => $expiresAt,
                ]);
            }

            // Throttle UserPresenceRecord writes to at most once every 30s unless newly created
            $record = UserPresenceRecord::query()->find($user->id);
            if ($record === null) {
                UserPresenceRecord::create([
                    'user_id' => $user->id,
                    'last_seen_at' => $now,
                    'last_seen_visibility' => 'university',
                    'availability_status' => 'available',
                    'email_visibility' => 'university',
                ]);
            } elseif ($record->last_seen_at === null || $record->last_seen_at->diffInSeconds($now) >= 30) {
                $record->update(['last_seen_at' => $now]);
            }

            return PresenceConnection::query()
                ->where('user_id', $user->id)
                ->where('expires_at', '>', $now)
                ->count();
        });

        $this->invalidateCache($universityId, $membershipId);

        $nowIso = $now->toIso8601ZuluString();
        $broadcastState = $this->resolveAggregateStateForUser((string) $user->id, $now);

        broadcast(new UserPresence(
            universityId: $universityId,
            membershipId: $membershipId,
            userId: (string) $user->id,
            userName: $user->name,
            status: $broadcastState,
            lastSeenAtUtc: $nowIso,
            isOnline: $activeCount > 0,
            activeConnections: $activeCount,
        ))->toOthers();

        return [
            'membership_id' => $membershipId,
            'user_id' => (string) $user->id,
            'connection_id' => $connectionId,
            'device_id' => $deviceId,
            'status' => $broadcastState,
            'is_online' => $activeCount > 0,
            'active_connections' => $activeCount,
            'last_seen_at' => $nowIso,
            'expires_at' => $expiresAt->toIso8601ZuluString(),
        ];
    }

    /**
     * Explicitly remove one device connection; keeps user online if another valid device connection remains.
     *
     * @return array{
     *   membership_id: string,
     *   user_id: string,
     *   connection_id: string,
     *   device_id: string,
     *   status: string,
     *   is_online: bool,
     *   active_connections: int,
     *   last_seen_at: string,
     *   expires_at: string
     * }
     */
    public function disconnect(
        User $user,
        string $universityId,
        string $membershipId,
        string $connectionId,
    ): array {
        $now = now()->utc();

        $remainingCount = DB::transaction(function () use ($user, $connectionId, $now): int {
            PresenceConnection::query()
                ->where('user_id', $user->id)
                ->where(static function ($q) use ($connectionId, $now): void {
                    $q->where('connection_id', $connectionId)
                        ->orWhere('expires_at', '<=', $now);
                })
                ->delete();

            UserPresenceRecord::query()->updateOrCreate(
                ['user_id' => $user->id],
                ['last_seen_at' => $now],
            );

            return PresenceConnection::query()
                ->where('user_id', $user->id)
                ->where('expires_at', '>', $now)
                ->count();
        });

        $this->invalidateCache($universityId, $membershipId);

        $status = $remainingCount > 0
            ? $this->resolveAggregateStateForUser((string) $user->id, $now)
            : 'offline';
        $nowIso = $now->toIso8601ZuluString();

        broadcast(new UserPresence(
            universityId: $universityId,
            membershipId: $membershipId,
            userId: (string) $user->id,
            userName: $user->name,
            status: $status,
            lastSeenAtUtc: $nowIso,
            isOnline: $remainingCount > 0,
            activeConnections: $remainingCount,
        ))->toOthers();

        return [
            'membership_id' => $membershipId,
            'user_id' => (string) $user->id,
            'connection_id' => $connectionId,
            'device_id' => '',
            'status' => $status,
            'is_online' => $remainingCount > 0,
            'active_connections' => $remainingCount,
            'last_seen_at' => $nowIso,
            'expires_at' => $nowIso,
        ];
    }

    /**
     * Remove all stale expired presence connections globally (scheduled cleanup).
     */
    public function pruneExpiredConnections(): int
    {
        return PresenceConnection::query()
            ->where('expires_at', '<=', now()->utc())
            ->delete();
    }

    /**
     * Compute real-time presence snapshot for a batch of university memberships,
     * respecting active connections, privacy rules, and user blocks.
     *
     * @param  list<string>  $membershipIds
     * @return array<string, array{
     *   status: string,
     *   is_online: bool,
     *   last_seen_at: string|null,
     *   last_seen_label: string,
     *   availability_status: string,
     *   active_connections: int,
     *   hidden_by_privacy: bool
     * }>
     */
    public function snapshotForMemberships(
        string $universityId,
        ?string $viewerMembershipId,
        array $membershipIds,
        string $displayTimezone = 'Asia/Dhaka',
    ): array {
        $uniqueIds = array_values(array_unique(array_filter($membershipIds)));
        if ($uniqueIds === []) {
            return [];
        }

        $now = now()->utc();

        $memberships = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $universityId)
            ->whereIn('id', $uniqueIds)
            ->get(['id', 'user_id', 'university_id'])
            ->keyBy('id');

        $userIds = $memberships->pluck('user_id')->unique()->values()->all();

        $activeConnections = PresenceConnection::query()
            ->whereIn('user_id', $userIds)
            ->where('expires_at', '>', $now)
            ->get(['user_id', 'state', 'last_seen_at', 'expires_at'])
            ->groupBy('user_id');

        $presenceRecords = UserPresenceRecord::query()
            ->whereIn('user_id', $userIds)
            ->get()
            ->keyBy('user_id');

        $blockedBetween = [];
        if ($viewerMembershipId !== null) {
            $blocks = UserBlock::query()
                ->withoutGlobalScope('university')
                ->where('university_id', $universityId)
                ->where(static function ($q) use ($viewerMembershipId, $uniqueIds): void {
                    $q->where(static function ($inner) use ($viewerMembershipId, $uniqueIds): void {
                        $inner->where('blocker_membership_id', $viewerMembershipId)
                            ->whereIn('blocked_membership_id', $uniqueIds);
                    })->orWhere(static function ($inner) use ($viewerMembershipId, $uniqueIds): void {
                        $inner->whereIn('blocker_membership_id', $uniqueIds)
                            ->where('blocked_membership_id', $viewerMembershipId);
                    });
                })
                ->get(['blocker_membership_id', 'blocked_membership_id']);

            foreach ($blocks as $block) {
                $other = $block->blocker_membership_id === $viewerMembershipId
                    ? $block->blocked_membership_id
                    : $block->blocker_membership_id;
                $blockedBetween[$other] = true;
            }
        }

        $result = [];
        foreach ($uniqueIds as $memberId) {
            $membership = $memberships->get($memberId);
            if ($membership === null) {
                $result[$memberId] = [
                    'status' => 'offline',
                    'is_online' => false,
                    'last_seen_at' => null,
                    'last_seen_label' => 'Offline',
                    'availability_status' => 'available',
                    'active_connections' => 0,
                    'hidden_by_privacy' => false,
                ];
                continue;
            }

            $isSelf = $viewerMembershipId !== null && $viewerMembershipId === $memberId;
            $isBlocked = ! $isSelf && isset($blockedBetween[$memberId]);
            /** @var UserPresenceRecord|null $record */
            $record = $presenceRecords->get($membership->user_id);
            $visibility = $record?->last_seen_visibility ?? 'university';
            $availability = $record?->availability_status ?? 'available';

            if ($isBlocked || (! $isSelf && $visibility === 'nobody')) {
                $result[$memberId] = [
                    'status' => 'offline',
                    'is_online' => false,
                    'last_seen_at' => null,
                    'last_seen_label' => 'Last seen hidden',
                    'availability_status' => $isBlocked ? 'unavailable' : $availability,
                    'active_connections' => 0,
                    'hidden_by_privacy' => true,
                ];
                continue;
            }

            $conns = $activeConnections->get($membership->user_id);
            $connCount = $conns !== null ? $conns->count() : 0;
            $isOnline = $connCount > 0;

            $status = 'offline';
            $latestActivity = $record?->last_seen_at;

            if ($isOnline && $conns !== null) {
                $hasOnline = $conns->contains(static fn (PresenceConnection $c): bool => $c->state === 'online');
                $status = $hasOnline ? 'online' : 'away';
                $maxConnSeen = $conns->max('last_seen_at');
                if ($maxConnSeen instanceof Carbon && ($latestActivity === null || $maxConnSeen->gt($latestActivity))) {
                    $latestActivity = $maxConnSeen;
                }
            }

            $lastSeenIso = $latestActivity?->utc()->toIso8601ZuluString();

            $result[$memberId] = [
                'status' => $status,
                'is_online' => $isOnline,
                'last_seen_at' => $lastSeenIso,
                'last_seen_label' => $this->formatLastSeenLabel($isOnline, $status, $latestActivity, $displayTimezone),
                'availability_status' => $availability,
                'active_connections' => $connCount,
                'hidden_by_privacy' => false,
            ];
        }

        return $result;
    }

    public function getOrCreatePrivacySettings(string $userId): UserPresenceRecord
    {
        return UserPresenceRecord::query()->firstOrCreate(
            ['user_id' => $userId],
            [
                'last_seen_visibility' => 'university',
                'availability_status' => 'available',
                'email_visibility' => 'university',
            ],
        );
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function updatePrivacySettings(string $userId, array $data): UserPresenceRecord
    {
        $record = $this->getOrCreatePrivacySettings($userId);
        $record->fill(array_intersect_key($data, array_flip([
            'last_seen_visibility',
            'availability_status',
            'email_visibility',
        ])));
        $record->save();

        return $record;
    }

    public function formatLastSeenLabel(
        bool $isOnline,
        string $status,
        ?Carbon $lastSeenUtc,
        string $displayTimezone = 'Asia/Dhaka',
    ): string {
        if ($isOnline) {
            return $status === 'away' ? 'Away' : 'Active now';
        }

        if ($lastSeenUtc === null) {
            return 'Offline';
        }

        $nowUtc = now()->utc();
        $diffSeconds = max(0, (int) $lastSeenUtc->diffInSeconds($nowUtc));

        if ($diffSeconds < 60) {
            return 'Active just now';
        }

        $diffMinutes = intdiv($diffSeconds, 60);
        if ($diffMinutes < 60) {
            return $diffMinutes === 1 ? 'Active 1 minute ago' : "Active {$diffMinutes} minutes ago";
        }

        $diffHours = intdiv($diffMinutes, 60);
        if ($diffHours < 24) {
            return $diffHours === 1 ? 'Active 1 hour ago' : "Active {$diffHours} hours ago";
        }

        $tz = $displayTimezone !== '' ? $displayTimezone : 'Asia/Dhaka';
        $localSeen = $lastSeenUtc->copy()->setTimezone($tz);
        $localNow = $nowUtc->copy()->setTimezone($tz);

        if ($localSeen->isYesterday() || $localNow->copy()->subDay()->isSameDay($localSeen)) {
            return 'Active yesterday';
        }

        return 'Last active on '.$localSeen->format('M j, Y');
    }

    private function resolveAggregateStateForUser(string $userId, Carbon $now): string
    {
        $conns = PresenceConnection::query()
            ->where('user_id', $userId)
            ->where('expires_at', '>', $now)
            ->pluck('state');

        if ($conns->isEmpty()) {
            return 'offline';
        }

        return $conns->contains('online') ? 'online' : 'away';
    }

    private function invalidateCache(string $universityId, string $membershipId): void
    {
        Cache::forget("presence:{$universityId}:{$membershipId}");
    }
}
