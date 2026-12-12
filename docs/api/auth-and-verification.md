# UniChat — Authentication & Verification API Reference (`/api/v1/`)

All endpoints return the standard UniChat `/api/v1/` JSON envelope (`success`, `message`, `data` / `error`, `meta.request_id`, `meta.timestamp_utc`).

---

## 1. Account & Membership Status Lifecycle

```text
pending_email ──(Email OTP verified)──► pending_verification ──(Admin approves)──► approved
                                                │                                      │
                                                └──(Admin rejects)──► rejected         └──(Admin suspends)──► suspended ──(Admin unsuspends)──► approved
```

- **Security Rule**: Teacher and Admin privileges are **never** automatically granted based on email domain. Teacher applicants start with least-privilege baseline role (`student`) and `pending_email` status until Email OTP verification AND explicit approval by an authorized administrator.

---

## 2. Public Authentication & Registration Endpoints

| Method | Path | Rate Limit | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register/student` | `10/min` per IP | Register a student account + profile + verification request + Email OTP |
| `POST` | `/api/v1/auth/register/teacher` | `10/min` per IP | Register a teacher application (official university domain required) + Email OTP |
| `POST` | `/api/v1/auth/email/verify-otp` | `10/min` per email+IP | Verify hashed 6-digit Email OTP (`pending_email` → `pending_verification`, notifies university admins) |
| `POST` | `/api/v1/auth/email/resend-otp` | `5/min` + `60s` cooldown | Resend Email OTP (`email_verification`, `password_reset`, `account_recovery`); anti-enumeration safe |
| `POST` | `/api/v1/auth/login` | `20/min` per IP + `5`-attempt lockout (`15m`) | Sign in via Sanctum token (or stateful SPA cookie), register optional push device, log attempt |
| `POST` | `/api/v1/auth/password/forgot` | `5/min` per email+IP | Request hashed password reset OTP (anti-enumeration safe) |
| `POST` | `/api/v1/auth/password/reset` | `5/min` per email+IP | Reset password with OTP, revoke all tokens & push devices |
| `POST` | `/api/v1/auth/account/recovery/request` | `5/min` per email+IP | Request account recovery OTP (blocked for admin-suspended accounts) |
| `POST` | `/api/v1/auth/account/recovery/confirm` | `5/min` per email+IP | Complete account recovery, rotate password, revoke all prior sessions, clear login lockouts |

### `POST /api/v1/auth/register/student` (`application/json` or `multipart/form-data`)
Required fields:
- `name`, `email` (unique), `phone`, `password` (min 8, letters + numbers), `password_confirmation`
- `university_id` (active), `department_id` (scoped to university), `program_id` (scoped to department), `batch`, `student_id` (unique per university & validated against `university.student_id_pattern` if configured)
Optional fields: `section_code`, `preferred_timezone` (default `Asia/Dhaka`), `id_card` (`jpg,jpeg,png,webp,pdf`, max `5 MB`, stored strictly on private disk).

### `POST /api/v1/auth/register/teacher` (`application/json` or `multipart/form-data`)
Required fields:
- `name`, `email` (unique, must match university `primary_domain` or verified `university_domains`), `password`, `password_confirmation`
- `university_id`, `employee_id` (unique per university), `department_id` (scoped to university), `designation`
Optional fields: `phone`, `office_room`, `specialization`, `employment_type` (`full_time|part_time|visiting`), `preferred_timezone`, `id_card` (stored strictly on private disk).

### `POST /api/v1/auth/login`
Request body: `{ "email", "password", "device_name?", "platform?", "fcm_token?", "device_identifier?", "app_version?" }`
Error codes:
- `401 INVALID_CREDENTIALS`
- `403 EMAIL_NOT_VERIFIED`, `403 ACCOUNT_REJECTED`, `403 ACCOUNT_SUSPENDED`
- `429 RATE_LIMITED` (with `Retry-After` header after 5 failed attempts; logged in `security_login_logs`)

---

## 3. Authenticated User, Session, Device & Private ID Endpoints

All require `Authorization: Bearer <token>` (or Sanctum stateful SPA cookie) and non-suspended account (`not_suspended`).

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/auth/me` | Current user profile, multi-university memberships, roles, profiles & latest verification status |
| `POST` | `/api/v1/auth/logout` | Revoke current Sanctum token & deactivate linked push device |
| `POST` | `/api/v1/auth/logout-all` | Revoke all Sanctum tokens & deactivate all push devices (audited) |
| `GET` | `/api/v1/auth/sessions` | List active Sanctum token sessions (with `is_current` indicator) |
| `DELETE` | `/api/v1/auth/sessions/{tokenId}` | Revoke a specific session token & linked push device |
| `DELETE` | `/api/v1/auth/sessions` | Revoke all other sessions except the current token |
| `GET` | `/api/v1/auth/devices` | List registered FCM push devices |
| `POST` | `/api/v1/auth/devices` | Register or refresh an Android/iOS/Web FCM push device |
| `DELETE` | `/api/v1/auth/devices/{deviceId}` | Deactivate a device and revoke its linked session token |
| `POST` | `/api/v1/auth/verification-requests/{id}/id-card` | Upload optional private ID card for a pending verification request |
| `GET` | `/api/v1/auth/verification-requests/{id}/id-card` | Authorized private download for the owning applicant |

