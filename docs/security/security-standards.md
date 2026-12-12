# UniChat — Security Standards & Multi-Tenant Controls

Security in UniChat is enforced **server-side by default** with defense-in-depth across network edge, authentication, tenant isolation, authorization, file handling, and immutable auditing.

---

## 1. Multi-University Tenant Isolation (Zero Cross-Tenant Leakage)

Every university-scoped operation must pass **five independent isolation layers**:

1. **Header & Membership Gate (`ResolveUniversityContext`)**:
   - Tenant endpoints reject requests lacking a valid `X-University-ID` header (`400 TENANT_CONTEXT_REQUIRED`).
   - The middleware verifies the authenticated user has an `active` row in `university_memberships` for that `university_id` (otherwise `403 TENANT_ACCESS_DENIED`).
   - The resolved `University` and `UniversityMembership` are bound into the request container as `UniversityContext`.
2. **Automatic Query Scoping (`BelongsToUniversity` Trait)**:
   - Every university-scoped Eloquent model attaches a global scope filtering `WHERE <table>.university_id = <context.university_id>`.
   - On model creation (`creating` hook), `university_id` is automatically populated from `UniversityContext` and never blindly accepted from client request payloads.
3. **Route Model Binding Safety**:
   - Because global scopes apply during route model binding, requesting `/api/v1/groups/{otherUniversityGroupId}` returns `404 RESOURCE_NOT_FOUND` rather than confirming the resource exists in another university.
4. **Database Composite Integrity**:
   - `UNIQUE(university_id, student_id)` prevents collisions within a university while permitting identical student ID formats across different universities.
   - Composite foreign keys `(university_id, parent_id)` enforce tenant matching at the MySQL storage engine level.
5. **Automated Cross-Tenant Regression Tests**:
   - Every module's Feature test suite MUST include explicit negative tests asserting that a valid member of University A cannot read, mutate, subscribe to Reverb channels of, or download files belonging to University B.

---

## 2. Server-Side RBAC & Authorization Matrix

Client UI hides unauthorized buttons for usability only; **every endpoint enforces a Laravel Policy/Gate server-side**.

| Capability | Super Admin | University Admin | Dept Admin | Teacher | Class Rep | Student |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Create / suspend universities | Yes | No | No | No | No | No |
| Approve memberships & assign roles | Scoped override | University | Department | No | No | No |
| Manage departments / courses / offerings | Scoped override | University | Department | No | No | No |
| Bulk CSV student/enrollment import | Scoped override | University | Department | No | No | No |
| Create/manage course groups | No* | University | Department | Own courses | No | No |
| Publish official notices | Platform only | University | Department | Own courses | Section (if enabled) | No |
| Create/grade assignments & quizzes | No* | Audit view | Audit view | Own courses | No | Submit own |
| Moderate messages & mute members | Scoped override | University | Department | Own courses | Group mod (if granted) | Report only |
| Read university audit logs | All | University | Department | No | No | No |

*\*Super Admins operate in the platform administration plane (`/api/v1/super-admin/*`); any break-glass inspection of tenant data requires explicit audit reason logging.*

---

## 3. Authentication & Session Hardening

- **Password Hashing**: Argon2id (`PASSWORD_ARGON2ID`) with strong cost parameters; minimum 10-character password policy with breached-password check in production.
- **Laravel Sanctum**:
  - **Mobile (`apps/mobile`)**: Personal Access Tokens stored strictly in iOS Keychain / Android Keystore (`flutter_secure_storage`), bound to `user_devices`, with explicit token expiration, rotation on refresh, and instant per-device revocation.
  - **Web & Admin (`apps/web`, `apps/admin`)**: Sanctum SPA stateful cookies (`HttpOnly`, `Secure`, `SameSite=Lax`, CSRF cookie) or short-lived scoped tokens over TLS—never storing long-lived credentials in `localStorage`.
- **Rate Limiting (Redis-backed)**:
  - Auth endpoints (`login`, `register`, `password-reset`): strict IP + email throttling (e.g., 5 attempts/minute + exponential lockout).
  - Messaging endpoints: burst-tolerant per-membership throttle to prevent group flooding.
  - File presign endpoints: per-membership hourly quota & bandwidth cap.

---

## 4. Private File Storage Security (S3-Compatible)

- **Zero Public Buckets**: The S3 bucket MUST block all public access.
- **Tenant-Prefixed Object Keys**: `universities/{university_id}/{module}/{year}/{month}/{ulid}.{ext}` — never use raw user-supplied filenames in S3 keys.
- **Pre-Signed Upload Flow**:
  1. Client requests `POST /api/v1/files/presign-upload` with `original_name`, `mime_type`, `size_bytes`, and `checksum_sha256`.
  2. Server validates MIME allowlist, size limit (default 25 MB), and university storage quota, creates a `pending` `file_objects` row, and returns a short-lived (5 min) pre-signed `PUT` URL constrained by `Content-Type` and `Content-Length`.
  3. Client uploads directly to S3 and calls `POST /api/v1/files/{id}/confirm`.
  4. Async worker verifies actual object size/MIME magic bytes and runs malware scanning hook before marking `clean`.
- **Pre-Signed Download Flow**:
  - Client calls `GET /api/v1/files/{id}/download-url`.
  - Server checks `UniversityContext` + resource policy (group member / enrolled student / authorized teacher) and returns a short-lived (60–180 sec) signed `GET` URL with `Content-Disposition: attachment` for non-image documents.

---

## 5. Mandatory Audit Logging Policy

The `audit_logs` table is **append-only** (no `UPDATE` or `DELETE` application permissions). All critical operations MUST emit a structured audit record containing `actor_user_id`, `university_id`, `action`, `auditable_type/id`, `before_json`, `after_json`, `ip_address`, `user_agent`, `request_id`, and `created_at (UTC)`.

### Operations Requiring Mandatory Audit Logs
- Authentication: login failure bursts, password reset, MFA changes, device revocation, super-admin login.
- Governance: university creation/suspension/settings change, domain verification.
- Membership & RBAC: membership approval/rejection/suspension, role changes, student ID reassignment.
- Academic: bulk CSV imports, grade overrides, assessment deletion after submissions exist.
- Moderation: message deletion by moderator, user mute/unmute, report resolution.
- Data Access: admin exports, break-glass super-admin tenant access.

---

## 6. Web, API & Infrastructure Hardening

- **Mass Assignment Protection**: Every Eloquent model uses explicit `$fillable` allowlists (never `$guarded = []` on tenant/auth models) and `FormRequest::validated()`.
- **Output Sanitization**: Notice/assignment rich content sanitized via strict allowlist; React/Next.js and Flutter text rendering avoid unsafe HTML injection.
- **Security Headers**: Strict-Transport-Security (`HSTS`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and strict `Content-Security-Policy` on web/admin.
- **CORS**: Explicit origin allowlist for `apps/web` and `apps/admin` domains only—never wildcard `*` with credentials.
- **Secrets Management**: Zero secrets committed to Git; `.env` gitignored; production secrets injected via secret manager / CI vault.
