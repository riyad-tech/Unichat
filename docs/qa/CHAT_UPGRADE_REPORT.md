# UniChat — Chat System & Teacher Messaging Upgrade Report

**Date:** 2026-12-12  
**Scope:** Parts 1, 2, 4, 5, and 6 (3-Column Telegram/Dribbble-Inspired Chat Redesign, Student-to-Teacher Messaging, Teacher Dashboard Inbox, Optimistic Grouped Reactions, Message Interactions, and Teacher/Student Profile Panels)

---

## 1. Root Causes Identified Before Upgrade

1. **Basic 2-Column Chat Layout:** Lacked a dedicated right-hand Profile & Conversation Details panel, conversation filters (`All`, `Unread`, `Teachers`, `Groups`), pinned/muted conversation management, date separators, unread dividers, message grouping, and Enter/Shift+Enter multi-line composer.
2. **Incomplete Student-to-Teacher Communication:** Students had no contact directory to discover authorized teachers from their enrolled courses, and `POST /api/v1/conversations/direct` did not enforce student-teacher academic relationship boundaries or block rules.
3. **Incomplete Teacher Inbox:** Teacher Dashboard messages lacked academic context (student ID, department, batch/section, shared course offerings), unread conversation filters, pin/mute preferences, reactions, attachments, reply/edit/delete, and block/report moderation actions.
4. **Broken Reaction Display & Real-Time Sync:**
   - `MessageController::toggleReaction` did not broadcast a WebSocket event (`MessageReactionUpdated`) and did not return grouped counts or reactor names.
   - `MessageController::index` did not eager-load `reactions.membership.user`.
   - Frontend triggered a full conversation reload instead of optimistic updates with rollback, and `apps/admin` rendered no reactions at all.

---

## 2. Backend & Schema Upgrades Implemented

- **Migration:** `apps/backend/database/migrations/2026_12_12_170100_create_presence_and_user_blocks_tables.php` (`user_blocks` with university-scoped composite foreign keys and unique pair constraint).
- **Models & Events:**
  - `UserBlock` (`apps/backend/app/Modules/Messaging/Models/UserBlock.php`)
  - `MessageReactionUpdated`, `MessageUpdated`, `MessageDeleted` broadcast events on private `university.{universityId}.conversation.{conversationId}` channels.
- **API Endpoints (`/api/v1/`):**
  - `GET /api/v1/conversations` — enriched with peer role, department, designation, authorized `student_id`, `shared_courses`, live `presence`, and filters (`unread_only`, `type`, `q`).
  - `GET /api/v1/conversations/contacts` — authorized contact directory (enrolled-course teachers for students; enrolled students for teachers/admins).
  - `POST /api/v1/conversations/direct` — enforces `MessagingService::canInitiateDirectChat()` (enrolled course, co-enrollment, shared active group, or university setting) and rejects blocked/cross-university peers (`403`).
  - `GET /api/v1/conversations/{id}/profile` — privacy-aware Teacher Profile (designation, department, university, courses taught, office room, privacy-filtered official email, availability, online/last seen) and Student Profile (university, department, program, batch, section, staff-only student ID) + shared attachments list.
  - `PATCH /api/v1/conversations/{id}/preferences` — `is_pinned`, `is_muted`, `is_archived`.
  - `POST /api/v1/conversations/{id}/messages/{messageId}/forward` — forwards message & attachment references to an authorized conversation.
  - `POST /api/v1/conversations/{id}/messages/{messageId}/reactions` — toggle, deduplicate, or replace previous reaction (`replace_previous`), returns grouped `reactions_summary` with `users`, broadcasts `MessageReactionUpdated`.
  - `GET/POST/DELETE /api/v1/messaging/blocks` — block/unblock users within university tenant.

---

## 3. Frontend Upgrades Implemented

- **Student Web (`apps/web`):**
  - Redesigned 3-column Telegram/Dribbble-inspired chat interface in `apps/web/src/app/chats/page.tsx`:
    - Deep-slate left sidebar with search, filter pills (`All`, `Unread`, `Teachers`, `Groups`), role badges, online indicators, pinned indicators, unread count pills, and **Teachers** quick-start button.
    - Clean center stream with date separators, unread divider, grouped message bubbles, reply preview with click-to-jump highlight, optimistic grouped emoji reactions (`👍 3 ❤️ 2`) with reactor tooltip and rollback on failure, contextual menu (React, Reply, Copy, Forward, Pin, Edit, Delete with confirmation), attachment upload/download, and 2-row Enter/Shift+Enter composer with emoji picker.
    - Collapsible right `ChatProfileDrawer` (`apps/web/src/components/chat/ChatProfileDrawer.tsx`), `StartTeacherChatModal`, and `ForwardMessageModal`.
    - Voice/Video call buttons intentionally omitted since calling is not implemented.
- **Teacher Dashboard (`apps/admin`):**
  - Upgraded 3-column Teacher Messages workspace at `apps/admin/src/app/teacher/chats/page.tsx` with student ID, department, batch/section, shared course chips, unread filter, pin/mute, mark as read, optimistic reactions, attachments, reply/edit/delete, student directory modal, and right-side Student Profile + Block/Report controls.

---

## 4. Automated Test & Build Results

| Verification Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Feature Suite (`ChatUpgradeAndTeacherMessagingTest`) | `cd apps/backend && php artisan test` | **PASS** | Part of `64/64` tests (`703` assertions, `0` failures) |
| TypeScript Strict Check | `npm run typecheck` | **PASS** | `0` errors across `@unichat/web`, `@unichat/admin`, `@unichat/api-types` |
| Student Web Production Build | `npm run build --workspace=@unichat/web` | **PASS** | `/chats` compiled cleanly (`13/13` static/app routes) |
| Admin & Teacher Console Build | `npm run build --workspace=@unichat/admin` | **PASS** | `/teacher/chats` compiled cleanly (`25/25` routes) |

### Verified Automated Scenarios
1. Student discovers only enrolled-course teacher via `/api/v1/conversations/contacts` and initiates direct chat.
2. Student attempting to message an unrelated teacher receives `403 FORBIDDEN`.
3. Teacher views student conversation with `student_id`, department, `shared_courses`, and `unread_count = 1`, then replies.
4. Unauthorized third-party student and cross-university user receive `403` on private messages and profile endpoints.
5. Multiple users reacting group cleanly into `reactions_summary` with counts and reactor names, prevent duplicates, support changing (`replace_previous`) and removing reactions, and dispatch `MessageReactionUpdated`.
6. Edit, delete, forward, pin/mute preferences, privacy-filtered profiles, and blocking (`403` on blocked message send) all pass.

### Notes on Live Manual Checks
- Automated tests use Laravel's `Event::fake()` and HTTP test harness. End-to-end WebSocket push over Laravel Reverb requires running `php artisan reverb:start` with `NEXT_PUBLIC_REVERB_APP_KEY` configured; when Reverb is absent locally, both `apps/web` and `apps/admin` automatically fall back to 2.5s silent polling.
