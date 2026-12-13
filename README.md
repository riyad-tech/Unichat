<div align="center">
  <img src="docs/assets/unichat-logo.svg" alt="UniChat Logo" width="88" height="88" />
  <h1>UniChat</h1>
  <p><strong>Multi-University Real-Time Communication &amp; Academic Management Platform</strong></p>
  <p>
    A modern, multi-tenant university workspace uniting real-time messaging, multi-device presence, a Smart Academic Notice Center, class routines, assignments &amp; grading, and role-isolated university governance across Web, Android, and iOS.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Laravel-13-FF2D20?style=flat-square&logo=laravel&logoColor=white" alt="Laravel 13" />
    <img src="https://img.shields.io/badge/PHP-8.4+-777BB4?style=flat-square&logo=php&logoColor=white" alt="PHP 8.4+" />
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Flutter-Android_%26_iOS-02569B?style=flat-square&logo=flutter&logoColor=white" alt="Flutter" />
    <img src="https://img.shields.io/badge/MySQL-8.4-4479A1?style=flat-square&logo=mysql&logoColor=white" alt="MySQL 8.4" />
    <img src="https://img.shields.io/badge/Tests-66_Passed_(769_Assertions)-22C55E?style=flat-square" alt="PHPUnit 66 Passed" />
    <a href="https://riyad-tech.github.io/Unichat/"><img src="https://img.shields.io/badge/Live_Demo-GitHub_Pages-EF7E5A?style=flat-square&logo=githubpages&logoColor=white" alt="Live Demo" /></a>
    <img src="https://img.shields.io/badge/License-MIT-20242A?style=flat-square" alt="MIT License" />
  </p>

  <p>
    <a href="https://riyad-tech.github.io/Unichat/"><strong>🚀 Live Student App</strong></a> •
    <a href="https://riyad-tech.github.io/Unichat/admin/teacher/"><strong>👩‍🏫 Live Teacher &amp; Admin Console</strong></a> •
    <a href="#ui-previews">Previews</a> •
    <a href="#key-features">Features</a> •
    <a href="#system-architecture">Architecture</a> •
    <a href="#quick-start">Quick Start</a> •
    <a href="#demo-accounts">Demo Accounts</a> •
    <a href="#documentation">Documentation</a> •
    <a href="#testing--verification">Testing</a>
  </p>
</div>

---

## UI Previews

UniChat uses a unified airy floating-card design system (`#EEF2F6` cool-mist canvas, `#FFFFFF` pure-white rounded cards, `#20242A` charcoal controls, `#EF7E5A` coral conversation highlights, English & Bangla typography, and full Dark Mode) shared consistently across **Student Web**, **Teacher Portal**, **University Admin**, and **Super Admin**.

### 1. 4-Column Real-Time Messaging & Shared Media Workspace
> Slim floating icon rail · Categorized chats with coral active pill · Editorial thread with sky-blue indented replies, optimistic grouped reactions & capsule composer · Shared Videos, Images, Files & Academic Profile.

<p align="center">
  <img src="docs/assets/preview-chat-workspace.svg" alt="UniChat 4-Column Messaging Workspace Preview" width="100%" />
</p>

### 2. Student Dashboard, Live Class Routine, Smart Notice Center & Submissions
> Today's live class tracker, auto-aggregated academic notices with countdowns, student assignment/quiz submissions with PDF uploads, and teacher score & feedback cards.

<p align="center">
  <img src="docs/assets/preview-academic-workspace.svg" alt="UniChat Student Academic Workspace Preview" width="100%" />
</p>

### 3. Unified Multi-Role Administration & Faculty Consoles
> Dedicated role-gated workspaces for Teachers, University Administrators, and Platform Super Admins — all sharing the same slim icon rail, hairline KPI rails, `⌘K` Command Palette, and strict tenant isolation.

<p align="center">
  <img src="docs/assets/preview-portals-overview.svg" alt="UniChat Multi-Role Portals Overview Preview" width="100%" />
