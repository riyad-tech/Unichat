# UniChat — Notification System & Firebase Cloud Messaging (FCM) Guide

---

## 1. Channels & Notification Types

### Delivery Channels (5)
1. **In-App** (`in_app`) — Persisted in `user_notifications` + real-time Reverb broadcast (`notification.created` on `private-university.{universityId}.user.{userId}`).
2. **Android Push** (`android_push`) — Firebase Cloud Messaging HTTP v1 with high-priority Android notification channel (`unichat_messages`, `unichat_academic`).
3. **iOS Push** (`ios_push`) — Firebase Cloud Messaging HTTP v1 with APNs payload (`apns-priority: 10`, `mutable-content: 1`).
4. **Web Push** (`web_push`) — Firebase Cloud Messaging HTTP v1 Webpush urgency headers & deep-link `fcm_options.link`.
5. **Email** (`email`) — Queued Laravel Mailable (`NotificationAlertMail`) when enabled by user preferences.

### Canonical Notification Types (11)
| Type (`notification_type`) | Category | Push Privacy Redaction |
| :--- | :--- | :--- |
| `new_message` | `message` | **Redacted** — raw message body never sent in push/email |
| `new_group_message` | `message` | **Redacted** — raw message body never sent in push/email |
| `new_academic_notice` | `notice` | Safe academic title/summary |
| `assignment_published` | `assessment` | Safe title/summary |
| `quiz_announced` | `assessment` | Safe title/summary |
| `deadline_approaching` | `reminder` | Safe deadline metadata |
| `deadline_changed` | `reminder` | Safe deadline metadata |
| `new_group_invitation` | `group` | Safe group metadata |
| `verification_approved` | `verification` | Safe status update |
| `verification_rejected` | `verification` | Safe status update |
| `university_announcement` | `announcement` | Official university announcement |

---

## 2. Privacy, Idempotency & Reliability Guarantees

- **Zero Private Content Leakage**: `PushPayloadSanitizer` strips all private chat text and non-allowlisted keys before sending to FCM/APNs/Web Push or email; clients receive only routing IDs (`conversation_id`, `university_id`, `notification_id`) and fetch messages over TLS with Sanctum auth.
- **Strict Idempotency**: Both `user_notifications.idempotency_key` and `notification_delivery_logs.idempotency_key` carry `UNIQUE` constraints so retries or fan-out replays never create duplicate notifications or duplicate push deliveries.
- **Automatic Retries & Dead Token Cleanup**: `DeliverPushNotificationJob` and `DeliverEmailNotificationJob` run on the `notifications` queue with 4 attempts and exponential backoff (`10s / 60s / 300s`). When FCM returns `UNREGISTERED` or `INVALID_ARGUMENT`, the offending `push_devices` row is automatically deactivated (`is_active = false`).
- **Manual/Admin Retry**: `POST /api/v1/admin/notifications/retry-failed` or `php artisan unichat:retry-failed-notifications`.

---

## 3. Notification API Endpoints (`/api/v1/`)

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | `auth:sanctum` | Paginated notification center & history (`?category=&type=&unread_only=1&university_id=&per_page=25`) |
| `GET` | `/api/v1/notifications/unread-count` | `auth:sanctum` | Unread counter (`total_unread` + `by_category`) |
| `POST` | `/api/v1/notifications/{notificationId}/read` | `auth:sanctum` | Mark single notification as read |
| `POST` | `/api/v1/notifications/read-all` | `auth:sanctum` | Mark all unread notifications as read (optional `category`, `university_id`) |
| `GET` | `/api/v1/notifications/preferences` | `auth:sanctum` | Retrieve per-category preferences (`global` or `X-University-ID` scope) |
| `PUT` | `/api/v1/notifications/preferences` | `auth:sanctum` | Batch update `in_app_enabled`, `push_enabled`, `email_enabled`, `quiet_hours_start`, `quiet_hours_end` |
| `GET` | `/api/v1/notifications/deliveries` | `auth:sanctum` | Paginated delivery log history across channels |
| `GET` / `POST` / `DELETE` | `/api/v1/notifications/devices[/{id}]` | `auth:sanctum` | Register, list, or revoke Android/iOS/Web FCM device tokens |
| `POST` | `/api/v1/admin/announcements` | University Admin (`X-University-ID`) | Queue `university_announcement` to all approved university members |
| `POST` | `/api/v1/admin/notifications/retry-failed` | University Admin (`X-University-ID`) | Re-queue failed push & email deliveries for active devices |

---

## 4. Firebase Cloud Messaging (FCM) Configuration Guide

### 4.1 Firebase Project Setup
1. Create a Firebase project in the Firebase Console and enable **Firebase Cloud Messaging API (V1)**.
2. **Android (`apps/mobile/android`)**: Register package `app.unichat.mobile`, download `google-services.json` (gitignored — inject via CI/local secret), and create notification channels `unichat_messages` and `unichat_academic`.
3. **iOS (`apps/mobile/ios`)**: Register bundle ID `app.unichat.mobile`, upload your Apple Push Notification service (**APNs**) `.p8` key in Firebase Project Settings → Cloud Messaging, enable **Push Notifications** and **Background Modes → Remote notifications** in Xcode, and add `GoogleService-Info.plist` (gitignored).
4. **Web Push (`apps/web`)**: Generate a Web Push **VAPID key pair** in Firebase Console → Cloud Messaging → Web Push certificates, add `public/firebase-messaging-sw.js` service worker, and register the resulting FCM token via `POST /api/v1/notifications/devices` (`platform: 'web'`).

### 4.2 Backend Environment Variables (`apps/backend/.env`)
Generate a Service Account JSON key (role: **Firebase Cloud Messaging API Admin**) and mount it outside the web root (never commit to Git):

```env
QUEUE_CONNECTION=redis
FCM_PROJECT_ID=your-firebase-project-id
FCM_CREDENTIALS_PATH=/run/secrets/firebase-service-account.json
# Short-lived OAuth2 token generated from service account for HTTP v1 calls
FCM_ACCESS_TOKEN=
```

### 4.3 Queue Worker Supervision (Production)
Run dedicated workers for the `notifications` queue so push/email fan-out never delays HTTP requests:

```bash
php artisan queue:work redis --queue=notifications,default --tries=4 --backoff=10,60,300
```
