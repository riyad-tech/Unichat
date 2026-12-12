# UniChat Data Retention & Erasure Policy

**Version:** 1.0  
**Timezone Baseline:** UTC (database storage)

| Data Category | Storage Location | Active Retention | Post-Deletion / Purge Rule |
| :--- | :--- | :--- | :--- |
| **User Accounts & Profiles** | MySQL (`users`, `student_profiles`, `teacher_profiles`) | Duration of active account | Self-service `DELETE /api/v1/auth/account` immediately anonymizes `name`, `email`, `phone`, `avatar_file_id`, revokes all tokens/devices, and soft-deletes record. Hard-purge scheduled after 30-day compliance window. |
| **Email OTPs** | MySQL (`email_otps`) | 10 minutes validity | Auto-expired; prune records older than 7 days via scheduled job. |
| **Verification ID Cards** | Private S3 (`file_objects`) | Until verification review + 90 days | Permanently deleted from private S3 bucket after verification window or immediately upon verified erasure request. |
| **Presence Connections** | MySQL (`presence_connections`) & Redis | 75 seconds rolling TTL | Pruned every minute by `unichat:prune-presence`. |
| **Chat Messages & Attachments** | MySQL (`messages`, `message_attachments`) + Private S3 | Active semester / university retention setting | Soft-deleted messages excluded from API immediately; orphaned S3 objects swept after 30 days. |
| **Academic Notices & Routines** | MySQL (`academic_notices`, `academic_routines`) | Academic archive (default 5 years) | Retained per institutional academic record-keeping rules. |
| **Notification Delivery Logs** | MySQL (`notification_delivery_logs`) | 90 days | Purged on rolling 90-day schedule. |
| **Security Login & Audit Logs** | MySQL (`security_login_logs`, `audit_logs`) | 365 days minimum | Immutable append-only records retained for forensic & institutional compliance (PII hashed where deleted). |
| **Encrypted Database Backups** | Off-site encrypted S3/storage | 30 daily / 12 monthly snapshots | Auto-expired by object lifecycle rules; tested monthly via restore drills. |
