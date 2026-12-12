# UniChat — Groups, Real-Time Messaging & Laravel Reverb Guide (`/api/v1/`)

All messaging and group endpoints require `auth:sanctum`, `not_suspended`, and **`X-University-ID`** (`ResolveUniversityContext`).

---

## 1. Group Management Endpoints (`/api/v1/groups/*`)

Supported group types: `course`, `section`, `batch`, `department`, `announcement_channel`, `study_group`, `club`, `custom`.

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/groups` | Paginated university groups (admins see all; members see joined + discoverable groups) |
| `GET` | `/api/v1/groups/my` | All active academic groups the caller belongs to |
| `POST` | `/api/v1/groups` | Create group + linked conversation + `permissions_json` (`can_send_messages`, `can_send_media`, `can_send_voice`, `can_pin_messages`, `can_invite_members`, `allow_member_reactions`) |
| `PATCH` | `/api/v1/groups/{groupId}` | Update name, description, `is_read_only` (announcement-only), `join_policy`, `permissions_json` (broadcasts `GroupUpdated`) |
| `POST` | `/api/v1/groups/{groupId}/avatar` | Upload private group profile picture (`jpg,jpeg,png,webp`, max 5 MB; broadcasts `GroupUpdated`) |
| `GET` | `/api/v1/groups/{groupId}/avatar` | Authorized download of group profile picture |
| `GET` | `/api/v1/groups/{groupId}/members` | Paginated active group members |
| `POST` | `/api/v1/groups/{groupId}/members` | Batch add approved members (duplicate-safe) |
| `PATCH` | `/api/v1/groups/{groupId}/members/{membershipId}/role` | Assign `admin`, `moderator`, or `member`, or mute/unmute member (broadcasts `GroupUpdated`) |
| `DELETE` | `/api/v1/groups/{groupId}/members/{membershipId}` | Remove member & sync conversation participants |
| `GET` / `POST` / `DELETE` | `/api/v1/groups/{groupId}/invitations[/{id}]` | List, create (direct member or revocable 64-char link token), or revoke invitations |
| `POST` | `/api/v1/groups/{groupId}/join` | Join group (`open_university`, `auto_enrollment`, `approval_required`, `invite_only`) |
| `GET` / `POST` | `/api/v1/groups/{groupId}/join-requests[/{id}/approve\|reject]` | Review pending join requests |

---

## 2. Messaging, Attachments, Typing & Presence Endpoints

| Method | Path | Rate Limit / Pagination | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/conversations` | Offset (`per_page`) | List direct & group conversations with `unread_count` & `last_message` |
| `POST` | `/api/v1/conversations/direct` | — | Find or create 1-on-1 personal chat (`target_membership_id`, duplicate-proof via `direct_pair_hash`) |
| `GET` | `/api/v1/conversations/{id}` | — | Conversation details & participants (authorized participants only) |
| `GET` | `/api/v1/conversations/{id}/messages` | **Cursor** (`?cursor=&per_page=50`) | Load message history in ULID DESC order without full-table scans |
| `GET` | `/api/v1/conversations/{id}/messages/search` | **Cursor** (`?q=...`) | Search messages inside an authorized conversation |
| `POST` | `/api/v1/conversations/{id}/messages` | `30/min` per member | Send text, reply (`reply_to_message_id`), image, PDF, document, or voice (`attachments[]`, max 5 files / 25 MB each); supports **`Idempotency-Key`** header to prevent duplicate sends; dispatches `MessageSent` + queued `DispatchMessageNotificationsJob` |
| `PATCH` | `/api/v1/conversations/{id}/messages/{msgId}` | — | Edit own message (original sender only; records `message_edits` history) |
| `DELETE` | `/api/v1/conversations/{id}/messages/{msgId}` | — | Soft-delete message (sender, group moderator/admin, or university admin; moderator deletions audited) |
| `POST` | `/api/v1/conversations/{id}/messages/{msgId}/reactions` | — | Toggle emoji reaction (`{ "emoji": "👍" }`) |
| `POST` / `DELETE` | `/api/v1/conversations/{id}/messages/{msgId}/pin` | — | Pin or unpin message |
| `GET` | `/api/v1/conversations/{id}/pinned-messages` | — | List pinned messages in conversation |
| `POST` | `/api/v1/conversations/{id}/read` | — | Record read receipt (`{ "message_id": "..." }`), reset `unread_count` to `0`, broadcast `MessageRead` |
| `GET` | `/api/v1/conversations/{id}/attachments/{fileId}` | — | Authorized private attachment download (`Cache-Control: private, no-store`) |
| `POST` | `/api/v1/conversations/{id}/typing` | `60/min` per member | Broadcast ephemeral `UserTyping` (`{ "is_typing": true }`) using 60s cached membership check (**zero DB queries on cache hit**) |
| `POST` | `/api/v1/presence` | — | Heartbeat ephemeral status (`online`, `away`, `offline`, 90s Cache TTL) and broadcast `UserPresence` |
| `GET` | `/api/v1/presence?membership_ids[]=` | — | Fetch online/away/offline snapshot from Cache |

