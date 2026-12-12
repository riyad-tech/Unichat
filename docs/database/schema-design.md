# UniChat — Complete Database Architecture (Phase 2 Implemented)

See also: [Entity-Relationship Diagrams (Mermaid)](er-diagram.md)

---

## 1. Foundational Database Standards

| Rule | Implementation |
| :--- | :--- |
| **Database Engine** | MySQL 8.4 InnoDB (`utf8mb4`, `utf8mb4_unicode_ci`) |
| **Primary Key Standard** | Consistent `CHAR(26)` **ULID** (`HasUlids`) across all 42 domain tables, `users`, `sessions`, and Sanctum `personal_access_tokens.tokenable_id` |
| **Timezone Standard** | Strictly **UTC** in MySQL (`--default-time-zone=+00:00`) and Laravel (`APP_TIMEZONE=UTC`); display defaults to `Asia/Dhaka` |
| **Tenant Isolation** | Mandatory `university_id` on all institutional tables + `UNIQUE(university_id, id)` parent keys + composite FKs `(university_id, parent_id)` preventing cross-university linking at the DB engine level |
| **Scoped Student IDs** | `UNIQUE(university_id, student_id)` (`uq_student_profiles_univ_student_id`) on `student_profiles` |
| **Duplicate Prevention** | `UNIQUE(university_id, group_id, membership_id)` on `group_memberships`; `UNIQUE(university_id, direct_pair_hash)` on `conversations`; `UNIQUE(university_id, notice_id, membership_id)` on `notice_user_states` |
| **Canonical Notices** | 1 row in `academic_notices` + `N` rows in `notice_target_groups` + separate `notice_user_states` (read/saved/acknowledged) — zero notice duplication per student |
| **Soft Deletes** | Enabled on core domain entities (`users`, `universities`, `faculties`, `departments`, `academic_programs`, `university_memberships`, `student_profiles`, `teacher_profiles`, `academic_years`, `semesters`, `courses`, `course_offerings`, `file_objects`, `groups`, `conversations`, `messages`, `academic_notices`, `academic_tasks`, `task_submissions`, `academic_calendar_events`, `personal_events`) |
| **Audit Immutability** | `audit_logs` and `security_login_logs` are append-only (`created_at` only, no `updated_at`, no soft delete) |
| **Zero Institution Hardcoding** | No DIU logic in migrations, models, or application code; DIU exists strictly in `database/seeders/Demo/DiuDemoSeeder.php` |

---

## 2. Complete Table Catalog (42 Tables Across 30 Domains)

### Migration 01: Users & Authentication (`0001_01_01_000000` & `2026_12_12_065838`)
- `users`: Global multi-university identity (`id ULID`, `name`, `email UNIQUE`, `phone`, `avatar_file_id`, `preferred_timezone DEFAULT 'Asia/Dhaka'`, `is_super_admin`, `status`, `email_verified_at`, `last_login_at`, `password`, soft deletes).
- `password_reset_tokens`, `sessions` (`foreignUlid('user_id')`), `personal_access_tokens` (`ulidMorphs('tokenable')`).

### Migration 02: Universities (`2026_12_12_100100`)
- `universities`: `code UNIQUE`, `slug UNIQUE`, `name`, `short_name`, `primary_domain`, `student_id_pattern`, `default_timezone`, `branding_json`, `settings_json`, `is_active`, soft deletes.
- `university_domains`: `university_id FK`, `domain UNIQUE`, `allowed_role_hint`, `is_verified`, `verified_at`.

### Migration 03: Departments & Programs (`2026_12_12_100200`)
- `faculties`: `UNIQUE(university_id, code)`, `UNIQUE(university_id, id)`.
- `departments`: `UNIQUE(university_id, code)`, `UNIQUE(university_id, id)`, composite FK `(university_id, faculty_id)`.
- `academic_programs`: `UNIQUE(university_id, code)`, `UNIQUE(university_id, id)`, composite FK `(university_id, department_id)`.

### Migration 04: Roles & Permissions (`2026_12_12_100300`)
- `roles`: `scope_key` (`'global'` or `university_id`) + `UNIQUE(scope_key, slug)` preventing duplicate global or tenant roles.
- `permissions`: `slug UNIQUE`, `module`, `name`, `description`.
- `role_permissions`: `PRIMARY KEY(role_id, permission_id)`.

### Migration 05: Memberships, Student/Teacher Profiles & Verifications (`2026_12_12_100400`)
- `university_memberships`: Links one global `user_id` to one `university_id` (`UNIQUE(university_id, user_id)`, `UNIQUE(university_id, institutional_email)`).
- `membership_roles`: Multi-role assignments (`UNIQUE(university_id, membership_id, role_id)`).
- `student_profiles`: Enforces **`UNIQUE(university_id, student_id)`** and **`UNIQUE(university_id, membership_id)`** with composite FKs to `university_memberships`, `departments`, and `academic_programs`.
- `teacher_profiles`: Enforces `UNIQUE(university_id, employee_id)` and `UNIQUE(university_id, membership_id)` with composite FKs.
- `verification_requests`: Tracks pending/approved/rejected institutional identity verifications.

### Migration 06: Academic Years, Semesters, Courses & Enrollments (`2026_12_12_100500`)
- `academic_years`: `UNIQUE(university_id, code)`.
- `semesters`: `UNIQUE(university_id, code)`, composite FK `(university_id, academic_year_id)`.
- `courses`: `UNIQUE(university_id, code)`, composite FK `(university_id, department_id)`.
- `course_offerings`: `UNIQUE(university_id, course_id, semester_id, section_code)`, composite FKs to `courses`, `semesters`, `university_memberships`.
- `course_enrollments`: `UNIQUE(university_id, course_offering_id, membership_id)`.

