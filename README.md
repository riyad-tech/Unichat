# UniChat

Multi-university real-time communication and academic management platform designed for university students, teachers, and administrators across Web, Android, and iOS.

## Architecture Overview

UniChat is organized as a **Modular Monolith** backend with an **API-first (`/api/v1/`)** contract serving multiple clients from a single monorepo:

```text
unichat/
├── apps/
│   ├── backend/          # Laravel 13 (PHP 8.4+, MySQL 8.4, Sanctum, Reverb, Redis, Queues)
│   ├── web/              # Next.js (TypeScript, Tailwind CSS v4) — Student & Teacher Web App
│   ├── admin/            # Next.js (TypeScript, Tailwind CSS v4) — University & Super Admin Console
│   └── mobile/           # Flutter (Dart) — Android & iOS Mobile App
├── packages/
│   ├── api-types/        # Shared TypeScript API envelope, enums, and DTO contracts
│   ├── design-tokens/    # Platform-agnostic design tokens + Tailwind v4 theme
│   └── shared-config/    # Shared TSConfig bases and platform constants
├── infra/
│   └── docker/           # PHP 8.4-FPM and Nginx Docker configuration
└── docs/
    ├── architecture/     # System architecture, modular monolith blueprint, roadmap
    ├── database/         # Multi-university ERD, schema design, tenancy & indexing strategy
    ├── api/              # /api/v1/ standards, envelopes, pagination, realtime WebSocket spec
    ├── security/         # Multi-tenant isolation, RBAC, Sanctum auth, file & audit controls
    └── deployment/       # Local dev, Docker, Nginx, Cloudflare, S3, and FCM operations
```

## Core Platform Guarantees

1. **Multi-University From Day One** — Every university-scoped entity carries a mandatory `university_id` with server-enforced isolation.
2. **Multi-Affiliation Users** — One global `users` identity can hold multiple `university_memberships` across different universities.
3. **Scoped Student Identifiers** — `student_id` uniqueness is enforced per university via `UNIQUE(university_id, student_id)`.
4. **Zero Hardcoded University Logic** — No institution-specific branches exist in application code; DIU is provided strictly as optional demo seed data.
5. **UTC Everywhere Internally** — All database timestamps and API payloads use UTC (`ISO-8601Z`), rendered in `Asia/Dhaka` by default on clients.
6. **Auditability & Security** — Server-side RBAC/policies, private S3 storage with signed URLs, and immutable audit logging for sensitive actions.

## Documentation Index

- [System Architecture](docs/architecture/system-architecture.md)
- [Backend Modular Monolith](docs/architecture/backend-modules.md)
- [Client Architecture (Web, Admin, Mobile)](docs/architecture/client-architecture.md)
- [Development Roadmap](docs/architecture/roadmap.md)
- [Database Design & ERD](docs/database/schema-design.md)
- [API Standards (`/api/v1/`)](docs/api/api-standards.md)
- [Security Standards](docs/security/security-standards.md)
- [Deployment & Infrastructure Guide](docs/deployment/infrastructure-guide.md)
