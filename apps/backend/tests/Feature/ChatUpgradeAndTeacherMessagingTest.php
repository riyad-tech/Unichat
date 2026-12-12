<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\Semester;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Events\MessageDeleted;
use App\Modules\Messaging\Events\MessageReactionUpdated;
use App\Modules\Messaging\Events\MessageSent;
use App\Modules\Messaging\Events\MessageUpdated;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class ChatUpgradeAndTeacherMessagingTest extends TestCase
{
    use RefreshDatabase;

    private University $univA;

    private University $univB;

    private User $studentUser;

    private UniversityMembership $studentMember;

    private User $otherStudentUser;

    private UniversityMembership $otherStudentMember;

    private User $teacherUser;

    private UniversityMembership $teacherMember;

    private User $unrelatedTeacherUser;

    private UniversityMembership $unrelatedTeacherMember;

    private User $univBUser;

    private CourseOffering $offering;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $roles = Role::query()->where('scope_key', 'global')->get()->keyBy('slug');

        $this->univA = University::factory()->create(['code' => 'UNIVA', 'slug' => 'univ-a', 'is_active' => true]);
        $this->univB = University::factory()->create(['code' => 'UNIVB', 'slug' => 'univ-b', 'is_active' => true]);

        $dept = Department::create([
            'university_id' => $this->univA->id,
            'code' => 'CSE',
            'name' => 'Computer Science & Engineering',
            'short_name' => 'CSE',
            'is_active' => true,
        ]);

        $program = AcademicProgram::create([
            'university_id' => $this->univA->id,
            'department_id' => $dept->id,
            'code' => 'BSC-CSE',
            'name' => 'B.Sc. in CSE',
            'degree_level' => 'undergraduate',
            'duration_years' => 4,
            'is_active' => true,
        ]);

        $this->teacherUser = User::factory()->create(['name' => 'Dr. Farhana Rahman', 'status' => 'approved']);
        $this->teacherMember = UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->teacherUser->id,
            'primary_role_id' => $roles['teacher']->id,
            'status' => MembershipStatus::Approved,
            'institutional_email' => 'farhana@univa.edu',
        ]);
        TeacherProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $this->teacherMember->id,
            'employee_id' => 'EMP-101',
            'department_id' => $dept->id,
            'designation' => 'Associate Professor',
            'office_room' => 'KT-405',
        ]);

        $this->unrelatedTeacherUser = User::factory()->create(['name' => 'Dr. Unrelated', 'status' => 'approved']);
        $this->unrelatedTeacherMember = UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->unrelatedTeacherUser->id,
            'primary_role_id' => $roles['teacher']->id,
            'status' => MembershipStatus::Approved,
        ]);
        TeacherProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $this->unrelatedTeacherMember->id,
            'employee_id' => 'EMP-202',
            'department_id' => $dept->id,
            'designation' => 'Lecturer',
        ]);

        $this->studentUser = User::factory()->create(['name' => 'Tanvir Ahmed', 'status' => 'approved']);
        $this->studentMember = UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->studentUser->id,
            'primary_role_id' => $roles['student']->id,
            'status' => MembershipStatus::Approved,
        ]);
        StudentProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $this->studentMember->id,
            'student_id' => '221-15-5001',
            'department_id' => $dept->id,
            'program_id' => $program->id,
            'batch_code' => '61',
            'section_code' => '61_A',
        ]);

        $this->otherStudentUser = User::factory()->create(['name' => 'Nusrat Jahan', 'status' => 'approved']);
        $this->otherStudentMember = UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->otherStudentUser->id,
            'primary_role_id' => $roles['student']->id,
            'status' => MembershipStatus::Approved,
        ]);
        StudentProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $this->otherStudentMember->id,
            'student_id' => '221-15-5002',
            'department_id' => $dept->id,
            'program_id' => $program->id,
            'batch_code' => '61',
            'section_code' => '61_B',
        ]);

        $this->univBUser = User::factory()->create(['name' => 'External User', 'status' => 'approved']);
        UniversityMembership::factory()->create([
            'university_id' => $this->univB->id,
            'user_id' => $this->univBUser->id,
            'primary_role_id' => $roles['student']->id,
            'status' => MembershipStatus::Approved,
        ]);

        $ay = AcademicYear::create([
            'university_id' => $this->univA->id,
            'code' => 'AY-2026',
            'name' => '2026',
            'starts_on' => '2026-01-01',
            'ends_on' => '2026-12-31',
            'is_current' => true,
        ]);
        $sem = Semester::create([
            'university_id' => $this->univA->id,
            'academic_year_id' => $ay->id,
            'code' => 'FALL-2026',
            'name' => 'Fall 2026',
            'term_order' => 3,
            'starts_on' => '2026-09-01',
            'ends_on' => '2026-12-31',
            'is_current' => true,
        ]);
        $course = Course::create([
            'university_id' => $this->univA->id,
            'department_id' => $dept->id,
            'code' => 'CSE311',
            'title' => 'Database Management Systems',
            'credits' => 3.0,
            'is_active' => true,
        ]);
        $this->offering = CourseOffering::create([
            'university_id' => $this->univA->id,
            'course_id' => $course->id,
            'semester_id' => $sem->id,
            'section_code' => '61_A',
            'batch_code' => '61',
            'lead_teacher_membership_id' => $this->teacherMember->id,
            'room_code' => 'KT-304',
            'status' => 'active',
        ]);
        CourseEnrollment::create([
            'university_id' => $this->univA->id,
            'course_offering_id' => $this->offering->id,
            'membership_id' => $this->studentMember->id,
            'enrollment_role' => 'student',
            'status' => 'enrolled',
            'enrolled_at' => now()->utc(),
        ]);
    }

    public function test_student_can_discover_enrolled_teacher_start_chat_and_teacher_sees_and_replies(): void
    {
        Event::fake([MessageSent::class]);

        // 1. Student sees ONLY their enrolled course teacher in contacts directory
        Sanctum::actingAs($this->studentUser);
        $contactsRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson('/api/v1/conversations/contacts');

        $contactsRes->assertOk()
            ->assertJsonPath('data.teachers.0.membership_id', $this->teacherMember->id)
            ->assertJsonCount(1, 'data.teachers');

        // 2. Student cannot start direct chat with an unrelated teacher
        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/conversations/direct', [
                'target_membership_id' => $this->unrelatedTeacherMember->id,
            ])
            ->assertStatus(403);

        // 3. Student starts direct chat with authorized teacher and sends message
        $startRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/conversations/direct', [
                'target_membership_id' => $this->teacherMember->id,
            ]);
        $startRes->assertCreated();
        $convId = (string) $startRes->json('data.id');

        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages", [
                'body' => 'Assalamu Alaikum Ma\'am, question about Lab 3.',
            ])
            ->assertCreated();

        // 4. Teacher views inbox with student context (student_id, department, shared_courses, unread_count=1)
        Sanctum::actingAs($this->teacherUser);
        $inboxRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson('/api/v1/conversations');

        $inboxRes->assertOk()
            ->assertJsonPath('data.0.conversation_id', $convId)
            ->assertJsonPath('data.0.unread_count', 1);

        $participants = $inboxRes->json('data.0.participants');
        $studentPart = collect($participants)->firstWhere('membership_id', $this->studentMember->id);
        $this->assertSame('221-15-5001', $studentPart['student_id']);
        $this->assertSame('CSE', $studentPart['department']['code']);
        $this->assertSame('CSE311', $studentPart['shared_courses'][0]['code']);

        // 5. Teacher replies and student receives reply
        $replyRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages", [
                'body' => 'Please submit the ERD diagram by Sunday.',
            ]);
        $replyRes->assertCreated();

        Event::assertDispatched(MessageSent::class, 2);

        // 6. Unauthorized third-party student cannot access or view profile of private conversation
        Sanctum::actingAs($this->otherStudentUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/conversations/{$convId}/messages")
            ->assertStatus(403);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/conversations/{$convId}/profile")
            ->assertStatus(403);

        // 7. Cross-university user is blocked by tenant middleware
        Sanctum::actingAs($this->univBUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/conversations/{$convId}/messages")
            ->assertStatus(403);
    }

    public function test_message_reactions_group_counts_update_broadcast_and_prevent_duplicates(): void
    {
        Event::fake([MessageReactionUpdated::class, MessageUpdated::class, MessageDeleted::class]);

        Sanctum::actingAs($this->studentUser);
        $convId = (string) $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/conversations/direct', [
                'target_membership_id' => $this->teacherMember->id,
            ])
            ->json('data.id');

        $msgId = (string) $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages", ['body' => 'Slide deck uploaded'])
            ->json('data.id');

        // Student adds 👍
        $r1 = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages/{$msgId}/reactions", ['emoji' => '👍']);
        $r1->assertCreated()
            ->assertJsonPath('data.reactions_summary.0.emoji', '👍')
            ->assertJsonPath('data.reactions_summary.0.count', 1);

        // Teacher also adds 👍 -> count becomes 2 with both user names
        Sanctum::actingAs($this->teacherUser);
        $r2 = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages/{$msgId}/reactions", ['emoji' => '👍']);
        $r2->assertCreated()
            ->assertJsonPath('data.reactions_summary.0.count', 2);
        $this->assertCount(2, $r2->json('data.reactions_summary.0.users'));

        // Teacher changes reaction from 👍 to ❤️ with replace_previous=true
        $r3 = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages/{$msgId}/reactions", [
                'emoji' => '❤️',
                'replace_previous' => true,
            ]);
        $r3->assertCreated()
            ->assertJsonPath('data.action', 'changed');

        $summary = collect($r3->json('data.reactions_summary'))->keyBy('emoji');
        $this->assertSame(1, $summary['👍']['count']);
        $this->assertSame(1, $summary['❤️']['count']);

        // Teacher removes ❤️ by toggling same emoji again
        $r4 = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convId}/messages/{$msgId}/reactions", ['emoji' => '❤️']);
        $r4->assertOk()
            ->assertJsonPath('data.toggled', 'removed')
            ->assertJsonCount(1, 'data.reactions_summary');

        Event::assertDispatched(MessageReactionUpdated::class, 4);

        // Verify GET messages includes reactions_summary
        $msgsRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/conversations/{$convId}/messages");
        $msgsRes->assertOk()
            ->assertJsonPath('data.0.reactions_summary.0.emoji', '👍')
            ->assertJsonPath('data.0.reactions_summary.0.count', 1);

        // Edit & delete broadcast events
        Sanctum::actingAs($this->studentUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->patchJson("/api/v1/conversations/{$convId}/messages/{$msgId}", ['body' => 'Updated slides'])
            ->assertOk();
        Event::assertDispatched(MessageUpdated::class);

        $this->withHeader('X-University-ID', $this->univA->id)
            ->deleteJson("/api/v1/conversations/{$convId}/messages/{$msgId}")
            ->assertOk();
        Event::assertDispatched(MessageDeleted::class);
    }

    public function test_teacher_profile_conversation_preferences_forward_and_blocking(): void
    {
        Sanctum::actingAs($this->studentUser);
        $convTeacherId = (string) $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/conversations/direct', [
                'target_membership_id' => $this->teacherMember->id,
            ])
            ->json('data.id');

        $convPeerId = (string) $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/conversations/direct', [
                'target_membership_id' => $this->otherStudentMember->id,
            ])
            ->json('data.id');

        // Profile panel returns Teacher designation, department, courses taught, and privacy-respecting email
        $profileRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/conversations/{$convTeacherId}/profile");
        $profileRes->assertOk()
            ->assertJsonPath('data.peer.teacher.designation', 'Associate Professor')
            ->assertJsonPath('data.peer.teacher.office_room', 'KT-405')
            ->assertJsonPath('data.peer.teacher.courses_taught.0.code', 'CSE311');

        // Student viewing another student's profile does NOT see peer's private student_id
        $peerProfileRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/conversations/{$convPeerId}/profile");
        $peerProfileRes->assertOk()
            ->assertJsonPath('data.peer.student.student_id', null);

        // Pin & Mute conversation
        $this->withHeader('X-University-ID', $this->univA->id)
            ->patchJson("/api/v1/conversations/{$convTeacherId}/preferences", [
                'is_pinned' => true,
                'is_muted' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.is_pinned', true)
            ->assertJsonPath('data.is_muted', true);

        // Forward message from teacher chat to classmate chat
        $msgId = (string) $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convTeacherId}/messages", ['body' => 'Exam syllabus notes'])
            ->json('data.id');

        $fwdRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convTeacherId}/messages/{$msgId}/forward", [
                'target_conversation_id' => $convPeerId,
            ]);
        $fwdRes->assertCreated()
            ->assertJsonPath('data.body', 'Exam syllabus notes')
            ->assertJsonPath('data.metadata_json.forwarded', true);

        // Teacher blocks student -> student can no longer send messages in that chat
        Sanctum::actingAs($this->teacherUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/messaging/blocks', [
                'blocked_membership_id' => $this->studentMember->id,
                'reason' => 'Spam',
            ])
            ->assertCreated();

        Sanctum::actingAs($this->studentUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/conversations/{$convTeacherId}/messages", ['body' => 'Blocked attempt'])
            ->assertStatus(403);
    }
}
