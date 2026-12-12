# UniChat — Academic Planner, Calendar & Reminders API Reference (`/api/v1/calendar/*`)

All endpoints require `auth:sanctum`, `not_suspended`, and **`X-University-ID`** (`ResolveUniversityContext`).

---

## 1. Supported Views & Event Types

- **Calendar Views**: `monthly`, `weekly`, `daily`, `agenda`.
- **Event Types (10)**: `quiz`, `assignment`, `presentation`, `class_test`, `lab_exam`, `midterm`, `final_exam`, `class_schedule`, `university_event`, `personal_reminder`.
- **Anti-Duplication Guarantee**: `academic_calendar_events` enforces `UNIQUE(university_id, source_type, source_id)` (`uq_cal_events_univ_source`), guaranteeing that editing an academic notice updates its existing calendar entry cleanly and never creates duplicate calendar events.
- **Timezone Conversion**: All timestamps are stored in **UTC**. Views accept `?timezone=<IANA_TZ>` (defaulting to user `preferred_timezone` or `Asia/Dhaka`), converting local calendar day boundaries to UTC queries and returning both UTC (`starts_at_utc`, `ends_at_utc`) and localized (`starts_at_display`, `ends_at_display`, `local_date`) fields.

---

## 2. Unified Planner, Tasks & Conflict Detection

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/calendar/view` | Unified planner (`?view=monthly\|weekly\|daily\|agenda&date=YYYY-MM-DD&timezone=Asia/Dhaka&event_type=&saved_only=0&include_personal=1`) returning `summary`, `conflicts`, `days` (grouped by local date), and `events` with `is_overdue`, `countdown`, `is_completed`, `is_saved`, `has_conflict`, `conflicting_event_ids` |
| `GET` | `/api/v1/calendar/tasks` | Upcoming, overdue, completed, or saved tasks (`?status=all\|upcoming\|overdue\|completed\|saved&days_ahead=60&timezone=Asia/Dhaka`) with countdowns & overdue flags |
| `GET` | `/api/v1/calendar/conflicts` | $O(n \log n)$ overlapping schedule conflict detection (`?from=&to=&timezone=&include_personal=1`) |

---

## 3. Academic Calendar Events

| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/calendar/events` | Tenant member | Paginated university academic events (`?from=&to=&event_type=`) |
| `POST` | `/api/v1/calendar/events` | `calendar.manage` | Create academic event (`midterm`, `final_exam`, `lab_exam`, `class_schedule`, `university_event`, etc.) |
| `PATCH` | `/api/v1/calendar/events/{eventId}` | Event creator or Admin | Update event details & reschedule offset-based pending reminders when `starts_at` changes |
| `DELETE` | `/api/v1/calendar/events/{eventId}` | Event creator or Admin | Soft-delete event & cancel pending reminders |
| `POST` | `/api/v1/calendar/events/{eventId}/complete` | Approved member | Toggle/set `is_completed` (automatically syncs `notice_user_states` if event originated from an academic notice) |
| `POST` | `/api/v1/calendar/events/{eventId}/save` | Approved member | Toggle/set `is_saved` (automatically syncs `notice_user_states` if event originated from an academic notice) |

---

## 4. Personal Events, Custom Reminders & Preferences

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/v1/calendar/personal-events[/{eventId}]` | Full CRUD for personal study/deadline events (supports `is_completed`, `is_saved`, and optional `reminder_offset_minutes` auto-scheduling on create) |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/v1/calendar/reminders[/{reminderId}]` | List, create, customize, or delete database-backed UTC reminders for academic notices, academic calendar events, or personal events |
| `GET` / `PUT` | `/api/v1/calendar/reminder-preferences` | Customize default reminder offsets (e.g. `[1440, 180, 30, 0]`), default delivery channel (`push\|in_app\|email`), and `reminders_enabled` flag — respected automatically when new notices publish |

---

## 5. Scheduled Delivery & Idempotency

- `DispatchDueRemindersJob` runs every minute in UTC via `routes/console.php` (`withoutOverlapping()`) and handles `academic_notice`, `academic_calendar_event`, and `personal_event` reminders with atomic `pending -> sent` claim updates and `dedupe_key UNIQUE` constraints.
