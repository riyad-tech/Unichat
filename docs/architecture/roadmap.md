# UniChat — Master Development Roadmap

Each phase ends with verifiable automated tests, API contract checks, and cross-tenant security verification before starting the next phase.

---

## Phase 1: Master Project Foundation (Current Phase)
- Environment & toolchain verification.
- Monorepo setup (`apps/`, `packages/`, `docs/`, `infra/`).
- Laravel 13 modular monolith skeleton with 14 module scaffolds, shared kernel, `/api/v1/health`, and base test harness.
- Next.js foundations for `apps/web` and `apps/admin`, plus Flutter project architecture blueprint for `apps/mobile`.
- Complete architecture, database, API, security, and deployment documentation.

---

## Phase 2: Identity, Multi-University Tenancy & Core Governance (Recommended Next)
**Backend**
- Migrations, models, factories, and policies for `Authentication`, `Universities`, `Membership`, and `Administration` (audit logs).
- Sanctum auth endpoints (`/api/v1/auth/register`, `login`, `logout`, `me`, device tokens).
- `ResolveUniversityContext` middleware + `BelongsToUniversity` global scope.
- University onboarding (Super Admin) and membership join/verification flow enforcing `UNIQUE(university_id, student_id)`.
- Optional `DiuDemoSeeder` (strictly isolated in `database/seeders/Demo/`).
- Automated Feature tests including cross-university isolation and role-enforcement test suites.

**Web & Admin**
- Auth flows (sign in, register, multi-university switcher) in `apps/web`.
- Super Admin university management & University Admin membership approval screens in `apps/admin`.

---

## Phase 3: Academic Structure & Automatic Group Provisioning
**Backend**
- `Departments` and `Academic` modules (faculties, departments, programs, semesters, batches, sections, courses, offerings, enrollments).
- `Groups` module with automatic group creation/enrollment synchronization for courses, sections, and batches.
- Bulk CSV import pipeline (queued jobs with row-level validation reporting) for University Admins.

**Web & Admin**
- Academic structure CRUD & enrollment management in `apps/admin`.
- Group directory, course spaces, and member lists in `apps/web`.

---

## Phase 4: Real-Time Messaging & Private File Storage
**Backend**
- `Messaging` module (messages, replies, edits, soft deletes, reactions, read receipts, pinned messages, cursor pagination).
- Laravel Reverb real-time broadcasting on tenant-scoped private/presence channels.
- `Files` module with private S3 pre-signed upload/download URLs, MIME/size validation, and quota checks.
- `Moderation` module (reports, mutes, message takedowns with audit logs).

**Web**
- Telegram-inspired 3-pane real-time messaging interface with optimistic sends, `Idempotency-Key`, live typing/presence indicators, and file previews.

---

## Phase 5: Academic Notices, Assignments, Quizzes & Presentations
**Backend**
- `Notices` module with hierarchical targeting (university/department/batch/section/course), priority levels, pinning, and read acknowledgements.
- `Assignments` module supporting assignments, quizzes, presentations, lab reports, due dates, late-submission policies, private file submissions, and teacher grading/feedback.

**Web**
- Notice board with urgent banners and read receipts.
- Teacher assessment publisher & student submission/countdown workspace.

---

## Phase 6: Smart Academic Calendar, Countdowns & Notifications
**Backend**
- `Calendar` module auto-projecting class schedules, assessment deadlines, exams, and university events.
- Scheduled UTC reminder engine dispatching deduplicated countdown alerts (24h, 6h, 1h, custom).
- `Notifications` module integrating in-app notifications, Reverb live counters, and Firebase Cloud Messaging (FCM) push delivery.

**Web**
- Unified academic calendar (agenda/week/month) in `Asia/Dhaka` (or user preference) + live deadline countdown widgets.

---

## Phase 7: Flutter Mobile App (Android & iOS)
- Bootstrap Flutter workspace (once Flutter/Dart SDK is installed locally).
- Implement authentication, multi-university switcher, offline-cached messaging, Reverb real-time updates, FCM push deep links, notices, assessment countdowns, and calendar.
- Integration testing on Android Emulator and iOS Simulator.

---

## Phase 8: Hardening, Observability & Production Launch
- Load testing (Reverb concurrent connections, MySQL query plans, Redis queue throughput).
- Security penetration audit (IDOR, cross-tenant leakage, S3 URL expiry, rate limits, Cloudflare WAF rules).
- Zero-downtime deployment pipeline, automated MySQL backups, monitoring/alerting, and runbook verification.
