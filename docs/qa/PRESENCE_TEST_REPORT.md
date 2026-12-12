# UniChat — Real-Time Presence & Last Seen Test Report

**Date:** 2026-12-12  
**Scope:** Part 3 (Multi-Device Connection Tracking, Online/Offline Transitions, Network Loss Expiry, Last Seen Formatting, and Privacy/Block Enforcement)

---

## 1. Root Causes Identified Before Upgrade

1. **Teachers Always Appeared Offline:** `apps/admin` (`AdminAuthProvider` and `PortalShell`) never sent presence heartbeats to `/api/v1/presence`, so logged-in teachers had no active presence state.
2. **Single-Key Overwrite & Missing Multi-Device Support:** `RealtimeSignalController` previously stored one flat cache key per membership (`presence:{universityId}:{membershipId}`). Logging out or closing one tab immediately marked a multi-device user offline, and cache TTL expiry erased `last_seen_at` entirely.
3. **No Persistent Connection Expiry or Privacy Settings:** There was no `presence_connections` / `user_presences` schema, no `visibilitychange` / `beforeunload` disconnect signaling, and no `last_seen_visibility` or block filtering.

---

## 2. Architecture Implemented

### Database Schema (`2026_12_12_170100_create_presence_and_user_blocks_tables.php`)
- **`user_presences`**: `user_id` (PK), `last_seen_at`, `last_seen_visibility` (`everyone` | `university` | `nobody`), `availability_status` (`available` | `in_class` | `office_hours` | `busy`), `email_visibility` (`university` | `enrolled_students` | `hidden`).
- **`presence_connections`**: `id` (ULID), `user_id`, `university_id`, `membership_id`, `connection_id`, `device_id`, `device_label`, `state` (`online` | `away`), `connected_at`, `last_seen_at`, `expires_at`, with unique `(user_id, connection_id)` and expiry indexes.

### Presence Rules Enforced (`PresenceService`)
- A user is **Online (`is_online: true`) ONLY when at least one row in `presence_connections` has `expires_at > now()`**. No static boolean column is ever trusted.
- **Multi-Device:** Each browser tab / device registers a distinct `(device_id, connection_id)`. Disconnecting one tab leaves the user online if another valid connection remains.
- **Network Loss / Unexpected Tab Close:** Heartbeats refresh a 75s TTL every 25s. If a browser crashes or drops offline without reaching `/presence/disconnect`, `expires_at` passes automatically, transitioning the user to `offline` while preserving `user_presences.last_seen_at`. A scheduled command (`unichat:prune-presence`, every minute) cleans expired rows.
- **Write Throttling:** `user_presences.last_seen_at` writes are throttled to at most once every 30 seconds during active sessions.
- **Human-Readable Labels (`Asia/Dhaka` default):** `Active now`, `Active just now`, `Active 1 minute ago`, `Active N minutes ago`, `Active 1 hour ago`, `Active yesterday`, `Last active on MMM D, YYYY`.
- **Privacy & Blocks:** Users with `last_seen_visibility = nobody` or blocked peers see `is_online: false`, `last_seen_at: null`, `hidden_by_privacy: true`, `last_seen_label: "Last seen hidden"`.
- **Client Heartbeats:** Wired globally in both `apps/web/src/providers/AppProviders.tsx` and `apps/admin/src/providers/AdminAuthProvider.tsx` with `visibilitychange`, `online`, and `keepalive` `pagehide`/`beforeunload` disconnect beacons.

---

## 3. Automated Test Results (`PresenceSystemTest`)

Executed via `cd apps/backend && php artisan test`:

| Test Case | Assertion Verified | Result |
| :--- | :--- | :--- |
| Single device connect | `POST /api/v1/presence/heartbeat` returns `is_online: true`, `active_connections: 1`; peer query returns `Active now` | **PASS** |
| Second device connect | Second `connection_id` increments `active_connections: 2` | **PASS** |
| Partial disconnect (Multi-device) | `POST /api/v1/presence/disconnect` for `tab-1` keeps user `online` with `active_connections: 1` | **PASS** |
| Network loss / TTL expiry | Advancing clock 5 minutes past `expires_at` transitions peer view to `is_online: false`, `status: offline`, `last_seen_label: "Active 5 minutes ago"` | **PASS** |
| Stale connection pruning | `PresenceService::pruneExpiredConnections()` removes expired rows (`count === 0`) | **PASS** |
| Broadcast event | `UserPresence` event dispatched on `university.{id}.presence` | **PASS** |
| Last-seen privacy (`nobody`) | Peer sees `hidden_by_privacy: true` and `Last seen hidden`; user still sees own `is_online: true` | **PASS** |

---

## 4. Remaining Live Manual Verification Checklist
- Open Student Web (`http://localhost:3000/chats`) in Browser A and Teacher Portal (`http://localhost:3001/teacher/chats`) in Browser B to visually verify green online dot transitions when opening/closing tabs and switching networks.
