# UniChat — System Architecture

## 1. Architectural Vision

UniChat is a multi-university real-time communication and academic management platform combining the speed and clarity of modern messaging (inspired by Telegram) with structured university workflows: academic groups, official notices, assignments, quizzes, presentations, smart calendars, deadline countdowns, and multi-tier administration.

The platform is designed around five foundational principles:

1. **Modular Monolith Backend**: Single deployable Laravel 13 codebase partitioned into 14 cohesive domain modules with strict internal boundaries. This avoids premature distributed-systems overhead while preserving clean module extraction paths if scale later demands dedicated services.
2. **API-First Contract (`/api/v1/`)**: Web (`apps/web`), Admin (`apps/admin`), and Mobile (`apps/mobile`) are equal first-party clients consuming versioned, strictly typed JSON REST APIs and Laravel Reverb WebSocket channels.
3. **True Multi-University Isolation**: Every institutional record is scoped by `university_id` and protected by multi-layered tenant enforcement. Zero university-specific business logic may be hardcoded anywhere in the codebase.
4. **Multi-Affiliation Identity**: A single global user account can belong to multiple universities simultaneously (for example, a graduate student studying at University A while lecturing part-time at University B).
5. **UTC Core, Local Presentation**: Every database column, queue schedule, webhook, and API payload uses UTC (`ISO-8601` with `Z`). Client applications render timestamps in the user's preferred timezone, defaulting to `Asia/Dhaka` (`UTC+06:00`).

---

## 2. High-Level System Topology

```mermaid
flowchart TB
    subgraph Clients["First-Party Clients"]
        Web["Web App (Next.js + Tailwind v4)"]
        Admin["Admin Console (Next.js + Tailwind v4)"]
        Mobile["Mobile App (Flutter: Android & iOS)"]
    end

    subgraph Edge["Edge & Ingress"]
        CF["Cloudflare (DNS, TLS, WAF, Rate Limiting)"]
        Nginx["Nginx Reverse Proxy & Static Ingress"]
    end

    subgraph AppTier["Laravel 13 Modular Monolith"]
        API["HTTP API /api/v1/* (PHP 8.4-FPM + Sanctum)"]
        Reverb["Laravel Reverb WebSocket Server"]
        Workers["Laravel Queue Workers (Notifications, Deadlines, Files, Audit)"]
        Scheduler["Laravel Scheduler (UTC Cron / Reminders)"]
    end

    subgraph DataTier["Data & Infrastructure Services"]
        MySQL["MySQL 8.4 (Primary Relational Store, UTC)"]
        Redis["Redis (Cache, Queues, Pub/Sub, Rate Limits, Presence)"]
        S3["Private S3-Compatible Object Storage"]
        FCM["Firebase Cloud Messaging (Android/iOS Push)"]
    end

    Web --> CF
    Admin --> CF
    Mobile --> CF
    CF --> Nginx

    Nginx -->|/api/v1/*| API
    Nginx -->|/app (WSS)| Reverb

    API --> MySQL
    API --> Redis
    API --> S3
    Reverb <--> Redis
    Workers --> MySQL
    Workers --> Redis
    Workers --> S3
    Workers --> FCM
    Scheduler --> Redis
```

---

## 3. Multi-University Tenancy Model

### 3.1 Tenancy Strategy: Shared Database with Mandatory `university_id`

UniChat uses a **shared-database, shared-schema** multi-tenant model with mandatory `university_id` columns on all institutional tables.

**Why this model fits UniChat:**
- Users belong to **multiple universities** and switch context seamlessly without separate logins.
- Super Administrators manage onboarding, verification, and cross-platform health from a unified operational plane.
- Academic schemas evolve uniformly across all institutions via standard Laravel migrations.
- MySQL 8.4 composite indexes beginning with `university_id` keep tenant queries fast and localized.

### 3.2 Request Context Resolution Flow

```mermaid
sequenceDiagram
    participant Client
    participant Sanctum as Sanctum Auth Middleware
    participant TenantMW as ResolveUniversityContext
    participant Policy as Module Policy / Gate
    participant Scope as BelongsToUniversity Scope
    participant DB as MySQL 8.4

    Client->>Sanctum: Request + Bearer Token + X-University-ID
    Sanctum-->>Client: 401 if invalid token
    Sanctum->>TenantMW: Authenticated User
    TenantMW->>DB: Verify active UniversityMembership(user_id, university_id)
    TenantMW-->>Client: 403 if not an active member (unless Super Admin route)
    TenantMW->>Policy: Bind UniversityContext(university, membership) into container
    Policy-->>Client: 403 if role/permission denied
    Policy->>Scope: Execute domain action with university_id bound
    Scope->>DB: Query constrained by WHERE university_id = ?
    DB-->>Client: Standard /api/v1/ JSON envelope
```

