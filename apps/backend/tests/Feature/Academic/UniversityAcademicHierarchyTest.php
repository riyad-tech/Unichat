<?php

declare(strict_types=1);

namespace Tests\Feature\Academic;

use App\Models\User;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class UniversityAcademicHierarchyTest extends TestCase
{
    use RefreshDatabase;

    private University $univA;

    private University $univB;

    private User $adminA;

    private User $adminB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->univA = University::factory()->create(['code' => 'UNIVA']);
        $this->univB = University::factory()->create(['code' => 'UNIVB']);

        $adminRole = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->firstOrFail();

        $this->adminA = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->univA->id,
            'user_id' => $this->adminA->id,
            'primary_role_id' => $adminRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->adminB = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->univB->id,
            'user_id' => $this->adminB->id,
            'primary_role_id' => $adminRole->id,
            'status' => MembershipStatus::Approved,
        ]);
    }

    public function test_university_admin_can_build_complete_academic_hierarchy_with_multi_semester_and_multi_section_offerings(): void
    {
        Sanctum::actingAs($this->adminA);
        $headersA = ['X-University-ID' => $this->univA->id];

        // 1. Department & Program
        $dept = $this->withHeaders($headersA)->postJson('/api/v1/departments', [
            'code' => 'CSE',
            'name' => 'Computer Science and Engineering',
        ])->assertCreated();
        $deptId = (string) $dept->json('data.id');

        $program = $this->withHeaders($headersA)->postJson('/api/v1/programs', [
            'department_id' => $deptId,
            'code' => 'BSC-CSE',
            'name' => 'B.Sc. in CSE',
            'degree_level' => 'undergraduate',
            'duration_years' => 4,
        ])->assertCreated();
        $programId = (string) $program->json('data.id');

        // 2. Academic Year & 2 Semesters
        $year = $this->withHeaders($headersA)->postJson('/api/v1/academic-years', [
            'code' => 'AY-2026',
            'name' => 'Academic Year 2026',
            'starts_on' => '2026-01-01',
            'ends_on' => '2026-12-31',
            'is_current' => true,
        ])->assertCreated();
        $yearId = (string) $year->json('data.id');

        $spring = $this->withHeaders($headersA)->postJson('/api/v1/semesters', [
            'academic_year_id' => $yearId,
            'code' => 'SPRING-2026',
            'name' => 'Spring 2026',
            'term_order' => 1,
            'starts_on' => '2026-01-15',
            'ends_on' => '2026-05-15',
            'is_current' => false,
        ])->assertCreated();
        $springId = (string) $spring->json('data.id');

        $fall = $this->withHeaders($headersA)->postJson('/api/v1/semesters', [
            'academic_year_id' => $yearId,
            'code' => 'FALL-2026',
            'name' => 'Fall 2026',
            'term_order' => 3,
            'starts_on' => '2026-09-01',
            'ends_on' => '2026-12-31',
            'is_current' => true,
        ])->assertCreated();
        $fallId = (string) $fall->json('data.id');

        // 3. Create Teacher & Student via Admin People APIs
        $teacherResp = $this->withHeaders($headersA)->postJson('/api/v1/admin/teachers', [
            'name' => 'Prof. Tariqul Islam',
            'email' => 'tariq@univa.edu.bd',
            'employee_id' => 'FAC-101',
            'department_id' => $deptId,
            'designation' => 'Professor',
        ])->assertCreated();
        $teacherMembershipId = (string) $teacherResp->json('data.membership_id');

        $studentResp = $this->withHeaders($headersA)->postJson('/api/v1/admin/students', [
            'name' => 'Sadia Rahman',
            'email' => 'sadia@univa.edu.bd',
            'student_id' => '221-15-7001',
            'department_id' => $deptId,
            'program_id' => $programId,
            'batch_code' => '61',
            'section_code' => '61_A',
        ])->assertCreated();
        $studentMembershipId = (string) $studentResp->json('data.membership_id');

        // 4. Sections
        $secA = $this->withHeaders($headersA)->postJson('/api/v1/sections', [
            'department_id' => $deptId,
            'program_id' => $programId,
            'semester_id' => $fallId,
            'batch_code' => '61',
            'code' => '61_A',
            'advisor_membership_id' => $teacherMembershipId,
            'max_capacity' => 45,
        ])->assertCreated();
        $secAId = (string) $secA->json('data.id');

        // 5. Course + Multiple Offerings across Semesters & Sections
        $course = $this->withHeaders($headersA)->postJson('/api/v1/courses', [
            'department_id' => $deptId,
            'program_id' => $programId,
            'code' => 'CSE321',
            'title' => 'Operating Systems',
            'credits' => 3.0,
        ])->assertCreated();
        $courseId = (string) $course->json('data.id');

        // Offering 1: Spring 2026 Section 60_A
        $this->withHeaders($headersA)->postJson('/api/v1/course-offerings', [
            'course_id' => $courseId,
            'semester_id' => $springId,
            'section_code' => '60_A',
            'lead_teacher_membership_id' => $teacherMembershipId,
        ])->assertCreated();

        // Offering 2: Fall 2026 Section 61_A (auto-provision official course group!)
        $fallSecA = $this->withHeaders($headersA)->postJson('/api/v1/course-offerings', [
            'course_id' => $courseId,
            'semester_id' => $fallId,
            'academic_section_id' => $secAId,
            'section_code' => '61_A',
            'batch_code' => '61',
            'lead_teacher_membership_id' => $teacherMembershipId,
            'max_students' => 2,
            'create_official_group' => true,
        ])->assertCreated();
        $offeringAId = (string) $fallSecA->json('data.id');
        $officialGroupId = (string) $fallSecA->json('data.groups.0.id');
        $this->assertNotEmpty($officialGroupId);

        // Offering 3: Fall 2026 Section 61_B (same course & semester, different section!)
        $this->withHeaders($headersA)->postJson('/api/v1/course-offerings', [
            'course_id' => $courseId,
            'semester_id' => $fallId,
            'section_code' => '61_B',
            'batch_code' => '61',
            'lead_teacher_membership_id' => $teacherMembershipId,
        ])->assertCreated();

        // Course now has 3 offerings across semesters and sections
        $this->withHeaders($headersA)
            ->getJson("/api/v1/courses/{$courseId}")
            ->assertOk()
            ->assertJsonCount(3, 'data.offerings');

        // 6. Enroll Student into Fall 61_A -> auto-joins linked official course group!
        $this->withHeaders($headersA)->postJson("/api/v1/course-offerings/{$offeringAId}/enrollments", [
            'membership_ids' => [$studentMembershipId],
            'enrollment_role' => 'student',
            'sync_course_groups' => true,
        ])->assertCreated()
            ->assertJsonPath('data.enrolled_count', 1);

        $this->assertDatabaseHas('group_memberships', [
            'university_id' => $this->univA->id,
            'group_id' => $officialGroupId,
            'membership_id' => $studentMembershipId,
            'status' => 'active',
        ]);

        // 7. Strict University-Level Isolation: Admin B cannot view or mutate Univ A resources
        Sanctum::actingAs($this->adminB);
        $headersB = ['X-University-ID' => $this->univB->id];

        $this->withHeaders($headersB)->getJson("/api/v1/departments/{$deptId}")->assertNotFound();
        $this->withHeaders($headersB)->getJson("/api/v1/courses/{$courseId}")->assertNotFound();
        $this->withHeaders($headersB)->postJson('/api/v1/programs', [
            'department_id' => $deptId, // Dept belongs to Univ A -> rejected!
            'code' => 'CROSS-PROG',
            'name' => 'Should Fail',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['department_id'], 'error.fields');
    }
}
