# UniChat — Known Issues & Pre-Release Blockers

**Last Updated:** 2026-12-12

---

## Release Blockers (Must Resolve Before Production Go-Live)

### BLOCKER-01: Production Stack (MySQL 8.4 + Redis + Reverb + S3) Not Yet Verified Live
- **Severity:** Critical (Release Gate)
- **Details:** Local workstation lacks Docker and Redis; automated tests ran against SQLite in-memory and `sync` queue driver.
- **Required Action:** Deploy to staging VPS using `docker-compose.staging.yml`, run `php artisan migrate --force && php artisan test` against MySQL 8.4 + Redis, and verify live Reverb WSS + private S3 uploads.

### BLOCKER-02: 100 / 500 / 1,000 Concurrent User Load Test Pending Staging Cluster
- **Severity:** High (Release Gate)
- **Details:** Local ApacheBench tested single-process `php artisan serve` (`134 req/sec`, rate-limited at 120 req/min/IP). True concurrent multi-user throughput, MySQL lock contention, queue latency, and Reverb WebSocket fan-out have not yet been measured at 100/500/1,000 concurrency.
- **Required Action:** Execute `k6` load test against staging cluster with distinct user Bearer tokens and record P50/P95/P99 latency, error rate, and memory usage.

### BLOCKER-03: Flutter Android & iOS Compilation + Live FCM Push Unverified Locally
- **Severity:** High (Mobile Release Gate)
- **Details:** Flutter/Dart SDK and mobile emulators are not installed on this machine, and Firebase config files (`google-services.json`, `GoogleService-Info.plist`) are intentionally excluded from Git.
- **Required Action:** Run `flutter analyze`, `flutter test`, and signed Android `.aab` / iOS `.ipa` builds on CI or a Flutter-equipped build machine; verify real FCM/APNs push notifications on physical devices.

---

## Known Non-Blocking Issues & Technical Debt

### ISSUE-01: Flutter Mobile Feature Parity (Academic Routine & Teacher Contact Picker)
- **Severity:** Medium
- **Status:** Not implemented in `apps/mobile` (Implemented & Verified in `apps/web` and `apps/admin`)
- **Details:** Students on Web (`apps/web`) and Teachers/Admins (`apps/admin`) have full Academic Routine timetables, Teacher Contact Picker, Right Profile Drawer, and Account Deletion UI. `apps/mobile` currently covers Phases 1–11 (Auth, Universities, Verification, Home, Chats, Groups, Notices, Planner, Notifications, Profile, Settings) and should be extended in v1.0.1 to add Mobile Routine, Teacher Contact Picker, Presence Heartbeat, and Account Deletion UI.

### ISSUE-02: `GET /api/v1/conversations` Executes ~40 SQL Queries per Request
- **Severity:** Low / Medium (P2 Performance Optimization)
- **Details:** Measured 40 SQL queries (avg `8.40 ms` locally) due to deep eager-loads across `participants.membership.{user,primaryRole,studentProfile,teacherProfile}`, `PresenceService::snapshotForMemberships`, and `resolveSharedCourseContextMap`.
- **Recommendation:** Cache per-user `PresenceService` snapshots in Redis (15s TTL) and denormalize/select only minimal columns for conversation list previews before scaling beyond 1,000 concurrent chat users.

### ISSUE-03: `/api/v1/health` Shares `throttle:api` (120 req/min/IP)
- **Severity:** Low
- **Details:** Confirmed during ApacheBench load test: hitting `/api/v1/health` >120 times/min from the same IP triggers `429 Too Many Requests`.
- **Recommendation:** Keep a lightweight unthrottled (or higher-limit) internal liveness route for Nginx/Docker healthchecks while keeping `throttle:api` on user-facing endpoints.

### ISSUE-04: Legal Templates Require Organization-Specific Details
- **Severity:** Medium (Store Submission Gate)
- **Details:** `docs/legal/PRIVACY_POLICY.md` and `docs/legal/TERMS_OF_SERVICE.md` contain `[Insert ...]` placeholders for the operating entity's legal name, launch date, and privacy contact email.

### ISSUE-05: Voice/Video Calling Not Implemented
- **Severity:** Informational
- **Details:** Real-time WebRTC voice/video calling is not in v1.0.0 scope; call buttons are intentionally omitted from the Chat UI so no broken UI affordances exist.
