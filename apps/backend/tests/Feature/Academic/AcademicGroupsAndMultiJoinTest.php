<?php

declare(strict_types=1);

namespace Tests\Feature\Academic;

use App\Models\User;
use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\Semester;
use App\Modules\Departments\Models\Department;
use App\Modules\Groups\Models\GroupInvitation;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class AcademicGroupsAndMultiJoinTest extends TestCase
{
    use RefreshDatabase;

    public function test_authorized_student_can_join_multiple_academic_groups_respecting_join_policies(): void
    {
        $this->seed(CoreRbacSeeder::class);

        $univ = University::factory()->create();
        $dept = Department::factory()->create(['university_id' => $univ->id]);

        $adminRole = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->firstOrFail();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $adminUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $adminMember = UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $adminUser->id,
            'primary_role_id' => $adminRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $enrolledStudentUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $enrolledStudentMember = UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $enrolledStudentUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $unenrolledStudentUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $unenrolledStudentUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $year = AcademicYear::create([
            'university_id' => $univ->id,
            'code' => 'AY26',
            'name' => '2026',
            'starts_on' => '2026-01-01',
            'ends_on' => '2026-12-31',
        ]);
        $semester = Semester::create([
            'university_id' => $univ->id,
            'academic_year_id' => $year->id,
            'code' => 'FALL26',
            'name' => 'Fall 2026',
            'starts_on' => '2026-09-01',
            'ends_on' => '2026-12-31',
        ]);
        $course = Course::factory()->create(['university_id' => $univ->id, 'department_id' => $dept->id]);
        $offering = CourseOffering::create([
            'university_id' => $univ->id,
            'course_id' => $course->id,
            'semester_id' => $semester->id,
            'section_code' => 'A',
            'status' => 'active',
        ]);
        CourseEnrollment::create([
            'university_id' => $univ->id,
            'course_offering_id' => $offering->id,
            'membership_id' => $enrolledStudentMember->id,
            'status' => 'enrolled',
            'enrolled_at' => now()->utc(),
        ]);

        $headers = ['X-University-ID' => $univ->id];

        // University Admin creates 4 official groups with different join policies
        Sanctum::actingAs($adminUser);

        $openGroupId = (string) $this->withHeaders($headers)->postJson('/api/v1/groups', [
            'type' => 'club',
            'name' => 'ACM Programming Club',
            'join_policy' => 'open_university',
        ])->assertCreated()->json('data.id');

        $courseGroupId = (string) $this->withHeaders($headers)->postJson('/api/v1/groups', [
            'type' => 'course',
            'name' => 'Course Section A Official',
            'course_offering_id' => $offering->id,
            'join_policy' => 'auto_enrollment',
        ])->assertCreated()->json('data.id');

        $approvalGroupId = (string) $this->withHeaders($headers)->postJson('/api/v1/groups', [
            'type' => 'department',
            'name' => 'Research Lab Group',
            'department_id' => $dept->id,
            'join_policy' => 'approval_required',
        ])->assertCreated()->json('data.id');

        $inviteGroupId = (string) $this->withHeaders($headers)->postJson('/api/v1/groups', [
            'type' => 'custom',
            'name' => 'ICPC Team Private',
            'join_policy' => 'invite_only',
        ])->assertCreated()->json('data.id');

        $inviteToken = str_repeat('a', 64);
        GroupInvitation::create([
            'university_id' => $univ->id,
            'group_id' => $inviteGroupId,
            'invited_by_membership_id' => $adminMember->id,
            'invite_token' => $inviteToken,
            'max_uses' => 5,
            'status' => 'pending',
            'expires_at' => now()->utc()->addDays(2),
        ]);

        // Unenrolled student is blocked from auto_enrollment course group
        Sanctum::actingAs($unenrolledStudentUser);
        $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$courseGroupId}/join")
            ->assertForbidden();

        // Enrolled student joins all 4 groups through their respective authorized flows
        Sanctum::actingAs($enrolledStudentUser);

        // 1. Open university group -> immediate join
        $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$openGroupId}/join")
            ->assertOk()
            ->assertJsonPath('data.outcome', 'joined');

        // 2. Auto-enrollment course group -> immediate join because enrolled
        $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$courseGroupId}/join")
            ->assertOk()
            ->assertJsonPath('data.outcome', 'joined');

        // 3. Approval-required group -> creates pending join request
        $joinReqId = (string) $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$approvalGroupId}/join", ['message' => 'Interested in DB research'])
            ->assertCreated()
            ->assertJsonPath('data.outcome', 'requested')
            ->json('data.join_request.id');

        // 4. Invite-only group -> blocked without token, succeeds with valid token
        $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$inviteGroupId}/join")
            ->assertForbidden();

        $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$inviteGroupId}/join", ['invite_token' => $inviteToken])
            ->assertOk()
            ->assertJsonPath('data.outcome', 'joined');

        // Admin approves the approval-required group request
        Sanctum::actingAs($adminUser);
        $this->withHeaders($headers)
            ->postJson("/api/v1/groups/{$approvalGroupId}/join-requests/{$joinReqId}/approve")
            ->assertOk();

        // Student now belongs to all 4 academic groups
        Sanctum::actingAs($enrolledStudentUser);
        $this->withHeaders($headers)
            ->getJson('/api/v1/groups/my')
            ->assertOk()
            ->assertJsonCount(4, 'data');
    }
}
