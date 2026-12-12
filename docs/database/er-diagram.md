# UniChat — Complete Entity-Relationship Diagrams (Mermaid)

This document visualizes all 42 normalized MySQL 8.4 tables implemented in Phase 2 using consistent `CHAR(26)` ULID primary keys and composite multi-university foreign keys `(university_id, parent_id)`.

---

## 1. Identity, Tenancy, RBAC & Academic Structure

```mermaid
erDiagram
    USERS ||--o{ UNIVERSITY_MEMBERSHIPS : "belongs to many universities"
    USERS ||--o{ VERIFICATION_REQUESTS : "submits"
    USERS ||--o{ SECURITY_LOGIN_LOGS : "records"
    UNIVERSITIES ||--o{ UNIVERSITY_DOMAINS : "verifies"
    UNIVERSITIES ||--o{ FACULTIES : "contains"
    FACULTIES ||--o{ DEPARTMENTS : "groups"
    DEPARTMENTS ||--o{ ACADEMIC_PROGRAMS : "offers"
    ROLES ||--o{ ROLE_PERMISSIONS : "grants"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "assigned to"
    ROLES ||--o{ UNIVERSITY_MEMBERSHIPS : "primary role"
    UNIVERSITY_MEMBERSHIPS ||--o{ MEMBERSHIP_ROLES : "additional roles"
    UNIVERSITY_MEMBERSHIPS ||--o| STUDENT_PROFILES : "student details"
    UNIVERSITY_MEMBERSHIPS ||--o| TEACHER_PROFILES : "teacher details"
    DEPARTMENTS ||--o{ STUDENT_PROFILES : "enrolls"
    ACADEMIC_PROGRAMS ||--o{ STUDENT_PROFILES : "tracks"
    DEPARTMENTS ||--o{ TEACHER_PROFILES : "employs"

    UNIVERSITIES ||--o{ ACADEMIC_YEARS : "defines"
    ACADEMIC_YEARS ||--o{ SEMESTERS : "contains"
    DEPARTMENTS ||--o{ COURSES : "owns"
    COURSES ||--o{ COURSE_OFFERINGS : "scheduled in"
    SEMESTERS ||--o{ COURSE_OFFERINGS : "hosts"
    COURSE_OFFERINGS ||--o{ COURSE_ENROLLMENTS : "enrolls"
    UNIVERSITY_MEMBERSHIPS ||--o{ COURSE_ENROLLMENTS : "participates"
```

---

## 2. Groups, Real-Time Messaging & Private Files

```mermaid
erDiagram
    UNIVERSITIES ||--o{ FILE_OBJECTS : "scopes privately"
    FILE_OBJECTS ||--o{ FILE_ACCESS_PERMISSIONS : "authorizes"

    UNIVERSITIES ||--o{ GROUPS : "owns"
    COURSE_OFFERINGS ||--o{ GROUPS : "links optional course group"
    GROUPS ||--o{ GROUP_MEMBERSHIPS : "unique per member"
    GROUPS ||--o{ GROUP_INVITATIONS : "issues"
    GROUPS ||--o{ GROUP_JOIN_REQUESTS : "receives"
    UNIVERSITY_MEMBERSHIPS ||--o{ GROUP_MEMBERSHIPS : "joins"

    GROUPS ||--o| CONVERSATIONS : "group chat"
    CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : "tracks unread/mute"
    CONVERSATIONS ||--o{ MESSAGES : "streams"
    MESSAGES ||--o{ MESSAGES : "threaded replies"
    MESSAGES ||--o{ MESSAGE_EDITS : "edit history"
    MESSAGES ||--o{ MESSAGE_REACTIONS : "emoji reactions"
    MESSAGES ||--o{ MESSAGE_ATTACHMENTS : "attaches files"
    MESSAGES ||--o{ MESSAGE_READ_RECEIPTS : "read tracking"
    FILE_OBJECTS ||--o{ MESSAGE_ATTACHMENTS : "referenced by"
```

---

## 3. Canonical Notice Architecture, Assessments, Calendar, Notifications & Governance

```mermaid
erDiagram
    ACADEMIC_NOTICES ||--o{ NOTICE_TARGET_GROUPS : "targets 1..N groups"
    GROUPS ||--o{ NOTICE_TARGET_GROUPS : "receives canonical notice"
    ACADEMIC_NOTICES ||--o{ NOTICE_ATTACHMENTS : "attaches files"
    ACADEMIC_NOTICES ||--o{ NOTICE_USER_STATES : "per-user read/saved/ack"
    UNIVERSITY_MEMBERSHIPS ||--o{ NOTICE_USER_STATES : "owns state"

    COURSE_OFFERINGS ||--o{ ACADEMIC_TASKS : "assignments/quizzes/presentations"
    ACADEMIC_TASKS ||--o{ ACADEMIC_TASK_ATTACHMENTS : "attaches"
    ACADEMIC_TASKS ||--o{ TASK_SUBMISSIONS : "receives"
    TASK_SUBMISSIONS ||--o{ TASK_SUBMISSION_FILES : "uploads"

    UNIVERSITIES ||--o{ ACADEMIC_CALENDAR_EVENTS : "schedules"
    USERS ||--o{ PERSONAL_EVENTS : "creates"
    USERS ||--o{ REMINDERS : "schedules deduplicated alerts"

    USERS ||--o{ USER_NOTIFICATIONS : "receives"
    USERS ||--o{ NOTIFICATION_PREFERENCES : "configures"
    USERS ||--o{ PUSH_DEVICES : "registers FCM tokens"

    UNIVERSITIES ||--o{ MODERATION_REPORTS : "tracks"
    MODERATION_REPORTS ||--o{ MODERATION_ACTIONS : "resolves with"
    UNIVERSITIES ||--o{ AUDIT_LOGS : "records append-only trail"
```
