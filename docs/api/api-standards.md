# UniChat — API Standards (`/api/v1/`)

All UniChat HTTP endpoints are served under `/api/v1/` and follow a strict, consistent JSON contract consumed by Web, Admin, and Flutter Mobile clients.

---

## 1. Base URL & Headers

- **Base Path**: `/api/v1`
- **Content Type**: `application/json` (strictly enforced; non-JSON API requests return `406` / `415` where applicable).

### Standard Request Headers

| Header | Required | Description |
| :--- | :--- | :--- |
| `Accept` | Yes | `application/json` |
| `Authorization` | Authenticated routes | `Bearer <sanctum_token>` (mobile/API) or Sanctum SPA session cookie (web/admin) |
| `X-University-ID` | All tenant-scoped routes | ULID of the active university context for the request |
| `X-Request-ID` | Optional (server generates UUID if omitted) | End-to-end distributed trace ID echoed in response header and `meta.request_id` |
| `Idempotency-Key` | Recommended on `POST` writes (required on message sends & submissions) | Client-generated UUID preventing duplicate writes on retries |
| `Accept-Language` | Optional | Defaults to `en` |

### Standard Response Headers
- `X-Request-ID`: Echoed or server-generated correlation ID.
- `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` (on `429`).

---

## 2. Standard JSON Envelopes

### 2.1 Single Resource / Action Success
```json
{
  "success": true,
  "message": "University retrieved successfully.",
  "data": {
    "id": "01JH1K3M8A9Z8E5P2Q7R4T6V8W",
    "code": "DEMO-U",
    "name": "Demo University"
  },
  "meta": {
    "request_id": "9f2f9d7c-7f7a-4b4e-8f41-9d2ef0c2c9d1",
    "timestamp_utc": "2026-12-12T06:52:12Z",
    "api_version": "v1",
    "university_id": "01JH1K3M8A9Z8E5P2Q7R4T6V8W"
  }
}
```

### 2.2 Offset Pagination (Catalogs, Admin Tables, Members, Courses)
Query parameters: `?page=1&per_page=25` (default `25`, max `100`).
```json
{
  "success": true,
  "message": "Members retrieved successfully.",
  "data": [],
  "pagination": {
    "type": "offset",
    "current_page": 1,
    "per_page": 25,
    "total": 420,
    "last_page": 17,
    "has_more": true
  },
  "meta": {
    "request_id": "9f2f9d7c-7f7a-4b4e-8f41-9d2ef0c2c9d1",
    "timestamp_utc": "2026-12-12T06:52:12Z",
    "api_version": "v1",
    "university_id": "01JH1K3M8A9Z8E5P2Q7R4T6V8W"
  }
}
```

### 2.3 Cursor Pagination (Messages, Notices, Notifications, Audit Logs)
Query parameters: `?cursor=<opaque_token>&per_page=50` (default `50` for messages, max `100`).
```json
{
  "success": true,
  "message": "Messages retrieved successfully.",
  "data": [],
  "pagination": {
    "type": "cursor",
    "per_page": 50,
    "next_cursor": "eyJpZCI6IjAxSkgxSzNNIn0",
    "prev_cursor": null,
    "has_more": true
  },
  "meta": {
    "request_id": "9f2f9d7c-7f7a-4b4e-8f41-9d2ef0c2c9d1",
    "timestamp_utc": "2026-12-12T06:52:12Z",
    "api_version": "v1",
    "university_id": "01JH1K3M8A9Z8E5P2Q7R4T6V8W"
  }
}
```

