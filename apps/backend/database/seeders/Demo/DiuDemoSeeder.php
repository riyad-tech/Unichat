<?php

declare(strict_types=1);

namespace Database\Seeders\Demo;

use App\Models\User;
use App\Modules\Academic\Models\AcademicRoutine;
use App\Modules\Academic\Models\AcademicSection;
use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\RoutineEntry;
use App\Modules\Academic\Models\Semester;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Assignments\Models\AcademicTask;
use App\Modules\Assignments\Models\TaskSubmission;
use App\Modules\Assignments\Models\TaskSubmissionFile;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\PersonalEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Departments\Models\Faculty;
use App\Modules\Files\Models\FileAccessPermission;
use App\Modules\Files\Models\FileObject;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupInvitation;
use App\Modules\Groups\Models\GroupJoinRequest;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageAttachment;
use App\Modules\Messaging\Models\MessageEdit;
use App\Modules\Messaging\Models\MessageReaction;
use App\Modules\Messaging\Models\MessageReadReceipt;
use App\Modules\Moderation\Models\ModerationAction;
use App\Modules\Moderation\Models\ModerationReport;
use App\Modules\Notices\Actions\PublishAcademicNoticeAction;
use App\Modules\Notices\Models\NoticeUserState;
use App\Modules\Notifications\Models\NotificationPreference;
use App\Modules\Notifications\Models\PushDevice;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use App\Modules\Universities\Models\UniversityDomain;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Optional demo seed data featuring Daffodil International University (DIU)
 * alongside a secondary demo university to demonstrate strict multi-university isolation.
 *
 * IMPORTANT: No DIU-specific business logic exists anywhere in application code.
 */