### 3.3 Strict Non-Hardcoding Rule

- University names, domains, ID formats, grading conventions, and department catalogs are **configuration data** stored in `universities` and related tables—never `if ($university->code === 'DIU')` branches in code.
- Daffodil International University (DIU) is included exclusively inside `apps/backend/database/seeders/Demo/` as optional demonstration seed data.

---

## 4. Real-Time Messaging & Notification Architecture

1. **Active Connections (WebSocket)**: Authenticated clients connect to **Laravel Reverb** over TLS (`wss://`).
2. **Channel Authorization**: Every private/presence channel (`private-university.{universityId}.group.{groupId}`, `private-university.{universityId}.user.{userId}`) is authorized by Laravel using the authenticated user's active membership and group participation.
3. **Message Delivery Pipeline**:
   - Client sends `POST /api/v1/groups/{group}/messages` with an `Idempotency-Key` header.
   - Backend validates membership, mute/read-only rules, and writes the message atomically inside a MySQL transaction.
   - After commit (`ShouldBroadcastAfterCommit`), an event is broadcast to Reverb via Redis.
   - An asynchronous Queue Job fans out push notifications via **Firebase Cloud Messaging (FCM)** to offline/backgrounded mobile devices and unread-counter updates.
4. **Smart Calendar & Deadline Reminders**:
   - Assignments, quizzes, presentations, and exams automatically project into `calendar_events`.
   - The Laravel Scheduler runs every minute in UTC, dispatching due reminder jobs (e.g., 24h, 6h, 1h before deadline) with deduplication keys so reminders are never double-sent.

---

## 5. Timezone & Temporal Architecture

| Layer | Timezone Rule |
| :--- | :--- |
| MySQL 8.4 Server | `--default-time-zone=+00:00` |
| Laravel App (`config/app.php`) | `timezone = 'UTC'` |
| Database Columns | `TIMESTAMP` / `DATETIME` stored strictly in UTC |
| API JSON Payloads | ISO-8601 UTC strings (`2026-12-12T06:52:12Z`) |
| Default User Display Preference | `Asia/Dhaka` (`UTC+06:00`), customizable per user and per university default |
| Deadline Countdowns | Calculated from UTC `due_at` against synchronized server UTC `meta.timestamp_utc` |

---

## 6. Architectural Decision Records (ADRs)

| ID | Decision | Rationale |
| :--- | :--- | :--- |
| **ADR-001** | Modular Monolith in Laravel 13 | Maximizes velocity, transactional consistency across academic + messaging modules, and clean module isolation without distributed transaction complexity. |
| **ADR-002** | ULID (`CHAR(26)`) Primary Keys | Globally unique, non-enumerable across universities, lexicographically time-sortable for MySQL InnoDB B-tree locality, natively supported by Laravel (`HasUlids`). |
| **ADR-003** | Separate `apps/web` and `apps/admin` Next.js Apps | Isolates admin bundles, strict admin auth/RBAC routes, and deployment surfaces from student/teacher web traffic while sharing `@unichat/api-types` and `@unichat/design-tokens`. |
| **ADR-004** | Laravel Sanctum for Auth + Reverb for Realtime | First-party Laravel 13 support, unified channel authentication, zero third-party WebSocket lock-in (Pusher protocol compatible). |
| **ADR-005** | Cursor Pagination for Streams, Offset Pagination for Catalogs | Chat messages, notices, and audit feeds require stable high-volume cursor pagination; admin tables benefit from offset pagination with total counts. |
| **ADR-006** | Private S3 Storage with Pre-Signed URLs | Prevents public URL leakage of academic files/assignments; Laravel authorizes every upload and download per `university_id` and group/course membership before issuing short-lived signed URLs. |
| **ADR-007** | Shared-Schema Tenancy with Mandatory `university_id` | Supports multi-university user memberships natively and simplifies migrations and Super Admin governance. |