---

## 4. University Administration & Verification Review Endpoints

All require `auth:sanctum`, `not_suspended`, **`X-University-ID`** header (`ResolveUniversityContext`), and server-side RBAC policy authorization.

| Method | Path | Authorized Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/verification-requests` | `super_admin`, `university_admin`, `department_admin` (own dept) | Paginated verification queue (`?status=pending&requested_role_slug=teacher`) |
| `GET` | `/api/v1/admin/verification-requests/{id}/id-card` | `super_admin`, `university_admin`, `department_admin` (own dept) | Authorized private download (`Cache-Control: private, no-store`) |
| `POST` | `/api/v1/admin/verification-requests/{id}/approve` | Policy-enforced hierarchy | Approve request, assign verified role, set `approved`, audit & notify |
| `POST` | `/api/v1/admin/verification-requests/{id}/reject` | Policy-enforced hierarchy | Reject request with mandatory `review_notes`, revoke tokens if no other approved membership, audit & notify |
| `POST` | `/api/v1/admin/memberships/{id}/suspend` | `super_admin`, `university_admin`, `department_admin` (dept students/CRs) | Suspend university membership & revoke tokens (mandatory `reason`, audited) |
| `POST` | `/api/v1/admin/memberships/{id}/unsuspend` | Same as suspend | Restore suspended membership to `approved` (audited) |
| `PATCH` | `/api/v1/admin/memberships/{id}/role` | Policy-enforced hierarchy | Assign role (`student`, `class_representative`, `teacher`, `staff`, `department_admin`, or `university_admin` by Super Admin only) |

---

## 5. Super Administration Endpoints

All require `auth:sanctum` + `super_admin` middleware (`is_super_admin === true`).

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/v1/super-admin/users/{userId}/suspend` | Suspend a user platform-wide, immediately revoking all tokens & push devices (audited) |
| `POST` | `/api/v1/super-admin/users/{userId}/unsuspend` | Restore a platform-suspended user to `approved` (audited) |

---

## 6. Security Controls Summary

- **Password Hashing**: `config/hashing.php` defaults to `argon2id` (`rehash_on_login => true`).
- **OTP Protection**: 6-digit CSPRNG OTPs hashed via `Hash::make()`, 10-minute expiry, 60-second resend cooldown, max 5 attempts before invalidation, timing-normalized checks, and uniform error responses to prevent OTP/user enumeration.
- **Brute-Force Protection**: Per-route named `RateLimiter`s + progressive 5-attempt login lockout with `Retry-After` headers and full `security_login_logs` telemetry.
- **Private Verification Documents**: Stored strictly on `storage/app/private` / private S3 (`visibility = private`), never inside `public/`, served exclusively through policy-authorized streamed downloads with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
