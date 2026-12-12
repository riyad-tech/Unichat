# UniChat — Multi-University & Academic Management API Reference (`/api/v1/`)

All endpoints follow the standard `/api/v1/` JSON envelope and enforce strict university-level isolation via `X-University-ID` (`ResolveUniversityContext`) and server-side RBAC Policies.

---

## 1. Public Registration Catalog

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/universities` | Active universities directory (`id`, `code`, `slug`, `name`, `short_name`, `default_timezone`, `student_id_pattern`) |
| `GET` | `/api/v1/universities/{universityId}/academic-catalog` | Active departments & programs for registration dropdowns |

---

## 2. Super Admin Platform Plane (`auth:sanctum`, `super_admin`)

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/super-admin/universities` | Paginated university list (`?is_active=1&search=...`) with department/member/group counts |
| `POST` | `/api/v1/super-admin/universities` | Create university + verified domains (transactional + `AuditLog`) |
| `GET` | `/api/v1/super-admin/universities/{universityId}` | Inspect university details and domains |
| `PATCH` | `/api/v1/super-admin/universities/{universityId}` | Edit university metadata, branding, settings, student ID pattern |
| `PATCH` | `/api/v1/super-admin/universities/{universityId}/status` | Activate or deactivate university (`is_active`, optional `reason`) |
| `GET` | `/api/v1/super-admin/universities/{universityId}/admins` | List assigned University Administrators |
| `POST` | `/api/v1/super-admin/universities/{universityId}/admins` | Assign `university_admin` role to a user (`user_id`, optional `institutional_email`) |
| `GET` | `/api/v1/super-admin/analytics` | Platform-wide totals (universities, users, memberships, academic structure, groups, pending verifications) + per-university breakdown |
| `GET` | `/api/v1/super-admin/settings` | List all global platform settings |
| `PUT` | `/api/v1/super-admin/settings` | Batch upsert global platform settings (transactional + `AuditLog`) |

---

## 3. University Academic Hierarchy Plane (`auth:sanctum`, `not_suspended`, `university.context`)

Hierarchy: `University → Department → Program → Academic Year → Semester → Section → Course → Course Offering → Course Enrollments`

### 3.1 Faculties, Departments & Programs
| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/faculties` | `departments.manage` | Create faculty |
| `GET` | `/api/v1/departments` | Tenant member | Paginated departments (`?is_active=1&search=...`) |
| `POST` | `/api/v1/departments` | `departments.manage` | Create department (unique `code` per university) |
| `GET` | `/api/v1/departments/{departmentId}` | Tenant member | Department details with programs & counts |
| `PATCH` | `/api/v1/departments/{departmentId}` | `departments.manage` | Update department |
| `DELETE` | `/api/v1/departments/{departmentId}` | `departments.manage` | Soft-delete/archive department |
| `GET` | `/api/v1/programs` | Tenant member | Paginated programs (`?department_id=...&degree_level=...`) |
| `POST` | `/api/v1/programs` | `departments.manage` | Create program scoped to university department |
| `GET` | `/api/v1/programs/{programId}` | Tenant member | Program details |
| `PATCH` | `/api/v1/programs/{programId}` | `departments.manage` | Update program |
| `DELETE` | `/api/v1/programs/{programId}` | `departments.manage` | Soft-delete program |

### 3.2 Academic Years, Semesters & Sections
| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/academic-years` | Tenant member | List academic years with semesters |
| `POST` | `/api/v1/academic-years` | `academic.manage` | Create academic year (transactionally ensures single `is_current` per university) |
| `PATCH` | `/api/v1/academic-years/{academicYearId}` | `academic.manage` | Update academic year |
| `DELETE` | `/api/v1/academic-years/{academicYearId}` | `academic.manage` | Soft-delete academic year |
| `GET` | `/api/v1/semesters` | Tenant member | List semesters (`?academic_year_id=...`) |
| `POST` | `/api/v1/semesters` | `academic.manage` | Create semester (transactionally ensures single `is_current` per university) |
| `PATCH` | `/api/v1/semesters/{semesterId}` | `academic.manage` | Update semester |
| `DELETE` | `/api/v1/semesters/{semesterId}` | `academic.manage` | Soft-delete semester |
| `GET` | `/api/v1/sections` | Tenant member | Paginated sections (`?department_id=&program_id=&semester_id=&batch_code=`) |
| `POST` | `/api/v1/sections` | `academic.manage` | Create section scoped to program, semester, and batch |
| `PATCH` | `/api/v1/sections/{sectionId}` | `academic.manage` | Update section advisor/capacity/status |
| `DELETE` | `/api/v1/sections/{sectionId}` | `academic.manage` | Soft-delete section |