---

## 3. Laravel Reverb Channels & Events

All Reverb channels are authenticated via `POST /broadcasting/auth` with `Authorization: Bearer <sanctum_token>` (or SPA cookie). Server-side callbacks in `routes/channels.php` verify approved university membership AND active group/conversation membership on every subscription.

| Channel Pattern | Type | Broadcast Events (`broadcastAs`) |
| :--- | :--- | :--- |
| `private-university.{universityId}.conversation.{conversationId}` | Private | `.message.sent`, `.message.read`, `.user.typing`, `.group.updated` |
| `presence-university.{universityId}.conversation.{conversationId}` | Presence | Member join/leave presence (`{ id, membership_id, name, role }`) |
| `private-university.{universityId}.group.{groupId}` | Private | `.group.updated` |
| `private-university.{universityId}.presence` | Private | `.user.presence` |
| `presence-university.{universityId}.presence` | Presence | Active online university members |
| `private-university.{universityId}.user.{userId}` | Private | Personal alerts & unread badge refreshes |

---

## 4. Connecting Next.js Web Client (`apps/web`) to Reverb

Install `laravel-echo` and `pusher-js` in `apps/web`, then initialize a single tenant-aware Echo client:

```ts
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

declare global {
  interface Window {
    Pusher: typeof Pusher;
  }
}
window.Pusher = Pusher;

export function createUniChatEcho(token: string, universityId: string) {
  return new Echo({
    broadcaster: 'reverb',
    key: process.env.NEXT_PUBLIC_REVERB_APP_KEY!,
    wsHost: process.env.NEXT_PUBLIC_REVERB_HOST!,
    wsPort: Number(process.env.NEXT_PUBLIC_REVERB_PORT ?? 8080),
    wssPort: Number(process.env.NEXT_PUBLIC_REVERB_PORT ?? 443),
    forceTLS: process.env.NEXT_PUBLIC_REVERB_SCHEME === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${process.env.NEXT_PUBLIC_API_BASE_URL!.replace(/\/api\/v1$/, '')}/broadcasting/auth`,
    auth: {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-University-ID': universityId,
        Accept: 'application/json',
      },
    },
  });
}

// Subscribe to a conversation
const channel = echo.private(`university.${universityId}.conversation.${conversationId}`);
channel
  .listen('.message.sent', (payload: unknown) => { /* append message to state */ })
  .listen('.message.read', (payload: unknown) => { /* update read receipt indicator */ })
  .listen('.user.typing', (payload: unknown) => { /* show typing indicator for 3s */ })
  .listen('.group.updated', (payload: unknown) => { /* refresh group header/permissions */ });
```

> **Note**: When the user switches universities in the left switcher rail, call `echo.disconnect()` and re-initialize with the new `universityId`. Send a `POST /api/v1/presence` (`status: 'online'`) heartbeat every 60 seconds while the tab is visible, and send `status: 'offline'` on logout.

---

## 5. Connecting Flutter Mobile Client (`apps/mobile`) to Reverb

Laravel Reverb implements the **Pusher WebSocket v7 protocol**, so Flutter connects directly via `web_socket_channel` or `pusher_channels_flutter` / `dart_pusher_channels`:

1. **Connect WebSocket URL**:
   `wss://{REVERB_HOST}:{REVERB_PORT}/app/{REVERB_APP_KEY}?protocol=7&client=unichat-flutter&version=1.0&flash=false`
2. **Wait for `pusher:connection_established`** and extract `socket_id`.
3. **Authenticate Private/Presence Channel** via Dio against Laravel:
   ```dart
   Future<String> authorizeChannel({
     required Dio dio,
     required String socketId,
     required String channelName, // e.g. private-university.{uId}.conversation.{cId}
     required String bearerToken,
     required String universityId,
   }) async {
     final response = await dio.post<Map<String, dynamic>>(
       '/broadcasting/auth',
       data: {'socket_id': socketId, 'channel_name': channelName},
       options: Options(headers: {
         'Authorization': 'Bearer $bearerToken',
         'X-University-ID': universityId,
         'Accept': 'application/json',
       }),
     );
     return response.data!['auth'] as String;
   }
   ```
4. **Subscribe** by sending JSON over the WebSocket:
   ```json
   {
     "event": "pusher:subscribe",
     "data": {
       "auth": "<auth_signature_from_step_3>",
       "channel": "private-university.<universityId>.conversation.<conversationId>"
     }
   }
   ```
5. **Handle Incoming Events**: Listen for `message.sent`, `message.read`, `user.typing`, `user.presence`, and `group.updated`. On app resume (`AppLifecycleState.resumed`), reconnect with exponential backoff and reconcile missed messages using cursor pagination (`GET /api/v1/conversations/{id}/messages`).
6. **Send Idempotent Messages**: Generate a UUID per composed message in Flutter and attach it as the `Idempotency-Key` header so mobile retries never create duplicate chat bubbles.
