# UniChat — Academic Routine System Test Report

**Date:** 2026-12-12  
**Scope:** Parts 7, 8, and 9 (Student Timetable, Teacher Teaching Routine, University Admin Routine Management, Conflict Detection & Audited Override, and Routine Change Notifications)

---

## 1. Database Schema & Backend Implementation

- **Migration:** `apps/backend/database/migrations/2026_12_12_170200_create_academic_routines_tables.php`
  - `academic_routines`: university-scoped & semester-scoped container (`draft` | `published` | `archived`, `published_at`, creator/updater audit columns).
  - `routine_entries`: normalized schedule slots linked to `academic_routine_id`, `semester_id`, `course_offering_id`, `course_id`, `teacher_membership_id`, `section_code`, `day_of_week`, `start_time`, `end_time`, `room_number`, `building`, `entry_type`, `notes`, and `conflict_override_reason`.
- **Conflict Detection Engine (`RoutineService::detectConflicts`):**
  - Uses half-open interval overlap logic (`start < existingEnd && existingStart < end`) within the same university, semester, and day of week across non-archived routines.
  - Detects:
    1. `teacher_conflict` (same teacher double-booked)
    2. `classroom_conflict` (same room & building double-booked)
    3. `section_conflict` (same section double-booked)
    4. `duplicate_entry` (identical course offering + day + start time)
  - Rejects conflicting writes with `422 SCHEDULE_CONFLICT` and structured `error.fields.conflicts`, unless an authorized administrator submits `override_conflicts: true` with a non-empty `override_reason`, which writes an immutable `AuditLog` (`routine.conflict_overridden`).
- **Notifications:** Publishing or updating a published routine automatically dispatches `NotificationType::RoutineUpdated` via `NotificationDispatcherService` to all affected enrolled students and assigned teachers.
- **API Endpoints (`/api/v1/routines`):**
  - `GET /api/v1/routines/student` — student's enrolled published timetable with `today_day`, `current_class`, `next_class`, `today_classes`, `weekly_grid`, and `breaks_by_day`.
  - `GET /api/v1/routines/teacher` — teacher's published teaching timetable.
  - `GET/POST/PATCH/DELETE /api/v1/routines`, `POST /api/v1/routines/{id}/publish`, `GET /api/v1/routines/{id}/conflicts`, `POST/PATCH/DELETE /api/v1/routines/{id}/entries`.

---

## 2. Frontend UI Implemented

- **Student Routine (`apps/web/src/app/routine/page.tsx`):**
  - Added **Routine** link to `AppShell` desktop sidebar and mobile navigation bar (English & Bangla labels).
  - Weekly Timetable Grid, Daily View (with break time banners), and List View.
  - Today highlight, Current Class live banner, Next Class countdown, Search & Class Type filter, Print / Export PDF (`window.print()`), and Download Routine as PNG (HTML5 Canvas export).
- **Teacher Routine (`apps/admin/src/app/teacher/routine/page.tsx`):**
  - Added **My Routine** to Teacher Dashboard navigation.
  - Displays Today's Classes, Current Class, Next Class countdown, Weekly Teaching Grid, List view, and Print / PDF.
- **University Admin Routine Management (`apps/admin/src/app/university-admin/routines/page.tsx`):**
  - Added **Class Routines** to University Admin navigation.
  - Create draft routines, add/delete class entries by Course Offering, Day, Start/End Time, Room, Building, Type; publish & notify; live schedule conflict banner + authorized override with audit log reason.

---

## 3. Automated Test & Build Results (`AcademicRoutineTest`)

| Verification Check | Command / Case | Result | Details |
| :--- | :--- | :--- | :--- |
| Full PHPUnit Suite | `cd apps/backend && php artisan test` | **PASS** | `64/64` tests passing (`703` assertions) |
| Create routine & non-overlapping slots | `POST /api/v1/routines`, `POST /routines/{id}/entries` | **PASS** | 2 slots + 30-minute break computed cleanly |
| Teacher / Classroom / Section conflicts | Overlapping slot returns `422 SCHEDULE_CONFLICT` | **PASS** | Verified `teacher_conflict`, `classroom_conflict`, and `section_conflict` |
| Authorized conflict override + audit | `override_conflicts: true` + `override_reason` | **PASS** | Entry saved & `AuditLog` (`routine.conflict_overridden`) created |
| Publish & notify affected users | `POST /api/v1/routines/{id}/publish` | **PASS** | Dispatched `2` `routine_updated` notifications (student + teacher) |
| Student routine scoping | `GET /api/v1/routines/student` | **PASS** | Returned only enrolled offering's `2` classes + `30` min Monday break |
| Teacher routine scoping | `GET /api/v1/routines/teacher` | **PASS** | Returned all `3` assigned teaching sessions |
| Role & cross-university isolation | Student create (`403`) & UnivB admin read (`403`) | **PASS** | Strict tenant and RBAC enforcement verified |
| Next.js Web & Admin Builds | `npm run build --workspace=@unichat/web` & `@unichat/admin` | **PASS** | `/routine`, `/teacher/routine`, `/university-admin/routines` built cleanly |
| Local SQLite Migration & Demo Seed | `php artisan migrate --force` + `DiuDemoSeeder` | **PASS** | Demo Fall 2026 routine seeded cleanly without hardcoded DIU logic |