final class DiuDemoSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $roles = Role::query()->where('scope_key', 'global')->get()->keyBy('slug');

            // 1. Platform Super Admin
            $superAdmin = User::query()->firstOrCreate(
                ['email' => 'superadmin@unichat.local'],
                [
                    'name' => 'UniChat Platform Admin',
                    'phone' => '+8801700000001',
                    'preferred_timezone' => 'Asia/Dhaka',
                    'status' => 'approved',
                    'email_verified_at' => now()->utc(),
                    'password' => Hash::make('Password@123'),
                ],
            );
            if (! $superAdmin->is_super_admin) {
                $superAdmin->forceFill(['is_super_admin' => true])->save();
            }

            // 2. Demo University #1: Daffodil International University (DIU)
            $diu = University::query()->firstOrCreate(
                ['code' => 'DIU'],
                [
                    'slug' => 'daffodil-international-university',
                    'name' => 'Daffodil International University',
                    'short_name' => 'DIU',
                    'primary_domain' => 'diu.edu.bd',
                    'student_id_pattern' => '^[0-9]{3}-[0-9]{2}-[0-9]{4,5}$',
                    'default_timezone' => 'Asia/Dhaka',
                    'branding_json' => ['primary_color' => '#005A9C'],
                    'settings_json' => ['allow_self_registration' => true, 'require_verification' => true],
                    'is_active' => true,
                ],
            );

            UniversityDomain::query()->firstOrCreate(
                ['domain' => 'diu.edu.bd'],
                ['university_id' => $diu->id, 'allowed_role_hint' => 'any', 'is_verified' => true, 'verified_at' => now()->utc()],
            );
            UniversityDomain::query()->firstOrCreate(
                ['domain' => 'daffodilvarsity.edu.bd'],
                ['university_id' => $diu->id, 'allowed_role_hint' => 'teacher', 'is_verified' => true, 'verified_at' => now()->utc()],
            );

            // Demo University #2: Secondary institution to verify multi-university isolation
            $demoTech = University::query()->firstOrCreate(
                ['code' => 'DTECH'],
                [
                    'slug' => 'demo-tech-university',
                    'name' => 'Demo Technology University',
                    'short_name' => 'DemoTech',
                    'primary_domain' => 'demotech.edu.bd',
                    'student_id_pattern' => '^[0-9]{3}-[0-9]{2}-[0-9]{4,5}$',
                    'default_timezone' => 'Asia/Dhaka',
                    'is_active' => true,
                ],
            );

            // 3. DIU Faculty, Departments & Programs
            $fsit = Faculty::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'FSIT'],
                ['name' => 'Faculty of Science and Information Technology', 'is_active' => true],
            );

            $cseDept = Department::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'CSE'],
                ['faculty_id' => $fsit->id, 'name' => 'Computer Science and Engineering', 'short_name' => 'CSE', 'is_active' => true],
            );

            $sweDept = Department::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'SWE'],
                ['faculty_id' => $fsit->id, 'name' => 'Software Engineering', 'short_name' => 'SWE', 'is_active' => true],
            );

            $bscCse = AcademicProgram::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'BSC-CSE'],
                ['department_id' => $cseDept->id, 'name' => 'B.Sc. in Computer Science and Engineering', 'degree_level' => 'undergraduate', 'duration_years' => 4, 'is_active' => true],
            );

            $demoTechDept = Department::query()->firstOrCreate(
                ['university_id' => $demoTech->id, 'code' => 'CSE'],
                ['name' => 'Computer Science', 'short_name' => 'CSE', 'is_active' => true],
            );

            // 4. Demo Users (Admin, Teacher, CR, Students, and Multi-University User)
            $diuAdminUser = User::query()->firstOrCreate(
                ['email' => 'admin@diu.edu.bd'],
                ['name' => 'DIU Academic Admin', 'preferred_timezone' => 'Asia/Dhaka', 'status' => 'approved', 'email_verified_at' => now()->utc(), 'password' => Hash::make('Password@123')],
            );

            $teacherUser = User::query()->firstOrCreate(
                ['email' => 'farhana.cse@daffodilvarsity.edu.bd'],
                ['name' => 'Dr. Farhana Rahman', 'preferred_timezone' => 'Asia/Dhaka', 'status' => 'approved', 'email_verified_at' => now()->utc(), 'password' => Hash::make('Password@123')],
            );

            $studentAUser = User::query()->firstOrCreate(
                ['email' => 'tanvir.cse@diu.edu.bd'],
                ['name' => 'Tanvir Ahmed', 'preferred_timezone' => 'Asia/Dhaka', 'status' => 'approved', 'email_verified_at' => now()->utc(), 'password' => Hash::make('Password@123')],
            );

            $studentBUser = User::query()->firstOrCreate(
                ['email' => 'nusrat.cse@diu.edu.bd'],
                ['name' => 'Nusrat Jahan', 'preferred_timezone' => 'Asia/Dhaka', 'status' => 'approved', 'email_verified_at' => now()->utc(), 'password' => Hash::make('Password@123')],
            );

            $pendingStudentUser = User::query()->firstOrCreate(
                ['email' => 'rafi.pending@diu.edu.bd'],
                ['name' => 'Rafiul Islam', 'preferred_timezone' => 'Asia/Dhaka', 'status' => 'pending_verification', 'email_verified_at' => now()->utc(), 'password' => Hash::make('Password@123')],
            );

            // 5. University Memberships & Profiles
            $diuAdminMember = UniversityMembership::query()->firstOrCreate(
                ['university_id' => $diu->id, 'user_id' => $diuAdminUser->id],
                ['primary_role_id' => $roles['university_admin']->id, 'status' => MembershipStatus::Approved, 'institutional_email' => 'admin@diu.edu.bd', 'joined_at' => now()->utc(), 'verified_by_user_id' => $superAdmin->id, 'verified_at' => now()->utc()],
            );

            $teacherMember = UniversityMembership::query()->firstOrCreate(
                ['university_id' => $diu->id, 'user_id' => $teacherUser->id],
                ['primary_role_id' => $roles['teacher']->id, 'status' => MembershipStatus::Approved, 'institutional_email' => 'farhana.cse@daffodilvarsity.edu.bd', 'joined_at' => now()->utc(), 'verified_by_user_id' => $diuAdminUser->id, 'verified_at' => now()->utc()],
            );

            $studentAMember = UniversityMembership::query()->firstOrCreate(
                ['university_id' => $diu->id, 'user_id' => $studentAUser->id],
                ['primary_role_id' => $roles['class_representative']->id, 'status' => MembershipStatus::Approved, 'institutional_email' => 'tanvir.cse@diu.edu.bd', 'joined_at' => now()->utc(), 'verified_by_user_id' => $diuAdminUser->id, 'verified_at' => now()->utc()],
            );

            $studentBMember = UniversityMembership::query()->firstOrCreate(
                ['university_id' => $diu->id, 'user_id' => $studentBUser->id],
                ['primary_role_id' => $roles['student']->id, 'status' => MembershipStatus::Approved, 'institutional_email' => 'nusrat.cse@diu.edu.bd', 'joined_at' => now()->utc(), 'verified_by_user_id' => $diuAdminUser->id, 'verified_at' => now()->utc()],
            );

            $pendingMember = UniversityMembership::query()->firstOrCreate(
                ['university_id' => $diu->id, 'user_id' => $pendingStudentUser->id],
                ['primary_role_id' => $roles['student']->id, 'status' => MembershipStatus::PendingVerification, 'institutional_email' => 'rafi.pending@diu.edu.bd', 'joined_at' => now()->utc()],
            );

            // Multi-university proof: Same user (studentAUser) also belongs to DemoTech with the SAME student_id
            $studentADemoTechMember = UniversityMembership::query()->firstOrCreate(
                ['university_id' => $demoTech->id, 'user_id' => $studentAUser->id],
                ['primary_role_id' => $roles['student']->id, 'status' => MembershipStatus::Approved, 'institutional_email' => 'tanvir@demotech.edu.bd', 'joined_at' => now()->utc(), 'verified_at' => now()->utc()],
            );

            TeacherProfile::query()->firstOrCreate(
                ['university_id' => $diu->id, 'membership_id' => $teacherMember->id],
                ['employee_id' => 'FAC-1042', 'department_id' => $cseDept->id, 'designation' => 'Associate Professor', 'office_room' => 'AB4-605', 'specialization' => 'Distributed Systems', 'employment_type' => 'full_time'],
            );

            StudentProfile::query()->firstOrCreate(
                ['university_id' => $diu->id, 'membership_id' => $studentAMember->id],
                ['student_id' => '221-15-5001', 'department_id' => $cseDept->id, 'program_id' => $bscCse->id, 'batch_code' => '61', 'section_code' => 'A', 'admission_year' => 2022, 'current_semester_number' => 7],
            );

            StudentProfile::query()->firstOrCreate(
                ['university_id' => $diu->id, 'membership_id' => $studentBMember->id],
                ['student_id' => '221-15-5002', 'department_id' => $cseDept->id, 'program_id' => $bscCse->id, 'batch_code' => '61', 'section_code' => 'B', 'admission_year' => 2022, 'current_semester_number' => 7],
            );

            // Identical student_id in a different university succeeds cleanly
            StudentProfile::query()->firstOrCreate(
                ['university_id' => $demoTech->id, 'membership_id' => $studentADemoTechMember->id],
                ['student_id' => '221-15-5001', 'department_id' => $demoTechDept->id, 'batch_code' => '12', 'section_code' => 'A', 'admission_year' => 2024],
            );

            VerificationRequest::query()->firstOrCreate(
                ['university_id' => $diu->id, 'membership_id' => $pendingMember->id],
                ['user_id' => $pendingStudentUser->id, 'requested_role_slug' => 'student', 'submitted_student_id' => '231-15-6104', 'submitted_institutional_email' => 'rafi.pending@diu.edu.bd', 'status' => 'pending'],
            );

            // 6. Academic Year, Semester, Courses, Offerings & Enrollments
            $year2026 = AcademicYear::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'AY-2026'],
                ['name' => 'Academic Year 2026', 'starts_on' => '2026-01-01', 'ends_on' => '2026-12-31', 'is_current' => true],
            );

            $spring2026 = Semester::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'SPRING-2026'],
                ['academic_year_id' => $year2026->id, 'name' => 'Spring 2026', 'term_order' => 1, 'starts_on' => '2026-01-15', 'ends_on' => '2026-05-15', 'is_current' => false],
            );

            $fall2026 = Semester::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'FALL-2026'],
                ['academic_year_id' => $year2026->id, 'name' => 'Fall 2026', 'term_order' => 3, 'starts_on' => '2026-09-01', 'ends_on' => '2026-12-31', 'is_current' => true],
            );

            $sectionA = AcademicSection::query()->firstOrCreate(
                ['university_id' => $diu->id, 'program_id' => $bscCse->id, 'semester_id' => $fall2026->id, 'batch_code' => '61', 'code' => '61_A'],
                ['department_id' => $cseDept->id, 'advisor_membership_id' => $teacherMember->id, 'max_capacity' => 45, 'is_active' => true],
            );

            $sectionB = AcademicSection::query()->firstOrCreate(
                ['university_id' => $diu->id, 'program_id' => $bscCse->id, 'semester_id' => $fall2026->id, 'batch_code' => '61', 'code' => '61_B'],
                ['department_id' => $cseDept->id, 'advisor_membership_id' => $teacherMember->id, 'max_capacity' => 45, 'is_active' => true],
            );

            $cse311 = Course::query()->firstOrCreate(
                ['university_id' => $diu->id, 'code' => 'CSE311'],
                ['department_id' => $cseDept->id, 'program_id' => $bscCse->id, 'title' => 'Database Management Systems', 'credits' => 3.0, 'is_active' => true],
            );

            // Multi-semester proof: previous Spring 2026 offering of CSE311
            CourseOffering::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_id' => $cse311->id, 'semester_id' => $spring2026->id, 'section_code' => '60_A'],
                ['batch_code' => '60', 'lead_teacher_membership_id' => $teacherMember->id, 'room_code' => 'KT-302', 'max_students' => 45, 'status' => 'completed'],
            );

            $offeringSecA = CourseOffering::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_id' => $cse311->id, 'semester_id' => $fall2026->id, 'section_code' => '61_A'],
                ['academic_section_id' => $sectionA->id, 'batch_code' => '61', 'lead_teacher_membership_id' => $teacherMember->id, 'room_code' => 'KT-304', 'max_students' => 45, 'status' => 'active'],
            );

            $offeringSecB = CourseOffering::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_id' => $cse311->id, 'semester_id' => $fall2026->id, 'section_code' => '61_B'],
                ['academic_section_id' => $sectionB->id, 'batch_code' => '61', 'lead_teacher_membership_id' => $teacherMember->id, 'room_code' => 'KT-306', 'max_students' => 45, 'status' => 'active'],
            );

            CourseEnrollment::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_offering_id' => $offeringSecA->id, 'membership_id' => $studentAMember->id],
                ['enrollment_role' => 'student', 'status' => 'enrolled', 'enrolled_at' => now()->utc()],
            );

            CourseEnrollment::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_offering_id' => $offeringSecB->id, 'membership_id' => $studentBMember->id],
                ['enrollment_role' => 'student', 'status' => 'enrolled', 'enrolled_at' => now()->utc()],
            );

            // 6b. Published Demo Academic Routine (Fall 2026 — CSE Department)
            $fallRoutine = AcademicRoutine::query()->firstOrCreate(
                ['university_id' => $diu->id, 'semester_id' => $fall2026->id, 'title' => 'CSE Fall 2026 Master Class Routine'],
                [
                    'department_id' => $cseDept->id,
                    'description' => 'Official published weekly timetable for Fall 2026 CSE sections.',
                    'status' => 'published',
                    'published_at' => now()->utc(),
                    'created_by_user_id' => $diuAdminUser->id,
                    'updated_by_user_id' => $diuAdminUser->id,
                ],
            );

            $demoRoutineEntries = [
                [$offeringSecA, '61_A', 'sunday', '09:00', '10:30', 'KT-304', 'Knowledge Tower', 'lecture'],
                [$offeringSecA, '61_A', 'tuesday', '09:00', '10:30', 'KT-304', 'Knowledge Tower', 'lecture'],
                [$offeringSecA, '61_A', 'tuesday', '11:00', '12:30', 'KT-Lab-2', 'Knowledge Tower', 'lab'],
                [$offeringSecA, '61_A', 'thursday', '10:30', '12:00', 'KT-304', 'Knowledge Tower', 'tutorial'],
                [$offeringSecB, '61_B', 'monday', '10:30', '12:00', 'KT-306', 'Knowledge Tower', 'lecture'],
                [$offeringSecB, '61_B', 'wednesday', '10:30', '12:00', 'KT-306', 'Knowledge Tower', 'lecture'],
                [$offeringSecB, '61_B', 'wednesday', '13:00', '14:30', 'KT-Lab-3', 'Knowledge Tower', 'lab'],
            ];

            foreach ($demoRoutineEntries as [$off, $sec, $day, $start, $end, $room, $bldg, $type]) {
                RoutineEntry::query()->firstOrCreate(
                    [
                        'university_id' => $diu->id,
                        'academic_routine_id' => $fallRoutine->id,
                        'course_offering_id' => $off->id,
                        'day_of_week' => $day,
                        'start_time' => $start,
                    ],
                    [
                        'semester_id' => $fall2026->id,
                        'course_id' => $cse311->id,
                        'teacher_membership_id' => $teacherMember->id,
                        'section_code' => $sec,
                        'end_time' => $end,
                        'room_number' => $room,
                        'building' => $bldg,
                        'entry_type' => $type,
                    ],
                );
            }

            // 7. Private File Storage + Access Permissions
            $syllabusFile = FileObject::query()->firstOrCreate(
                ['storage_key' => "universities/{$diu->id}/courses/cse311-syllabus-fall2026.pdf"],
                [
                    'university_id' => $diu->id,
                    'uploaded_by_user_id' => $teacherUser->id,
                    'disk' => 's3',
                    'original_name' => 'CSE311_Syllabus_Fall2026.pdf',
                    'mime_type' => 'application/pdf',
                    'size_bytes' => 482310,
                    'checksum_sha256' => hash('sha256', 'cse311-syllabus-fall2026'),
                    'visibility' => 'private',
                    'scan_status' => 'clean',
                ],
            );

            $submissionFile = FileObject::query()->firstOrCreate(
                ['storage_key' => "universities/{$diu->id}/submissions/221-15-5001-erd-assignment1.pdf"],
                [
                    'university_id' => $diu->id,
                    'uploaded_by_user_id' => $studentAUser->id,
                    'disk' => 's3',
                    'original_name' => '221-15-5001_ERD_Assignment1.pdf',
                    'mime_type' => 'application/pdf',
                    'size_bytes' => 315900,
                    'checksum_sha256' => hash('sha256', '221-15-5001-erd-assignment1'),
                    'visibility' => 'private',
                    'scan_status' => 'clean',
                ],
            );

            // 8. Groups, Memberships, Invitations & Join Requests
            $groupSecA = Group::query()->firstOrCreate(
                ['university_id' => $diu->id, 'slug' => 'cse311-fall2026-61a'],
                ['type' => 'course', 'name' => 'CSE311 — Section 61_A (Fall 2026)', 'department_id' => $cseDept->id, 'course_offering_id' => $offeringSecA->id, 'created_by_membership_id' => $teacherMember->id, 'join_policy' => 'auto_enrollment', 'member_count' => 2],
            );

            $groupSecB = Group::query()->firstOrCreate(
                ['university_id' => $diu->id, 'slug' => 'cse311-fall2026-61b'],
                ['type' => 'course', 'name' => 'CSE311 — Section 61_B (Fall 2026)', 'department_id' => $cseDept->id, 'course_offering_id' => $offeringSecB->id, 'created_by_membership_id' => $teacherMember->id, 'join_policy' => 'auto_enrollment', 'member_count' => 2],
            );

            FileAccessPermission::query()->firstOrCreate(
                ['file_object_id' => $syllabusFile->id, 'grantee_type' => 'group', 'grantee_id' => $groupSecA->id],
                ['university_id' => $diu->id, 'access_level' => 'download', 'granted_by_user_id' => $teacherUser->id],
            );

            foreach ([[$groupSecA, $teacherMember, 'owner'], [$groupSecA, $studentAMember, 'moderator'], [$groupSecB, $teacherMember, 'owner'], [$groupSecB, $studentBMember, 'member']] as [$group, $member, $groupRole]) {
                GroupMembership::query()->firstOrCreate(
                    ['university_id' => $diu->id, 'group_id' => $group->id, 'membership_id' => $member->id],
                    ['role' => $groupRole, 'status' => 'active', 'joined_at' => now()->utc()],
                );
            }

            GroupInvitation::query()->firstOrCreate(
                ['university_id' => $diu->id, 'group_id' => $groupSecA->id, 'invitee_membership_id' => $studentBMember->id],
                ['invited_by_membership_id' => $teacherMember->id, 'status' => 'pending', 'expires_at' => now()->utc()->addDays(7)],
            );

            GroupJoinRequest::query()->firstOrCreate(
                ['university_id' => $diu->id, 'group_id' => $groupSecB->id, 'requester_membership_id' => $studentAMember->id],
                ['message' => 'Requesting guest access for combined review session.', 'status' => 'pending'],
            );

            // 9. Group Conversation, Personal Direct Chat, Messages, Replies, Edits, Reactions & Read Receipts
            $groupConversation = Conversation::query()->firstOrCreate(
                ['university_id' => $diu->id, 'group_id' => $groupSecA->id],
                ['type' => 'group', 'created_by_membership_id' => $teacherMember->id],
            );

            foreach ([$teacherMember, $studentAMember] as $participant) {
                ConversationParticipant::query()->firstOrCreate(
                    ['university_id' => $diu->id, 'conversation_id' => $groupConversation->id, 'membership_id' => $participant->id],
                    ['joined_at' => now()->utc()],
                );
            }

            $welcomeMessage = Message::query()->firstOrCreate(
                ['university_id' => $diu->id, 'conversation_id' => $groupConversation->id, 'sender_membership_id' => $teacherMember->id, 'idempotency_key' => 'demo-msg-1'],
                ['message_type' => 'text', 'body' => 'Welcome to CSE311 Fall 2026! Please review the attached syllabus.', 'is_pinned' => true],
            );

            MessageAttachment::query()->firstOrCreate(
                ['university_id' => $diu->id, 'message_id' => $welcomeMessage->id, 'file_object_id' => $syllabusFile->id],
                ['sort_order' => 0, 'caption' => 'Course Syllabus'],
            );

            $replyMessage = Message::query()->firstOrCreate(
                ['university_id' => $diu->id, 'conversation_id' => $groupConversation->id, 'sender_membership_id' => $studentAMember->id, 'idempotency_key' => 'demo-msg-2'],
                ['reply_to_message_id' => $welcomeMessage->id, 'message_type' => 'text', 'body' => 'Thank you Ma\'am! Syllabus downloaded.', 'edited_at' => now()->utc()],
            );

            MessageEdit::query()->firstOrCreate(
                ['university_id' => $diu->id, 'message_id' => $replyMessage->id, 'edited_by_membership_id' => $studentAMember->id],
                ['previous_body' => 'Thank you! Syllabus downloaded.', 'new_body' => 'Thank you Ma\'am! Syllabus downloaded.', 'edited_at' => now()->utc()],
            );

            MessageReaction::query()->firstOrCreate(
                ['university_id' => $diu->id, 'message_id' => $welcomeMessage->id, 'membership_id' => $studentAMember->id, 'emoji' => '👍'],
                ['created_at' => now()->utc()],
            );

            MessageReadReceipt::query()->firstOrCreate(
                ['university_id' => $diu->id, 'message_id' => $welcomeMessage->id, 'membership_id' => $studentAMember->id],
                ['read_at' => now()->utc()],
            );

            $groupConversation->update(['last_message_id' => $replyMessage->id, 'last_message_at' => now()->utc()]);

            // Personal 1-on-1 Direct Chat
            $directHash = Conversation::directPairHash($teacherMember->id, $studentAMember->id);
            $directConversation = Conversation::query()->firstOrCreate(
                ['university_id' => $diu->id, 'direct_pair_hash' => $directHash],
                ['type' => 'direct', 'created_by_membership_id' => $studentAMember->id],
            );

            foreach ([$teacherMember, $studentAMember] as $participant) {
                ConversationParticipant::query()->firstOrCreate(
                    ['university_id' => $diu->id, 'conversation_id' => $directConversation->id, 'membership_id' => $participant->id],
                    ['joined_at' => now()->utc()],
                );
            }

            // 10. Canonical Academic Notice Published to MULTIPLE Groups (61_A & 61_B) without Duplication
            $existingNotice = $diu->notices()->where('title', 'Midterm Exam Schedule & Room Allocation — CSE311')->first();
            $canonicalNotice = $existingNotice ?? (new PublishAcademicNoticeAction)->execute(
                author: $teacherMember,
                attributes: [
                    'course_id' => $cse311->id,
                    'course_offering_id' => $offeringSecA->id,
                    'title' => 'Midterm Exam Schedule & Room Allocation — CSE311',
                    'body' => 'Both Section 61_A and Section 61_B will sit for the CSE311 Midterm next Tuesday at 10:00 AM (Asia/Dhaka).',
                    'category' => 'exam',
                    'notice_type' => 'midterm_exam',
                    'priority' => 'urgent',
                    'is_pinned' => true,
                    'requires_acknowledgement' => true,
                    'deadline_at' => now()->utc()->addDays(4),
                ],
                targetGroupIds: [$groupSecA->id, $groupSecB->id],
            );

            NoticeUserState::query()->firstOrCreate(
                ['university_id' => $diu->id, 'notice_id' => $canonicalNotice->id, 'membership_id' => $studentAMember->id],
                ['is_read' => true, 'read_at' => now()->utc(), 'is_saved' => true, 'saved_at' => now()->utc(), 'is_acknowledged' => true, 'acknowledged_at' => now()->utc()],
            );

            NoticeUserState::query()->firstOrCreate(
                ['university_id' => $diu->id, 'notice_id' => $canonicalNotice->id, 'membership_id' => $studentBMember->id],
                ['is_read' => true, 'read_at' => now()->utc(), 'is_saved' => false, 'is_acknowledged' => false],
            );

            // 11. Assignments, Quizzes & Presentations + Submission + File
            $assignment = AcademicTask::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_offering_id' => $offeringSecA->id, 'title' => 'Assignment 1: Multi-Tenant ERD & Normalization'],
                [
                    'group_id' => $groupSecA->id,
                    'created_by_membership_id' => $teacherMember->id,
                    'task_type' => 'assignment',
                    'instructions' => 'Submit a 3NF ER diagram and SQL DDL schema in PDF format.',
                    'max_score' => 20.00,
                    'weight_percentage' => 10.00,
                    'published_at' => now()->utc(),
                    'due_at' => now()->utc()->addDays(5),
                    'late_submission_allowed' => true,
                    'late_cutoff_at' => now()->utc()->addDays(6),
                    'status' => 'published',
                ],
            );

            AcademicTask::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_offering_id' => $offeringSecA->id, 'title' => 'Quiz 1: Relational Algebra & Indexing'],
                [
                    'group_id' => $groupSecA->id,
                    'created_by_membership_id' => $teacherMember->id,
                    'task_type' => 'quiz',
                    'max_score' => 15.00,
                    'published_at' => now()->utc(),
                    'due_at' => now()->utc()->addDays(3),
                    'status' => 'published',
                ],
            );

            AcademicTask::query()->firstOrCreate(
                ['university_id' => $diu->id, 'course_offering_id' => $offeringSecA->id, 'title' => 'Presentation: Database Sharding Case Study'],
                [
                    'group_id' => $groupSecA->id,
                    'created_by_membership_id' => $teacherMember->id,
                    'task_type' => 'presentation',
                    'max_score' => 10.00,
                    'published_at' => now()->utc(),
                    'due_at' => now()->utc()->addDays(10),
                    'status' => 'published',
                ],
            );

            $submission = TaskSubmission::query()->firstOrCreate(
                ['university_id' => $diu->id, 'academic_task_id' => $assignment->id, 'student_membership_id' => $studentAMember->id, 'attempt_number' => 1],
                ['submission_text' => 'Attached full normalized ERD and indexing rationale.', 'status' => 'submitted', 'submitted_at' => now()->utc(), 'is_late' => false],
            );

            TaskSubmissionFile::query()->firstOrCreate(
                ['university_id' => $diu->id, 'task_submission_id' => $submission->id, 'file_object_id' => $submissionFile->id],
                ['sort_order' => 0],
            );

            // 12. Academic Calendar Event, Personal Event & Reminder
            $calendarEvent = AcademicCalendarEvent::query()->firstOrCreate(
                ['university_id' => $diu->id, 'source_type' => 'academic_task', 'source_id' => $assignment->id],
                [
                    'event_type' => 'assignment_deadline',
                    'title' => 'Deadline: '.$assignment->title,
                    'starts_at' => $assignment->due_at,
                    'ends_at' => $assignment->due_at,
                    'department_id' => $cseDept->id,
                    'course_offering_id' => $offeringSecA->id,
                    'group_id' => $groupSecA->id,
                    'created_by_membership_id' => $teacherMember->id,
                ],
            );

            PersonalEvent::query()->firstOrCreate(
                ['user_id' => $studentAUser->id, 'title' => 'Review B-Tree Indexing Notes'],
                ['university_id' => $diu->id, 'category' => 'study', 'starts_at' => now()->utc()->addDays(2), 'ends_at' => now()->utc()->addDays(2)->addHours(2), 'color_hex' => '#1D4ED8'],
            );

            Reminder::query()->firstOrCreate(
                ['dedupe_key' => "cal:{$calendarEvent->id}:user:{$studentAUser->id}:60m"],
                ['user_id' => $studentAUser->id, 'university_id' => $diu->id, 'remindable_type' => 'academic_calendar_event', 'remindable_id' => $calendarEvent->id, 'remind_at' => $assignment->due_at->copy()->subHour(), 'offset_minutes' => 60, 'channel' => 'push', 'status' => 'pending'],
            );

            // 13. Notifications, Preferences & Push Devices
            UserNotification::query()->firstOrCreate(
                ['user_id' => $studentAUser->id, 'university_id' => $diu->id, 'category' => 'notice', 'title' => 'Urgent Notice Published'],
                ['membership_id' => $studentAMember->id, 'body' => $canonicalNotice->title, 'data_json' => ['notice_id' => $canonicalNotice->id], 'created_at' => now()->utc()],
            );

            NotificationPreference::query()->firstOrCreate(
                ['user_id' => $studentAUser->id, 'scope_key' => $diu->id, 'category' => 'notice'],
                ['university_id' => $diu->id, 'in_app_enabled' => true, 'push_enabled' => true, 'email_enabled' => true],
            );

            PushDevice::query()->firstOrCreate(
                ['fcm_token' => 'demo_fcm_token_tanvir_android_001'],
                ['user_id' => $studentAUser->id, 'platform' => 'android', 'device_name' => 'Pixel 9 Pro', 'app_version' => '0.1.0', 'is_active' => true, 'last_seen_at' => now()->utc()],
            );

            // 14. Moderation, Audit Log & Security Login Log
            $report = ModerationReport::query()->firstOrCreate(
                ['university_id' => $diu->id, 'reporter_membership_id' => $studentAMember->id, 'target_type' => 'message', 'target_id' => $replyMessage->id],
                ['reason' => 'other', 'details' => 'Demo report item for moderation workflow verification.', 'status' => 'resolved', 'resolved_by_membership_id' => $teacherMember->id, 'resolved_at' => now()->utc(), 'resolution_notes' => 'Reviewed and dismissed as benign.'],
            );

            ModerationAction::query()->firstOrCreate(
                ['university_id' => $diu->id, 'report_id' => $report->id, 'moderator_membership_id' => $teacherMember->id],
                ['target_membership_id' => $studentAMember->id, 'action_type' => 'dismiss', 'reason' => 'No policy violation found.', 'created_at' => now()->utc()],
            );

            AuditLog::query()->firstOrCreate(
                ['university_id' => $diu->id, 'action' => 'demo.seeded', 'auditable_type' => University::class, 'auditable_id' => $diu->id],
                ['actor_user_id' => $superAdmin->id, 'metadata_json' => ['seeder' => self::class], 'created_at' => now()->utc()],
            );

            SecurityLoginLog::query()->firstOrCreate(
                ['user_id' => $studentAUser->id, 'identifier_attempted' => $studentAUser->email, 'event_type' => 'login_success'],
                ['university_id' => $diu->id, 'succeeded' => true, 'ip_address' => '127.0.0.1', 'device_platform' => 'web', 'created_at' => now()->utc()],
            );
        });
    }
}
