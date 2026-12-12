# UniChat — Frontend & Mobile Client Architecture

UniChat serves three distinct client applications from the monorepo, all bound to the same `/api/v1/` contract and design tokens.

---

## 1. Web Application (`apps/web`)

**Audience**: Students, Class Representatives, Teachers, and Academic Staff.  
**Stack**: Next.js (App Router), TypeScript (strict), Tailwind CSS v4, `@unichat/api-types`, `@unichat/design-tokens`, `@unichat/shared-config`.

### Layout & UX Paradigm
Inspired by Telegram Web's speed and spatial clarity, adapted for academic productivity:
- **Desktop (3-Pane Workspace)**:
  1. **University Switcher Rail** (far left): Switch active university (`X-University-ID`) with unread counters per university + quick switcher for Messages, Notices, Academic Tasks, and Calendar.
  2. **Navigation / Conversation List** (middle-left): Searchable groups (Course, Section, Batch, Direct, Announcement Channels) with pinned academic items and unread badges.
  3. **Active Workspace Pane** (main): Real-time message stream, notice feed, assignment detail/submission view, or smart calendar with live deadline countdowns.
  4. **Contextual Right Drawer** (collapsible): Group info, pinned notices, shared files, upcoming course deadlines.
- **Mobile Web**: Responsive single-pane drill-down with bottom navigation bar.

### Frontend Folder Structure (`apps/web/src/`)
```text
src/
├── app/
│   ├── (auth)/              # Login, register, verify email, password reset
│   ├── (workspace)/         # Authenticated multi-university shell
│   │   ├── chat/            # Real-time group & direct messaging
│   │   ├── notices/         # Official academic notices
│   │   ├── assessments/     # Assignments, quizzes, presentations & countdowns
│   │   ├── calendar/        # Smart academic calendar
│   │   └── settings/        # Profile, timezone (default Asia/Dhaka), devices
│   ├── layout.tsx
│   └── globals.css          # Tailwind v4 + @unichat/design-tokens/theme.css
├── components/              # Shared UI primitives & layout shells
├── features/                # Domain-sliced hooks, queries, and components
├── lib/
│   ├── api/                 # Typed fetch wrapper attaching X-University-ID & X-Request-ID
│   ├── realtime/            # Laravel Reverb / Echo WebSocket client manager
│   └── time/                # UTC-to-local (default Asia/Dhaka) formatting & countdowns
└── providers/               # Auth, UniversityContext, Theme, Realtime providers
```

---

## 2. Admin Console (`apps/admin`)

**Audience**: Super Administrators (platform-wide) and University / Department Administrators (tenant-scoped).  
**Stack**: Next.js (App Router), TypeScript (strict), Tailwind CSS v4, shared monorepo packages.

### Separation Rationale
Separating `apps/admin` from `apps/web` allows:
- Independent deployment on a restricted subdomain (e.g., `admin.unichat.app`) with stricter Cloudflare Access / WAF rules.
- Smaller client bundles for students and teachers.
- Distinct navigation tailored to governance workflows:
  - **Super Admin plane**: Create/suspend universities, assign initial university admins, monitor platform audit logs, manage system announcements.
  - **University Admin plane**: Approve student/teacher memberships, bulk CSV imports, configure departments/programs/batches/sections/courses, review moderation reports, inspect university audit logs.

---

## 3. Mobile Application (`apps/mobile`)

**Audience**: Students and Teachers on Android and iOS.  
**Stack**: Flutter (Dart 3.x), Feature-First Clean Architecture.

### Recommended Flutter Stack (to be pinned once Flutter SDK is installed)
- **State Management**: `flutter_riverpod` (compile-safe, testable, handles multi-university context cleanly)
- **Routing**: `go_router` (deep linking from FCM push notifications directly into a group message, notice, or assignment)
- **Networking**: `dio` with interceptors for Bearer token, `X-University-ID`, `X-Request-ID`, and standardized `ApiErrorResponse` parsing
- **Secure Credentials**: `flutter_secure_storage` (Keychain on iOS, EncryptedSharedPreferences/Keystore on Android)
- **Realtime WebSocket**: Pusher/Reverb-compatible WebSocket client with exponential backoff reconnection
- **Push Notifications**: `firebase_core` + `firebase_messaging` + `flutter_local_notifications`
- **Local Offline Cache**: `drift` (SQLite) for instant message history, cached notices, and offline deadline countdowns
- **Timezone**: `timezone` package storing UTC internally and defaulting display to `Asia/Dhaka`

### Mobile Folder Structure (`apps/mobile/lib/`)
```text
lib/
├── main.dart
├── app/
│   ├── app.dart             # MaterialApp.router + Theme (synced with design-tokens)
│   ├── router.dart          # Deep-linkable routes
│   └── theme/               # Generated/mirrored tokens from packages/design-tokens
├── core/
│   ├── config/              # API base URL, Reverb WS config, timezone defaults
│   ├── network/             # API client, interceptors, envelope parser
│   ├── realtime/            # Reverb connection lifecycle & channel subscriptions
│   ├── storage/             # Secure token storage & local cache
│   └── time/                # UTC parser & Asia/Dhaka formatter
└── features/
    ├── auth/
    ├── universities/        # Active university switcher & membership state
    ├── groups/
    ├── messaging/
    ├── notices/
    ├── assessments/
    ├── calendar/
    ├── notifications/
    └── profile/
```