</p>

---

## Overview

**UniChat** is a multi-university academic communication platform engineered with strict tenant isolation from day one. Students, teachers, department coordinators, university administrators, and platform super admins collaborate in dedicated workspaces without cross-university data leakage.

- **One Identity, Multiple Universities** — A single global `users` account can hold approved `university_memberships` across multiple institutions.
- **Zero Hardcoded Institution Logic** — University-specific configuration lives in normalized tables; DIU is shipped strictly as optional demo seed data.
- **UTC Internally, Localized on Client** — Every timestamp is persisted in UTC (`ISO-8601Z`) and displayed in `Asia/Dhaka` (or the user's preferred timezone).

---

## Key Features

| Module | Capabilities |
| :--- | :--- |
| **Real-Time Messaging & Presence** | 4-column floating-card chat UI for both Students and Teachers; direct student-to-teacher chats (course-authorized) & academic groups; threaded replies, edits, soft delete, optimistic grouped emoji reactions, forwarding, pinning, protected file attachments, read receipts, typing indicators, multi-device heartbeat/disconnect presence (`Active now`, `Active 2m ago`, privacy controls), and Laravel Reverb private channels. |
| **Smart Academic Notice Center** | Teachers publish one canonical notice (with optional up to 5 file attachments, schedule, pin, and deadline) to one or multiple target groups. Notices auto-aggregate per student without duplicating content, with live client-side countdowns (`Upcoming`, `Due Soon`, `Urgent`, `Overdue`, `Completed`, `Cancelled`), read/saved/acknowledged state, edit/cancel with custom reasons, and accurate student-only read statistics. |
| **Assignments, Quizzes & Grading** | Full end-to-end academic task lifecycle: Teachers create/edit/close assignments, quizzes, presentations, lab reports, and projects with weights & late cutoff rules; Students view enrolled tasks on `/tasks`, submit answers + private file uploads (`PDF/DOCX/PPTX/ZIP/Images`), track attempt history, and see grades & teacher feedback immediately after grading. |
| **Academic Routine & Timetable** | Student weekly/daily/list timetables with live Current Class & Next Class countdowns, breaks, Print/PDF, and PNG export; Teacher teaching schedules; University Admin routine builder with teacher/room/section conflict detection, audited overrides, and automatic student/teacher notifications. |
| **Academic Planner & Calendar** | Monthly, Weekly, Daily, and Agenda views; automatic deadline sync from notices & tasks without duplicates; personal reminders, task completion tracking, overdue highlighting, and schedule conflict detection. |
| **Multi-Channel Notifications** | In-app notification center, Firebase Cloud Messaging (Android, iOS, Web Push), and Email delivery via Laravel Queues with idempotency protection, per-category preferences, device token registry, and privacy-safe push payloads. |
| **Authentication, RBAC & Isolation** | Laravel Sanctum auth, hashed expiring Email OTP with cooldown & rate limiting, student ID card verification workflow, RBAC (`student`, `cr_moderator`, `teacher`, `department_admin`, `university_admin`, `super_admin`), self-service account deletion, session/device revocation, and immutable security/audit logs. |

---

## System Architecture

UniChat follows a **Modular Monolith** architecture with an **API-first (`/api/v1/`)** contract and strict `X-University-ID` tenant scoping.

```mermaid
flowchart LR
    subgraph Clients
        Web["Student Web App<br/>(Next.js 15)"]
        Admin["Admin &amp; Teacher Console<br/>(Next.js 15)"]
        Mobile["Mobile App<br/>(Flutter Android/iOS)"]
    end

    subgraph Edge["Edge &amp; Proxy"]
        CF["Cloudflare / HTTPS"]
        Nginx["Nginx Reverse Proxy"]
    end

    subgraph Backend["Laravel 13 Modular Monolith (/api/v1)"]
        API["REST API (14 Modules)<br/>Sanctum + Tenant Middleware"]
        Reverb["Laravel Reverb<br/>Private WebSocket Channels"]
        Worker["Queue Workers &amp; Scheduler<br/>Reminders / Notices / FCM"]
    end

    subgraph Data["Data &amp; External Services"]
        MySQL[("MySQL 8.4<br/>47 ULID Tables")]
        Redis[("Redis<br/>Cache / Queues / Presence")]
        S3[("Private S3 Storage<br/>Signed Access")]
        FCM["Firebase Cloud Messaging"]
    end

    Web & Admin & Mobile --> CF --> Nginx
    Nginx --> API & Reverb
    API & Reverb & Worker --> MySQL & Redis
    API --> S3
    Worker --> FCM
```

### Monorepo Structure

```text
Unichat/
├── apps/
│   ├── backend/          # Laravel 13 modular monolith (14 domain modules, 47 ULID tables, 200+ /api/v1 routes)
│   ├── web/              # Next.js 15 Student Web App (EN/BN i18n, Light/Dark, 4-col Chat, Routine, Tasks, Planner)
│   ├── admin/            # Next.js 15 Super Admin, University Admin & Teacher Console (unified floating-card UI)
│   └── mobile/           # Flutter (Dart) shared Android & iOS codebase (11 feature modules)
├── packages/
│   ├── api-types/        # Shared TypeScript API envelope, enums, and DTO contracts
│   ├── design-tokens/    # Centralized light/dark CSS tokens (cool-mist, charcoal, coral)
│   └── shared-config/    # Shared TSConfig presets and platform constants
├── infra/                # Dockerfiles, Nginx, PHP OPcache, Redis, logrotate, deploy/rollback/backup scripts
├── docs/                 # Architecture, ERD, API specs, Design System, QA reports, Security & Production guides
├── .github/              # CI/CD workflow, PR & Issue templates
└── docker-compose*.yml   # Local, staging, and production Compose stacks
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend API** | Laravel 13, PHP 8.4+, Laravel Sanctum, Laravel Reverb, Laravel Queues |
| **Database & Cache** | MySQL 8.4 (ULID primary keys, strict foreign keys & tenant indexes), Redis |
| **Student Web & Admin** | Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Lucide Icons, Inter + Noto Sans Bengali |
| **Mobile Apps** | Flutter, Dart, Riverpod, GoRouter, Dio, Flutter Secure Storage, Firebase Messaging |
| **Infrastructure** | Docker, Nginx, Cloudflare, S3-Compatible Private Storage, GitHub Actions CI/CD |

---

## Quick Start

### Prerequisites
- PHP `8.4+` & Composer
- Node.js `20+` & npm
- MySQL `8.4` (or SQLite for rapid local preview) & Redis (optional locally)
- Flutter SDK (for mobile development)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/riyad-tech/Unichat.git
cd Unichat

# Install JS workspace dependencies (web, admin, shared packages)
npm install

# Install Laravel backend dependencies
cd apps/backend
composer install
cp .env.example .env
php artisan key:generate
```

### 2. Migrate & Seed Demo Data

Configure your database in `apps/backend/.env` (MySQL 8.4 or SQLite), then run:

```bash
php artisan migrate
php artisan db:seed --class=CoreRbacSeeder
php artisan db:seed --class=GlobalSettingSeeder
php artisan db:seed --class=DiuDemoSeeder
```

### 3. Run Local Servers

Open three terminals from the repository root:

```bash
# Terminal 1 — Laravel API (http://127.0.0.1:8000)
php apps/backend/artisan serve --host=127.0.0.1 --port=8000

# Terminal 2 — Student Web App (http://localhost:3000)
npm run dev:web

# Terminal 3 — Admin & Teacher Console (http://localhost:3001)
npm run dev:admin
```

### Docker Compose Stack

```bash
docker compose up -d --build
```

---

## Demo Accounts

When seeded with `DiuDemoSeeder` (for local development only — **never deploy demo credentials to production**):

| Role | Portal | Email | Password |
| :--- | :--- | :--- | :--- |
| **Student (CR)** | `http://localhost:3000` | `tanvir.cse@diu.edu.bd` | `Password@123` |
| **Student** | `http://localhost:3000` | `nusrat.cse@diu.edu.bd` | `Password@123` |
| **Teacher** | `http://localhost:3001/teacher` | `farhana.cse@daffodilvarsity.edu.bd` | `Password@123` |
| **University Admin** | `http://localhost:3001/university-admin` | `admin@diu.edu.bd` | `Password@123` |
| **Super Admin** | `http://localhost:3001/super-admin` | `superadmin@unichat.local` | `Password@123` |

---

## Testing & Verification

```bash
# Backend PHPUnit test suite (66 tests / 769 assertions)
cd apps/backend && php artisan test

# Frontend & shared packages TypeScript typecheck
npm run typecheck

# Production Next.js builds (14 web routes + 25 admin routes)
npm run build --workspace=@unichat/web
npm run build --workspace=@unichat/admin

# Flutter unit tests (requires Flutter SDK)
cd apps/mobile && flutter test
```

---

## Documentation

<details open>
<summary><strong>Design System &amp; QA Reports</strong></summary>

- [UniChat Design System Specification](docs/design/UNICHAT_DESIGN_SYSTEM.md)
- [UI/UX Redesign Report](docs/design/UI_REDESIGN_REPORT.md)
- [Chat Upgrade QA Report](docs/qa/CHAT_UPGRADE_REPORT.md)
- [Multi-Device Presence Test Report](docs/qa/PRESENCE_TEST_REPORT.md)
- [Academic Routine Test Report](docs/qa/ROUTINE_TEST_REPORT.md)

</details>

<details open>
<summary><strong>Architecture &amp; Database</strong></summary>

- [System Architecture](docs/architecture/system-architecture.md)
- [Backend Modular Monolith (14 Modules)](docs/architecture/backend-modules.md)
- [Client Architecture (Web, Admin, Mobile)](docs/architecture/client-architecture.md)
- [Development Roadmap](docs/architecture/roadmap.md)
- [Database Schema Design](docs/database/schema-design.md)
- [Entity-Relationship Diagram (Mermaid)](docs/database/er-diagram.md)

</details>

<details>
<summary><strong>API Reference (<code>/api/v1/</code>)</strong></summary>

- [API Standards, Envelopes &amp; Pagination](docs/api/api-standards.md)
- [Authentication &amp; Verification API](docs/api/auth-and-verification.md)
- [University &amp; Academic Management API](docs/api/university-and-academic-management.md)
- [Groups &amp; Real-Time Messaging API + Reverb Guide](docs/api/groups-and-realtime-messaging.md)
- [Smart Academic Notice Center API](docs/api/smart-notice-center.md)
- [Academic Planner &amp; Calendar API](docs/api/academic-planner-and-calendar.md)
- [Notifications &amp; Firebase Cloud Messaging Guide](docs/api/notifications-and-firebase.md)

</details>

<details>
<summary><strong>Security, Legal &amp; Production Release</strong></summary>

- [Final Production Audit](docs/production/FINAL_AUDIT.md)
- [Release Checklist](docs/production/RELEASE_CHECKLIST.md)
- [Known Issues](docs/production/KNOWN_ISSUES.md)
- [Production Deployment Guide](docs/production/DEPLOYMENT_GUIDE.md)
- [Security Standards](docs/security/security-standards.md) &amp; [Incident Response Procedure](docs/security/INCIDENT_RESPONSE_PROCEDURE.md)
- [Privacy Policy](docs/legal/PRIVACY_POLICY.md) · [Terms of Service](docs/legal/TERMS_OF_SERVICE.md) · [Data Retention Policy](docs/legal/DATA_RETENTION_POLICY.md)

</details>

---

## Contributing & Security

- Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
- To report a security vulnerability, follow [SECURITY.md](SECURITY.md).
- Released under the [MIT License](LICENSE).