### 2.4 Error Response Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The given data was invalid.",
    "fields": {
      "student_id": ["The student ID is already registered in this university."]
    }
  },
  "meta": {
    "request_id": "9f2f9d7c-7f7a-4b4e-8f41-9d2ef0c2c9d1",
    "timestamp_utc": "2026-12-12T06:52:12Z",
    "api_version": "v1",
    "university_id": "01JH1K3M8A9Z8E5P2Q7R4T6V8W"
  }
}
```

---

## 3. Canonical Error Codes & HTTP Statuses

| HTTP | Error Code | Meaning |
| :--- | :--- | :--- |
| `400` | `BAD_REQUEST` | Malformed syntax or invalid query parameter |
| `400` | `TENANT_CONTEXT_REQUIRED` | Missing `X-University-ID` header on a university-scoped endpoint |
| `401` | `AUTH_UNAUTHENTICATED` | Missing, expired, or revoked Sanctum credentials |
| `403` | `TENANT_ACCESS_DENIED` | User does not hold an active membership in the requested university |
| `403` | `FORBIDDEN` | Authenticated tenant member lacks required server-side role/policy permission |
| `404` | `RESOURCE_NOT_FOUND` | Resource does not exist (or exists in another university — never leak existence across tenants) |
| `409` | `CONFLICT` | Duplicate scoped student ID, duplicate enrollment, or invalid state transition |
| `422` | `VALIDATION_FAILED` | Field validation error (`error.fields` populated) |
| `429` | `RATE_LIMITED` | Too many requests (`Retry-After` header included) |
| `500` | `INTERNAL_ERROR` | Unexpected server error (stack traces never exposed in production) |

---

## 4. Planned `/api/v1/` Route Map by Module

| Module | Endpoint Prefix | Auth / Tenant Scope |
| :--- | :--- | :--- |
| Health | `GET /api/v1/health` | Public |
| Authentication | `/api/v1/auth/*` (`register`, `login`, `logout`, `me`, `devices`, `password/*`) | Global (no `X-University-ID` required) |
| Universities | `/api/v1/universities/*` (public directory + active university settings) | Global / Tenant |
| Membership | `/api/v1/memberships/*` (my memberships, join request, verification, role update) | Global (`my`) / Tenant |
| Departments | `/api/v1/departments/*`, `/api/v1/faculties/*` | Tenant (`X-University-ID`) |
| Academic | `/api/v1/programs/*`, `/api/v1/semesters/*`, `/api/v1/batches/*`, `/api/v1/sections/*`, `/api/v1/courses/*`, `/api/v1/course-offerings/*` | Tenant |
| Groups | `/api/v1/groups/*` (list, create, members, mute, read-only) | Tenant |
| Messaging | `/api/v1/groups/{group}/messages/*`, `/api/v1/messages/{message}/*` (edit, delete, reactions, pin, read) | Tenant |
| Notices | `/api/v1/notices/*` (feed, publish, pin, acknowledge) | Tenant |
| Assignments | `/api/v1/assessments/*`, `/api/v1/assessments/{assessment}/submissions/*` | Tenant |
| Calendar | `/api/v1/calendar/events/*`, `/api/v1/calendar/countdowns`, `/api/v1/calendar/reminders/*` | Tenant |
| Notifications | `/api/v1/notifications/*`, `/api/v1/notification-preferences` | Tenant / Global |
| Files | `/api/v1/files/presign-upload`, `/api/v1/files/{file}/confirm`, `/api/v1/files/{file}/download-url` | Tenant |
| Moderation | `/api/v1/moderation/reports/*`, `/api/v1/moderation/mutes/*` | Tenant |
| Administration | `/api/v1/admin/audit-logs`, `/api/v1/admin/imports/*`, `/api/v1/super-admin/universities/*` | Tenant Admin / Super Admin |

---

## 5. Realtime WebSocket Standard (Laravel Reverb)

### Channel Naming Convention
Every broadcast channel MUST include the `universityId` prefix so subscriptions can never cross tenant boundaries:
- `private-university.{universityId}.user.{userId}` — personal notifications, membership status changes, unread counts.
- `private-university.{universityId}.group.{groupId}` — message created/updated/deleted, reaction toggled, message pinned.
- `presence-university.{universityId}.group.{groupId}` — active participants and ephemeral typing indicators.
- `private-university.{universityId}.notices` — live university-wide urgent notice broadcasts.

### Event Naming Convention
Dot-namespaced domain events:
- `message.created`, `message.updated`, `message.deleted`, `message.reaction.updated`
- `notice.published`, `assessment.published`, `deadline.reminder`
- `membership.status.updated`

---

## 6. Timestamps & Filtering Conventions

- All timestamps in request bodies and responses MUST be ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).
- Filtering uses explicit query parameters (`?filter[department_id]=...&filter[priority]=urgent&sort=-created_at`).
- Breaking contract changes require introducing `/api/v2/`; additive nullable fields are allowed within `/api/v1/`.
