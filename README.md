<div align="center">
  <img src="docs/assets/unichat-logo.svg" alt="UniChat Logo" width="88" height="88" />
  <h1>UniChat</h1>
  <p><strong>Multi-University Real-Time Communication &amp; Academic Management Platform</strong></p>
  <p>
    Telegram-inspired messaging meets a Smart Academic Notice Center, Academic Planner, and Multi-Tenant University Governance across Web, Android, and iOS.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Laravel-13-FF2D20?style=flat-square&logo=laravel&logoColor=white" alt="Laravel 13" />
    <img src="https://img.shields.io/badge/PHP-8.4+-777BB4?style=flat-square&logo=php&logoColor=white" alt="PHP 8.4+" />
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Flutter-Android_%26_iOS-02569B?style=flat-square&logo=flutter&logoColor=white" alt="Flutter" />
    <img src="https://img.shields.io/badge/MySQL-8.4-4479A1?style=flat-square&logo=mysql&logoColor=white" alt="MySQL 8.4" />
    <img src="https://img.shields.io/badge/Redis-Queues_%26_Cache-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis" />
    <img src="https://img.shields.io/badge/License-MIT-2563EB?style=flat-square" alt="MIT License" />
  </p>

  <p>
    <a href="#key-features">Features</a> •
    <a href="#system-architecture">Architecture</a> •
    <a href="#quick-start">Quick Start</a> •
    <a href="#demo-accounts">Demo Accounts</a> •
    <a href="#documentation">Documentation</a> •
    <a href="#testing--verification">Testing</a>
  </p>
</div>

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
| **Real-Time Messaging** | Direct chats & academic groups (Course, Section, Department, Announcement, Study, Community), replies, edits, soft delete, reactions, pinned messages, protected file attachments, read receipts, typing indicators, online presence, cursor pagination, and Laravel Reverb private channels. |
| **Smart Academic Notice Center** | Teachers publish one canonical notice to one or multiple target groups (Quiz, Assignment, Presentation, Class Test, Lab Task, Midterm, Final Exam, General). Notices auto-aggregate per student without duplicating content, with live client-side countdowns (`Upcoming`, `Due Soon`, `Urgent`, `Overdue`, `Completed`, `Cancelled`), per-user read/saved/acknowledged state, and queued reminders (`24h`, `3h`, `30m`, `at deadline`). |
| **Academic Planner & Calendar** | Monthly, Weekly, Daily, and Agenda views; automatic deadline sync from academic notices without duplicates; personal reminders, task completion tracking, overdue highlighting, and schedule conflict detection. |
| **Multi-Channel Notifications** | In-app notification center, Firebase Cloud Messaging (Android, iOS, Web Push), and Email delivery via Laravel Queues with idempotency protection, per-category preferences, device token registry, and privacy-safe push payloads. |
| **Authentication & Verification** | Laravel Sanctum token & SPA auth, hashed expiring Email OTP with resend cooldown & rate limiting, student ID card verification workflow, RBAC (`student`, `cr_moderator`, `teacher`, `department_admin`, `university_admin`, `super_admin`), device/session management, and security audit trails. |
| **Multi-Role Portals** | **Student Web App** (`apps/web`, Light/Dark mode, English & Bangla i18n), **Admin & Teacher Console** (`apps/admin` — Super Admin, University Admin, and Teacher dashboards + live Teacher Messages), and **Flutter Mobile App** (`apps/mobile` — Android & iOS). |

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
        MySQL[("MySQL 8.4<br/>42+ ULID Tables")]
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
│   ├── backend/          # Laravel 13 modular monolith (14 domain modules, 42+ ULID tables)
│   ├── web/              # Next.js 15 Student Web App (EN/BN i18n, Light/Dark, Reverb/polling chat)
│   ├── admin/            # Next.js 15 Super Admin, University Admin & Teacher Console
│   └── mobile/           # Flutter (Dart) shared Android & iOS codebase (11 feature modules)
├── packages/
│   ├── api-types/        # Shared TypeScript API envelope, enums, and DTO contracts
│   ├── design-tokens/    # Design tokens and Tailwind CSS v4 theme variables
│   └── shared-config/    # Shared TSConfig presets and platform constants
├── infra/
│   ├── docker/           # Dev & production Dockerfiles (PHP 8.4-FPM, Next.js, Nginx)
│   ├── env/              # Staging & production environment templates
│   ├── nginx/            # Hardened production Nginx virtual hosts
│   ├── php/              # Production OPcache tuning
│   ├── redis/            # Production Redis config
│   ├── logrotate/        # Automated log rotation
│   └── scripts/          # deploy.sh, rollback.sh, backup-mysql.sh, healthcheck.sh
├── docs/                 # Complete architecture, ERD, API, security audit & deployment docs
├── .github/              # CI/CD workflow, PR & Issue templates
└── docker-compose*.yml   # Local, staging, and production Compose stacks
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend API** | Laravel 13, PHP 8.4+, Laravel Sanctum, Laravel Reverb, Laravel Queues |
| **Database & Cache** | MySQL 8.4 (ULID primary keys, strict foreign keys & tenant indexes), Redis |
| **Student Web & Admin** | Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Lucide Icons |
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
# Backend PHPUnit test suite (58 tests / 602 assertions)
cd apps/backend && php artisan test

# Frontend & shared packages TypeScript typecheck
npm run typecheck

# Production Next.js builds
npm run build --workspace=@unichat/web
npm run build --workspace=@unichat/admin

# Flutter unit tests (requires Flutter SDK)
cd apps/mobile && flutter test
```

---

## Documentation

<details open>
<summary><strong>Architecture &amp; Database</strong></summary>

- [System Architecture](docs/architecture/system-architecture.md)
- [Backend Modular Monolith (14 Modules)](docs/architecture/backend-modules.md)
- [Client Architecture (Web, Admin, Mobile)](docs/architecture/client-architecture.md)
- [Development Roadmap](docs/architecture/roadmap.md)
- [Database Schema Design](docs/database/schema-design.md)
- [Entity-Relationship Diagram (Mermaid)](docs/database/er-diagram.md)

</details>

<details open>
<summary><strong>API Reference (<code>/api/v1/</code>)</strong></summary>

- [API Standards, Envelopes &amp; Pagination](docs/api/api-standards.md)
- [Authentication &amp; Verification API](docs/api/auth-and-verification.md)
- [University &amp; Academic Management API](docs/api/university-and-academic-management.md)
- [Groups &amp; Real-Time Messaging API + Reverb Guide](docs/api/groups-and-realtime-messaging.md)
- [Smart Academic Notice Center API](docs/api/smart-notice-center.md)
- [Academic Planner &amp; Calendar API](docs/api/academic-planner-and-calendar.md)
- [Notifications &amp; Firebase Cloud Messaging Guide](docs/api/notifications-and-firebase.md)

</details>

<details open>
<summary><strong>Security &amp; Production Deployment</strong></summary>

- [Security Standards](docs/security/security-standards.md)
- [Production Security &amp; Performance Audit Report](docs/security/production-audit-report.md)
- [Infrastructure Guide](docs/deployment/infrastructure-guide.md)
- [Production Deployment Guide](docs/deployment/production-deployment-guide.md)

</details>

---

## Contributing & Security

- Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
- To report a security vulnerability, follow [SECURITY.md](SECURITY.md).
- Released under the [MIT License](LICENSE).
