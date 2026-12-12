# UniChat Privacy Policy (Production Template)

**Effective Date:** _[Insert Launch Date]_  
**Data Controller:** _[Insert Operating Organization Legal Name & Address]_  
**Privacy Contact:** _[Insert privacy@example.com]_

## 1. Scope & Multi-University Data Isolation
UniChat operates as a multi-university academic communication platform. Academic records, groups, messages, notices, routines, and verification files belonging to a university are strictly isolated by tenant (`university_id`). Administrators of one university cannot access data belonging to another university.

## 2. Information We Collect
- **Account & Identity Data:** Full name, university/personal email address, phone number, hashed password, preferred timezone, and university affiliations.
- **Academic Profile Data:** Institutional student ID or employee ID, department, program, batch, section, course enrollments, and optional student/faculty ID card uploaded strictly for university administrator verification.
- **Communication & Academic Activity:** Direct and group messages, attachments, reactions, read receipts, academic notices, submissions, calendar events, reminders, and routine schedules.
- **Presence & Device Metadata:** Active connection timestamps, device platform (Web/Android/iOS), FCM push tokens, IP address, and user-agent recorded in security and audit logs.

## 3. How We Use Information
- Authenticate users, verify institutional affiliation, and enforce server-side role permissions.
- Deliver real-time chats, academic notices, class routines, deadline reminders, and push/email notifications.
- Prevent abuse, enforce moderation actions, and investigate security incidents.
- **No Ad Tracking / No Data Selling:** UniChat does not sell personal or student academic data to third parties.

## 4. Private File Storage & Push Notification Privacy
- Verification ID cards, chat attachments, notice attachments, and assignment submissions are stored in **private S3-compatible object storage** and served only via authorized endpoints with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- Push notification payloads for private messages are sanitized (`PushPayloadSanitizer`) to prevent leaking message bodies over untrusted push relays.

## 5. User Controls & Account Deletion
- **Last Seen & Email Privacy:** Users may restrict online/last-seen visibility (`everyone`, `university`, `nobody`) and email visibility via Profile Settings.
- **Session & Device Revocation:** Users can view and revoke active sessions or push devices at any time.
- **Self-Service Account Deletion:** Users may permanently request account deletion via **Profile → Delete Account** (`DELETE /api/v1/auth/account` with password confirmation), which immediately revokes all tokens and push devices, anonymizes personal contact identifiers, soft-deletes the account, and logs an immutable deletion audit entry.

## 6. Subprocessors & Transfers
UniChat relies on configured cloud hosting, S3-compatible private storage, Cloudflare edge protection, transactional SMTP/email providers, and Firebase Cloud Messaging (Google) for mobile/web push delivery.

## 7. Contact
For data access, correction, export, or erasure requests, contact _[Insert privacy@example.com]_ or your university's designated data officer.
