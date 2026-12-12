# UniChat — Backend Modular Monolith Architecture

## 1. Directory Structure (`apps/backend`)

The Laravel 13 backend organizes all business domains into 14 isolated modules under `app/Modules/`, supported by a minimal cross-cutting kernel under `app/Shared/`.

```text
apps/backend/
├── app/
│   ├── Shared/
│   │   ├── Audit/            # AuditLogger contract & structured audit payload DTOs
│   │   ├── Context/          # UniversityContext (request-scoped active tenant + membership)
│   │   ├── Enums/            # Cross-module value enums (SystemRole, UniversityRole, etc.)
│   │   ├── Exceptions/       # DomainException & standardized API exception rendering
│   │   ├── Http/
│   │   │   ├── Middleware/   # AttachRequestId, ResolveUniversityContext, EnforceSuperAdmin
│   │   │   └── Responses/    # ApiResponse envelope & pagination builders
│   │   ├── Models/           # BaseModel (ULID), BelongsToUniversity trait + Global Scope
│   │   └── Providers/        # ModuleRegistryServiceProvider
│   └── Modules/
│       ├── Authentication/
│       ├── Universities/
│       ├── Departments/
│       ├── Academic/
│       ├── Membership/
│       ├── Groups/
│       ├── Messaging/
│       ├── Notices/
│       ├── Assignments/
│       ├── Calendar/
│       ├── Notifications/
│       ├── Files/
│       ├── Moderation/
│       └── Administration/
├── database/
│   ├── factories/
│   ├── migrations/
│   └── seeders/
│       ├── DatabaseSeeder.php
│       └── Demo/
│           └── DiuDemoSeeder.php   # Optional demo data only — never required in production
├── routes/
│   ├── api.php                     # Mounts /api/v1 health + module route groups
│   └── channels.php                # Reverb private/presence channel authorization
└── tests/
    ├── Feature/                    # HTTP /api/v1/ integration & cross-tenant isolation tests
    └── Unit/                       # Domain action & policy unit tests
```

---

## 2. Internal Layout of Each Module

Every module follows an identical predictable layout:

```text
app/Modules/<ModuleName>/
├── Actions/                  # Single-purpose write use-cases (e.g., CreateUniversityAction)
├── Contracts/                # Interfaces exposed to other modules
├── DTOs/                     # Immutable typed data transfer objects
├── Events/                   # Domain & broadcast events
├── Http/
│   ├── Controllers/Api/V1/   # Thin invokable/resource controllers
│   ├── Requests/             # FormRequest validation & authorization
│   └── Resources/            # API JSON Resource transformers
├── Jobs/                     # Queued async jobs
├── Listeners/                # Handlers reacting to internal/external module events
├── Models/                   # Eloquent models owned exclusively by this module
├── Policies/                 # Server-side RBAC + tenant-aware authorization policies
├── Providers/                # <ModuleName>ServiceProvider (bindings, policies, routes)
└── Routes/
    └── api_v1.php            # Module-scoped /api/v1/* routes
```

---

## 3. Module Responsibilities & Boundaries

| # | Module | Owned Domain & Tables | Key Responsibilities |
| :- | :--- | :--- | :--- |
| 1 | **Authentication** | `users`, `personal_access_tokens`, `user_devices`, `password_reset_tokens` | Registration, login, token issuance/rotation, MFA readiness, device session management, profile & timezone preferences. |
| 2 | **Universities** | `universities`, `university_domains`, `university_settings` | University registry, onboarding status, email domain rules, configurable student-ID regex, branding & default timezone. |
| 3 | **Departments** | `departments`, `faculties` | Faculty and department hierarchy within each university, department heads/admins. |
| 4 | **Academic** | `academic_programs`, `semesters`, `batches`, `sections`, `courses`, `course_offerings`, `course_enrollments` | Academic structure: programs, terms/semesters, batches, sections, course catalog, instructor assignments, enrollments. |
| 5 | **Membership** | `university_memberships`, `membership_invitations`, `membership_verifications` | Links global users to universities with role, status, scoped `student_id`/`employee_id`, academic placement, and verification workflow. |
| 6 | **Groups** | `groups`, `group_members`, `group_settings` | Telegram-inspired academic groups (direct, course, section, batch, department, club, announcement channel), auto-sync with enrollments, mute/read-only controls. |
| 7 | **Messaging** | `messages`, `message_attachments`, `message_reactions`, `message_reads`, `pinned_messages` | Real-time text/file messages, threaded replies, edits, soft deletes, reactions, read receipts, pinning, search, Reverb broadcasting. |
| 8 | **Notices** | `notices`, `notice_attachments`, `notice_acknowledgements` | Official structured academic notices scoped to university/department/batch/section/course with priority levels, pinning, expiry, and read tracking. |
| 9 | **Assignments** | `assessments`, `assessment_attachments`, `assessment_submissions`, `submission_files` | Assignments, quizzes, presentations, lab reports; due dates, rubrics/max scores, late rules, student submissions, grading feedback. |
| 10 | **Calendar** | `calendar_events`, `event_reminders` | Smart unified academic calendar aggregating class schedules, assignment/quiz/presentation deadlines, exams, holidays, and personal countdown reminders. |
| 11 | **Notifications** | `notifications`, `notification_preferences`, `push_delivery_logs` | Multi-channel notification dispatcher (in-app, Reverb live badge, FCM push, email digest) with quiet hours and per-category preferences. |
| 12 | **Files** | `file_objects`, `file_access_logs` | Private S3 object metadata, pre-signed upload/download generation, SHA-256 checksums, quota enforcement, malware-scan status tracking. |
| 13 | **Moderation** | `content_reports`, `moderation_actions`, `user_mutes` | Abuse reporting, message removal, temporary group/university mutes, spam throttling, escalation workflows. |
| 14 | **Administration** | `audit_logs`, `system_announcements`, `bulk_import_jobs` | Immutable audit trail, Super Admin governance, University Admin dashboards, CSV/Excel bulk student & enrollment imports. |

---

## 4. Inter-Module Communication Rules

To keep the Modular Monolith clean and prevent tight coupling ("distributed monolith" or "big ball of mud"):

1. **No Cross-Module Writes**: Module A must never directly insert/update/delete rows in tables owned by Module B. Instead, Module A invokes a public `Contract` / `Action` owned by Module B or dispatches a Domain Event.
2. **Event-Driven Side Effects**:
   - `AssessmentCreated` (Assignments) → listened to by `Calendar` (creates deadline event + reminder schedule) and `Notifications` (notifies enrolled students).
   - `CourseOfferingCreated` (Academic) → listened to by `Groups` (optionally provisions official course group).
   - `NoticePublished` (Notices) → listened to by `Notifications` (pushes urgent/important alerts) and optionally `Messaging` (posts notice card to linked group).
   - `MembershipApproved` (Membership) → listened to by `Groups` (auto-joins department/batch/section groups) and `Administration` (records audit log).
3. **Shared Kernel Discipline**: Only genuinely cross-cutting primitives (`UniversityContext`, `ApiResponse`, `BelongsToUniversity`, `AuditLogger`) live in `app/Shared/`. Domain business rules never belong in `Shared`.
4. **Module Service Providers**: Each module registers its own `Routes/api_v1.php`, policies, event listeners, and container bindings via `App\Modules\<Name>\Providers\<Name>ServiceProvider`, loaded centrally by `ModuleRegistryServiceProvider`.