### 3.3 Courses, Course Offerings & Enrollments
| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/courses` | Tenant member | Paginated courses (`?department_id=&program_id=&search=`) |
| `POST` | `/api/v1/courses` | `academic.manage` | Create course (`UNIQUE(university_id, code)`) |
| `GET` | `/api/v1/courses/{courseId}` | Tenant member | Course details with all multi-semester / multi-section offerings |
| `PATCH` | `/api/v1/courses/{courseId}` | `academic.manage` | Update course |
| `DELETE` | `/api/v1/courses/{courseId}` | `academic.manage` | Soft-delete course |
| `GET` | `/api/v1/course-offerings` | Tenant member | Paginated offerings (`?course_id=&semester_id=&academic_section_id=&section_code=`) |
| `POST` | `/api/v1/course-offerings` | `academic.manage` | Create offering across semesters/sections; optional `create_official_group=true` provisions official course group & conversation transactionally |
| `GET` | `/api/v1/course-offerings/{offeringId}` | Tenant member | Offering details, lead teacher, official groups & enrollment count |
| `PATCH` | `/api/v1/course-offerings/{offeringId}` | `academic.manage` | Update teacher, room, schedule, capacity, or status |
| `DELETE` | `/api/v1/course-offerings/{offeringId}` | `academic.manage` | Soft-delete offering |
| `GET` | `/api/v1/course-offerings/{offeringId}/enrollments` | Tenant member | List enrolled students, TAs, and co-teachers |
| `POST` | `/api/v1/course-offerings/{offeringId}/enrollments` | `enrollments.manage` | Transactional batch enrollment enforcing `max_students` + optional `sync_course_groups=true` |
| `DELETE` | `/api/v1/course-offerings/{offeringId}/enrollments/{enrollmentId}` | `enrollments.manage` | Mark enrollment as dropped (audited) |

---

## 4. University People Management (`auth:sanctum`, `not_suspended`, `university.context`)

| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/teachers` | `memberships.manage` | List university teachers (`?department_id=...`) |
| `POST` | `/api/v1/admin/teachers` | `memberships.manage` | Create/attach approved teacher membership + `TeacherProfile` (`UNIQUE(university_id, employee_id)`) |
| `PATCH` | `/api/v1/admin/teachers/{membershipId}` | `memberships.manage` | Update teacher department, designation, office room, specialization |
| `GET` | `/api/v1/admin/students` | `memberships.manage` | List university students (`?department_id=&program_id=&batch_code=&section_code=`) |
| `POST` | `/api/v1/admin/students` | `memberships.manage` | Create/attach approved student membership + `StudentProfile` (`UNIQUE(university_id, student_id)`) |
| `PATCH` | `/api/v1/admin/students/{membershipId}` | `memberships.manage` | Update student cohort, program, semester, academic status |

*(Student & teacher verification review endpoints are documented in [auth-and-verification.md](auth-and-verification.md).)*

---

## 5. Official Academic Groups & Multi-Group Joining (`auth:sanctum`, `not_suspended`, `university.context`)

| Method | Path | Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/groups` | Tenant member | Paginated university groups (admins see all; members see joined + discoverable groups) |
| `GET` | `/api/v1/groups/my` | Tenant member | All active academic groups the current member belongs to |
| `POST` | `/api/v1/groups` | `groups.create` | Create official group + linked `Conversation` + owner membership (transactional) |
| `GET` | `/api/v1/groups/{groupId}` | Tenant member | Group details |
| `PATCH` | `/api/v1/groups/{groupId}` | Group owner/admin or University Admin | Update name, description, `join_policy`, read-only/archive flags |
| `DELETE` | `/api/v1/groups/{groupId}` | Group owner/admin or University Admin | Soft-delete group |
| `POST` | `/api/v1/groups/{groupId}/members` | Group manager | Batch add approved university members (duplicate-safe, syncs `member_count` & conversation) |
| `DELETE` | `/api/v1/groups/{groupId}/members/{membershipId}` | Group manager | Remove group member |
| `POST` | `/api/v1/groups/{groupId}/join` | Approved member | Join multiple authorized groups respecting `open_university`, `auto_enrollment` (requires active enrollment), `approval_required` (submits join request), and `invite_only` (requires valid `invite_token` or direct invite) |
| `POST` | `/api/v1/groups/{groupId}/join-requests/{requestId}/approve` | Group manager | Approve join request and add member transactionally |
| `POST` | `/api/v1/groups/{groupId}/join-requests/{requestId}/reject` | Group manager | Reject join request with optional notes |