### Migration 07: Private File Storage & Access Permissions (`2026_12_12_100600`)
- `file_objects`: Private S3 object metadata (`storage_key UNIQUE`, `checksum_sha256`, `visibility`, `scan_status`, `size_bytes`).
- `file_access_permissions`: Fine-grained authorization grants (`UNIQUE(file_object_id, grantee_type, grantee_id)`, optional `expires_at`).

### Migration 08: Groups, Memberships, Invitations & Join Requests (`2026_12_12_100700`)
- `groups`: Academic/course/section/batch/department/club/channel groups with composite FKs.
- `group_memberships`: Enforces **`UNIQUE(university_id, group_id, membership_id)`** preventing duplicate memberships and cross-tenant joins.
- `group_invitations`: Direct member invites and revocable token link invites (`invite_token UNIQUE`).
- `group_join_requests`: Approval queue for moderated groups.

### Migration 09: Conversations, Personal Chats & Messaging (`2026_12_12_100800`)
- `conversations`: Unified group chats (`UNIQUE(university_id, group_id)`) and 1-on-1 personal chats (`UNIQUE(university_id, direct_pair_hash)`).
- `conversation_participants`: Per-user mute, pin, archive, `unread_count`, and `last_read_message_id`.
- `messages`: Threaded `reply_to_message_id` (self-referencing composite FK), `idempotency_key` deduplication (`UNIQUE(university_id, conversation_id, sender_membership_id, idempotency_key)`), stream cursor index `(university_id, conversation_id, id)`.
- `message_edits`: Immutable edit history (`previous_body`, `new_body`, `edited_at`).
- `message_reactions`: `UNIQUE(university_id, message_id, membership_id, emoji)`.
- `message_attachments`: `UNIQUE(university_id, message_id, file_object_id)`.
- `message_read_receipts`: `UNIQUE(university_id, message_id, membership_id)`.

### Migration 10: Canonical Academic Notices (`2026_12_12_100900`)
- `academic_notices`: Single canonical notice record (never duplicated per recipient).
- `notice_target_groups`: `UNIQUE(university_id, notice_id, group_id)` linking one canonical notice to 1..N groups.
- `notice_attachments`: `UNIQUE(university_id, notice_id, file_object_id)`.
- `notice_user_states`: Separate per-member state (`is_read`, `read_at`, `is_saved`, `saved_at`, `is_acknowledged`, `acknowledged_at`) with `UNIQUE(university_id, notice_id, membership_id)`.
- Transactional publishing implemented in `App\Modules\Notices\Actions\PublishAcademicNoticeAction` (`DB::transaction`) and member feed query implemented via `AcademicNotice::scopeVisibleToMembership()`.

### Migration 11: Assignments, Quizzes, Presentations & Submissions (`2026_12_12_101000`)
- `academic_tasks`: Unified model for `assignment`, `quiz`, `presentation`, `lab_report`, and `project` with UTC `due_at`, `late_submission_allowed`, `late_cutoff_at`, `max_score`, `weight_percentage`.
- `academic_task_attachments`: Prompt/rubric files (`UNIQUE(university_id, academic_task_id, file_object_id)`).
- `task_submissions`: `UNIQUE(university_id, academic_task_id, student_membership_id, attempt_number)` with grading score, feedback, and `graded_by_membership_id`.
- `task_submission_files`: Submitted private files (`UNIQUE(university_id, task_submission_id, file_object_id)`).

### Migration 12: Calendar, Personal Events & Reminders (`2026_12_12_101100`)
- `academic_calendar_events`: Institutional/course/deadline events indexed by `(university_id, starts_at, ends_at)` and `(university_id, source_type, source_id)`.
- `personal_events`: User-owned study/personal schedule events with optional `university_id` context.
- `reminders`: Deduplicated (`dedupe_key UNIQUE`) UTC reminder queue indexed by `(status, remind_at)`.

### Migration 13: Notifications, Preferences & Push Devices (`2026_12_12_101200`)
- `user_notifications`: In-app notification inbox indexed by `(user_id, read_at, created_at)`.
- `notification_preferences`: Per-category channel preferences (`in_app`, `push`, `email`, quiet hours) with `UNIQUE(user_id, scope_key, category)`.
- `push_devices`: Android/iOS/Web FCM device registry (`fcm_token UNIQUE`) linked to Sanctum `personal_access_tokens`.

### Migration 14: Audit Logs, Moderation & Security Login Logs (`2026_12_12_101300`)
- `audit_logs`: Append-only operational/compliance trail written by `DatabaseAuditLogger`.
- `moderation_reports`: Abuse reports with assignee/resolver workflow.
- `moderation_actions`: Recorded moderator actions (`warn`, `delete_message`, `mute_group`, `mute_university`, `suspend_membership`, `ban_group`, `restore`, `dismiss`).
- `security_login_logs`: Append-only login success/failure, password reset, token revocation, and lockout event telemetry.

---

## 3. Running Migrations, Seeders & Database Tests

```bash
cd apps/backend
php artisan migrate:fresh --seed
php artisan test
```

*(Note: `CoreRbacSeeder` always runs. `DiuDemoSeeder` runs only in `local`/`testing` environments when `UNICHAT_SEED_DEMO=true` and is isolated inside `database/seeders/Demo/`.)*
