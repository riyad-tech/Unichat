# UniChat — Smart Academic Notice Center API Reference (`/api/v1/`)

All endpoints require `auth:sanctum`, `not_suspended`, and **`X-University-ID`** (`ResolveUniversityContext`).

---

## 1. Canonical Notice Architecture

- **One Canonical Record**: Teachers publish a single row in `academic_notices` linked to `1..N` groups via `notice_target_groups` (`UNIQUE(university_id, notice_id, group_id)`). Notice content is **never duplicated per student**.
- **Automatic Aggregation**: Any student belonging to one or more targeted groups automatically receives the notice in `/api/v1/notice-center`. Students belonging to multiple targeted groups see the notice **once** with all matching `source_groups` listed, receive **1** notification, and receive **1** set of reminders.
- **Per-User States**: Read, saved, acknowledged, and completed statuses are stored independently per student in `notice_user_states` (`UNIQUE(university_id, notice_id, membership_id)`).

---

## 2. Notice Types & Countdown States

### Supported `notice_type` Values
`quiz` · `assignment` · `presentation` · `class_test` · `lab_task` · `midterm_exam` · `final_exam` · `general_notice`

### Countdown Statuses (`countdown.status`)
| Status | Condition |
| :--- | :--- |
| `cancelled` | `notice.status === 'cancelled'` |
| `completed` | Student marked `user_state.is_completed === true` |
| `overdue` | `deadline_at <= now (UTC)` |
| `urgent` | `0 < remaining_seconds <= 3 hours` |
| `due_soon` | `3 hours < remaining_seconds <= 24 hours` |
| `upcoming` | `remaining_seconds > 24 hours` (or general notice without deadline) |

- All timestamps are stored and returned in **UTC (`ISO-8601Z`)** and rendered in **`Asia/Dhaka`** by default (`countdown.display_timezone`, `countdown.deadline_display`).
- Clients compute local clock offset once from `countdown.server_now_utc` and tick locally via `apps/web/src/lib/time/countdown.ts` (zero per-second database polling).

---

## 3. Teacher / Admin Notice Publishing Endpoints

| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/notices` | `notices.publish` (+ active member of target groups for non-admins) | Publish 1 canonical notice to 1..N target groups, store private `attachments[]`, sync `academic_calendar_events`, broadcast `NoticePublished`, queue `ProcessPublishedNoticeJob` |
| `PATCH` | `/api/v1/notices/{noticeId}` | Author or University/Dept/Super Admin | Edit title, body, type, course, target groups, or `deadline_at`; deadline changes automatically update calendar events, cancel old pending reminders, reschedule `24h / 3h / 30m / 0m` reminders, and notify eligible students |
| `POST` | `/api/v1/notices/{noticeId}/cancel` | Author or University/Dept/Super Admin | Mark `cancelled` with required `reason`, remove calendar event, cancel pending reminders, and notify eligible students |
| `GET` | `/api/v1/notices/{noticeId}/attachments/{fileObjectId}` | Eligible member, author, or admin | Authorized private download (`Cache-Control: private, no-store`) |

---

## 4. Personal Smart Academic Notice Center Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/notice-center` | Aggregated canonical notices across all joined groups with `?filter=`, `?course_id=`, `?group_id=`, `?search=`, `?per_page=` |
| `GET` | `/api/v1/notice-center/{noticeId}` | Full notice details (`title`, `course`, `notice_type`, `teacher`, `source_groups`, `published_at`, `deadline_at`, `attachments`, `countdown`, `status`, `user_state`) |
| `POST` | `/api/v1/notice-center/{noticeId}/read` | Mark notice as read for the current member |
| `POST` | `/api/v1/notice-center/{noticeId}/save` | Toggle or set `{ "is_saved": true\|false }` |
| `POST` | `/api/v1/notice-center/{noticeId}/acknowledge` | Acknowledge notice (also marks read) |
| `POST` | `/api/v1/notice-center/{noticeId}/complete` | Toggle or set `{ "is_completed": true\|false }` (transitions countdown status to `completed`) |

### Supported `?filter=` Values (All 13)
`all` · `quiz` · `assignment` · `presentation` · `class_test` · `exam` (`midterm_exam` + `final_exam`) · `lab_task` · `general` (`general_notice`) · `unread` · `upcoming` · `overdue` · `completed` · `saved`

---

## 5. Reminder Queue & Idempotency Architecture

- Offsets scheduled per eligible user for notices with a future `deadline_at`: **`1440` min (24h)**, **`180` min (3h)**, **`30` min (30m)**, **`0` min (at deadline)**.
- Deterministic `dedupe_key`: `notice:{noticeId}:user:{userId}:offset:{minutes}:dl:{deadlineUnixTimestamp}` (`UNIQUE` in DB).
- Scheduled every minute in UTC via `Schedule::job(new DispatchDueRemindersJob)->everyMinute()->withoutOverlapping()` (also runnable via `php artisan unichat:dispatch-reminders`), using atomic `WHERE status = 'pending' UPDATE status = 'sent'` claims so concurrent workers never double-send.
