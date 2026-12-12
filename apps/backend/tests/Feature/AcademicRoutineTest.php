<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\Semester;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class AcademicRoutineTest extends TestCase
{
    use RefreshDatabase;

    private University $univA;

    private University $univB;

    private User $adminUser;

    private User $teacherUser;

    private UniversityMembership $teacherMember;

    private User $studentUser;

    private UniversityMembership $studentMember;

    private User $univBAdminUser;

    private Semester $semester;

    private CourseOffering $offeringA;

    private CourseOffering $offeringB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $roles = Role::query()->where('scope_key', 'global')->get()->keyBy('slug');
        $this->univA = University::factory()->create(['code' => 'RTUA', 'slug' => 'rtu-a', 'is_active' => true]);
        $this->univB = University::factory()->create(['code' => 'RTUB', 'slug' => 'rtu-b', 'is_active' => true]);

        $dept = Department::create([
            'university_id' => $this->univA->id,
            'code' => 'CSE',
            'name' => 'Computer Science',
            'short_name' => 'CSE',
            'is_active' => true,
        ]);

        $this->adminUser = User::factory()->create(['name' => 'Univ Admin', 'status' => 'approved']);
        UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->adminUser->id,
            'primary_role_id' => $roles['university_admin']->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->univBAdminUser = User::factory()->create(['name' => 'Univ B Admin', 'status' => 'approved']);
        UniversityMembership::factory()->create([
            'university_id' => $this->univB->id,
            'user_id' => $this->univBAdminUser->id,
            'primary_role_id' => $roles['university_admin']->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->teacherUser = User::factory()->create(['name' => 'Prof. Rahman', 'status' => 'approved']);
        $this->teacherMember = UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->teacherUser->id,
            'primary_role_id' => $roles['teacher']->id,
            'status' => MembershipStatus::Approved,
        ]);
        TeacherProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $this->teacherMember->id,
            'employee_id' => 'T-901',
            'department_id' => $dept->id,
            'designation' => 'Professor',
        ]);

        $this->studentUser = User::factory()->create(['name' => 'Student A', 'status' => 'approved']);
        $this->studentMember = UniversityMembership::factory()->create([
            'university_id' => $this->univA->id,
            'user_id' => $this->studentUser->id,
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
        $this->semester = Semester::create([
            'university_id' => $this->univA->id,
            'academic_year_id' => $ay->id,
            'code' => 'FALL-2026',
            'name' => 'Fall 2026',
            'term_order' => 3,
            'starts_on' => '2026-09-01',
            'ends_on' => '2026-12-31',
            'is_current' => true,
        ]);

        $course1 = Course::create([
            'university_id' => $this->univA->id,
            'department_id' => $dept->id,
            'code' => 'CSE301',
            'title' => 'Algorithms',
            'credits' => 3.0,
            'is_active' => true,
        ]);
        $course2 = Course::create([
            'university_id' => $this->univA->id,
            'department_id' => $dept->id,
            'code' => 'CSE305',
            'title' => 'Operating Systems',
            'credits' => 3.0,
            'is_active' => true,
        ]);

        $this->offeringA = CourseOffering::create([
            'university_id' => $this->univA->id,
            'course_id' => $course1->id,
            'semester_id' => $this->semester->id,
            'section_code' => '61_A',
            'lead_teacher_membership_id' => $this->teacherMember->id,
            'room_code' => 'AB4-301',
            'status' => 'active',
        ]);
        $this->offeringB = CourseOffering::create([
            'university_id' => $this->univA->id,
            'course_id' => $course2->id,
            'semester_id' => $this->semester->id,
            'section_code' => '61_A',
            'lead_teacher_membership_id' => $this->teacherMember->id,
            'room_code' => 'AB4-302',
            'status' => 'active',
        ]);

        CourseEnrollment::create([
            'university_id' => $this->univA->id,
            'course_offering_id' => $this->offeringA->id,
            'membership_id' => $this->studentMember->id,
            'enrollment_role' => 'student',
            'status' => 'enrolled',
            'enrolled_at' => now()->utc(),
        ]);
    }

    public function test_admin_routine_conflict_detection_override_audit_publish_and_role_timetables(): void
    {
        Sanctum::actingAs($this->adminUser);

        // 1. Create Draft Routine
        $routineRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/routines', [
                'semester_id' => $this->semester->id,
                'title' => 'Fall 2026 CSE Timetable',
            ]);
        $routineRes->assertCreated();
        $routineId = (string) $routineRes->json('data.id');

        // 2. Add two non-overlapping entries for offeringA (with 30-min break between them)
        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/routines/{$routineId}/entries", [
                'course_offering_id' => $this->offeringA->id,
                'day_of_week' => 'monday',
                'start_time' => '09:00',
                'end_time' => '10:30',
                'room_number' => 'AB4-301',
                'building' => 'AB4',
                'entry_type' => 'lecture',
            ])
            ->assertCreated();

        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/routines/{$routineId}/entries", [
                'course_offering_id' => $this->offeringA->id,
                'day_of_week' => 'monday',
                'start_time' => '11:00',
                'end_time' => '12:30',
                'room_number' => 'AB4-Lab1',
                'building' => 'AB4',
                'entry_type' => 'lab',
            ])
            ->assertCreated();

        // 3. Attempt conflicting slot (overlaps teacher + room + section) -> rejected with 422 SCHEDULE_CONFLICT
        $conflictRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/routines/{$routineId}/entries", [
                'course_offering_id' => $this->offeringB->id,
                'day_of_week' => 'monday',
                'start_time' => '09:30',
                'end_time' => '11:00',
                'room_number' => 'AB4-301',
                'building' => 'AB4',
            ]);
        $conflictRes->assertStatus(422)
            ->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');

        $conflictTypes = collect($conflictRes->json('error.fields.conflicts'))->pluck('conflict_type')->all();
        $this->assertContains('teacher_conflict', $conflictTypes);
        $this->assertContains('classroom_conflict', $conflictTypes);
        $this->assertContains('section_conflict', $conflictTypes);

        // 4. Authorized override with reason succeeds & logs AuditLog
        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/routines/{$routineId}/entries", [
                'course_offering_id' => $this->offeringB->id,
                'day_of_week' => 'monday',
                'start_time' => '09:30',
                'end_time' => '11:00',
                'room_number' => 'AB4-302',
                'building' => 'AB4',
                'override_conflicts' => true,
                'override_reason' => 'Joint seminar approved by Chair',
            ])
            ->assertCreated();

        $this->assertTrue(
            AuditLog::query()
                ->where('university_id', $this->univA->id)
                ->where('action', 'routine.conflict_overridden')
                ->exists(),
        );

        // 5. Publish routine -> notifies affected student & teacher
        $pubRes = $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson("/api/v1/routines/{$routineId}/publish");
        $pubRes->assertOk()
            ->assertJsonPath('data.notified_users', 2);

        $this->assertSame(
            2,
            UserNotification::query()
                ->where('university_id', $this->univA->id)
                ->where('notification_type', 'routine_updated')
                ->count(),
        );

        // 6. Student sees ONLY their enrolled offeringA entries (2 entries + 30-min break on Monday)
        Sanctum::actingAs($this->studentUser);
        $studentRoutine = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson('/api/v1/routines/student');
        $studentRoutine->assertOk()
            ->assertJsonPath('data.total_classes', 2)
            ->assertJsonPath('data.breaks_by_day.monday.0.duration_minutes', 30);

        // 7. Teacher sees all 3 assigned teaching sessions
        Sanctum::actingAs($this->teacherUser);
        $teacherRoutine = $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson('/api/v1/routines/teacher');
        $teacherRoutine->assertOk()
            ->assertJsonPath('data.total_classes', 3);

        // 8. Student cannot manage routines (403) & Cross-university admin cannot access UnivA routines (403)
        Sanctum::actingAs($this->studentUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->postJson('/api/v1/routines', ['semester_id' => $this->semester->id, 'title' => 'Hack'])
            ->assertStatus(403);

        Sanctum::actingAs($this->univBAdminUser);
        $this->withHeader('X-University-ID', $this->univA->id)
            ->getJson("/api/v1/routines/{$routineId}")
            ->assertStatus(403);
    }
}
