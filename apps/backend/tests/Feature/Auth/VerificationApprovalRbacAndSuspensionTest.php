<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Modules\Authentication\Mail\OtpCodeMail;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class VerificationApprovalRbacAndSuspensionTest extends TestCase
{
    use RefreshDatabase;

    private University $univA;

    private University $univB;

    private Department $deptA;

    private AcademicProgram $programA;

    private User $adminA;

    private User $adminB;

    private User $superAdmin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->univA = University::factory()->create(['code' => 'UNIVA', 'primary_domain' => 'univa.edu.bd']);
        $this->univB = University::factory()->create(['code' => 'UNIVB', 'primary_domain' => 'univb.edu.bd']);

        $this->deptA = Department::factory()->create(['university_id' => $this->univA->id, 'code' => 'CSE']);
        $this->programA = AcademicProgram::create([
            'university_id' => $this->univA->id,
            'department_id' => $this->deptA->id,
            'code' => 'BSC-CSE',
            'name' => 'B.Sc. in CSE',
            'degree_level' => 'undergraduate',
            'duration_years' => 4,
            'is_active' => true,
        ]);

        $univAdminRole = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->firstOrFail();

        $this->adminA = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->univA->id,
            'user_id' => $this->adminA->id,
            'primary_role_id' => $univAdminRole->id,
            'status' => MembershipStatus::Approved,
            'verified_at' => now()->utc(),
        ]);

        $this->adminB = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->univB->id,
            'user_id' => $this->adminB->id,
            'primary_role_id' => $univAdminRole->id,
            'status' => MembershipStatus::Approved,
            'verified_at' => now()->utc(),
        ]);

        $this->superAdmin = User::factory()->superAdmin()->create(['status' => AccountStatus::Approved->value]);
    }

    public function test_admin_can_review_download_private_id_card_and_approve_teacher_application(): void
    {
        Mail::fake();
        Storage::fake('local');

        $idCard = UploadedFile::fake()->create('faculty-id.png', 80, 'image/png');

        $reg = $this->post('/api/v1/auth/register/teacher', [
            'name' => 'Dr. Nadia Sultana',
            'email' => 'nadia@univa.edu.bd',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->univA->id,
            'employee_id' => 'FAC-501',
            'department_id' => $this->deptA->id,
            'designation' => 'Associate Professor',
            'id_card' => $idCard,
        ], ['Accept' => 'application/json'])->assertCreated();

        $vrId = (string) $reg->json('data.verification_request.id');

        $otp = null;
        Mail::assertSent(OtpCodeMail::class, function (OtpCodeMail $mail) use (&$otp): bool {
            $otp = $mail->otpCode;

            return true;
        });

        $this->postJson('/api/v1/auth/email/verify-otp', [
            'email' => 'nadia@univa.edu.bd',
            'otp' => $otp,
        ])->assertOk();

        // Cross-university admin B MUST be denied access to Univ A verification queue & ID card
        Sanctum::actingAs($this->adminB);
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->getJson('/api/v1/admin/verification-requests')
            ->assertForbidden();

        $this->withHeaders(['X-University-ID' => $this->univB->id])
            ->get("/api/v1/admin/verification-requests/{$vrId}/id-card", ['Accept' => 'application/json'])
            ->assertForbidden();

        // Authorized University Admin A lists pending requests, downloads private ID card, and approves
        Sanctum::actingAs($this->adminA);
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->getJson('/api/v1/admin/verification-requests?status=pending')
            ->assertOk()
            ->assertJsonPath('data.0.id', $vrId);

        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->get("/api/v1/admin/verification-requests/{$vrId}/id-card")
            ->assertOk()
            ->assertHeader('Cache-Control', 'max-age=0, no-store, private');

        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->postJson("/api/v1/admin/verification-requests/{$vrId}/approve", [
                'review_notes' => 'Verified against HR faculty registry.',
            ])->assertOk()
            ->assertJsonPath('data.assigned_role', 'teacher')
            ->assertJsonPath('data.membership_status', 'approved');

        $teacherUser = User::query()->where('email', 'nadia@univa.edu.bd')->firstOrFail();
        $membership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with('primaryRole')
            ->where('user_id', $teacherUser->id)
            ->firstOrFail();

        $this->assertSame(AccountStatus::Approved->value, $teacherUser->status);
        $this->assertSame(MembershipStatus::Approved, $membership->status);
        $this->assertSame('teacher', $membership->primaryRole?->slug);
        $this->assertDatabaseHas('audit_logs', ['action' => 'verification.approved', 'auditable_id' => $vrId]);
    }

    public function test_admin_can_reject_student_application_and_non_admins_are_forbidden(): void
    {
        Mail::fake();

        $reg = $this->postJson('/api/v1/auth/register/student', [
            'name' => 'Invalid Applicant',
            'email' => 'badid@univa.edu.bd',
            'phone' => '+8801700998877',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->univA->id,
            'department_id' => $this->deptA->id,
            'program_id' => $this->programA->id,
            'batch' => '61',
            'student_id' => '221-15-8888',
        ])->assertCreated();

        $vrId = (string) $reg->json('data.verification_request.id');

        // Another approved student MUST be forbidden from approving/rejecting
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();
        $regularStudent = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->univA->id,
            'user_id' => $regularStudent->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        Sanctum::actingAs($regularStudent);
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->postJson("/api/v1/admin/verification-requests/{$vrId}/reject", [
                'review_notes' => 'Should be forbidden',
            ])->assertForbidden();

        // University Admin A rejects application
        Sanctum::actingAs($this->adminA);
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->postJson("/api/v1/admin/verification-requests/{$vrId}/reject", [
                'review_notes' => 'Student ID does not match registrar records.',
            ])->assertOk()
            ->assertJsonPath('data.status', 'rejected');

        $this->assertDatabaseHas('users', ['email' => 'badid@univa.edu.bd', 'status' => 'rejected']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'verification.rejected', 'auditable_id' => $vrId]);
    }

    public function test_membership_suspension_unsuspension_role_assignment_and_super_admin_controls(): void
    {
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();
        $deptAdminRole = Role::query()->where('scope_key', 'global')->where('slug', 'department_admin')->firstOrFail();

        $studentUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $studentMembership = UniversityMembership::create([
            'university_id' => $this->univA->id,
            'user_id' => $studentUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);
        $studentUser->createToken('student-phone');

        // University Admin promotes student to CR / Moderator
        Sanctum::actingAs($this->adminA);
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->patchJson("/api/v1/admin/memberships/{$studentMembership->id}/role", [
                'role_slug' => 'class_representative',
            ])->assertOk()
            ->assertJsonPath('data.role', 'class_representative');

        // University Admin CANNOT promote someone to university_admin
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->patchJson("/api/v1/admin/memberships/{$studentMembership->id}/role", [
                'role_slug' => 'university_admin',
            ])->assertForbidden();

        // University Admin suspends membership -> revokes active tokens & suspends user
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->postJson("/api/v1/admin/memberships/{$studentMembership->id}/suspend", [
                'reason' => 'Code of conduct violation pending review.',
            ])->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->assertSame('suspended', $studentUser->fresh()?->status);
        $this->assertSame(0, $studentUser->tokens()->count());

        // University Admin unsuspends membership
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->postJson("/api/v1/admin/memberships/{$studentMembership->id}/unsuspend", [
                'reason' => 'Suspension period completed.',
            ])->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $this->assertSame('approved', $studentUser->fresh()?->status);

        // Non-Super-Admin CANNOT hit super-admin platform suspension routes
        $this->postJson("/api/v1/super-admin/users/{$studentUser->id}/suspend", [
            'reason' => 'Unauthorized escalation attempt.',
        ])->assertForbidden();

        // Super Admin can suspend & unsuspend platform-wide
        Sanctum::actingAs($this->superAdmin);
        $this->postJson("/api/v1/super-admin/users/{$studentUser->id}/suspend", [
            'reason' => 'Platform-wide abuse investigation.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->postJson("/api/v1/super-admin/users/{$studentUser->id}/unsuspend", [
            'reason' => 'Cleared after investigation.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'approved');

        // Verify Department Admin role hierarchy: cannot approve department_admin role
        $deptAdminUser = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $deptAdminMembership = UniversityMembership::create([
            'university_id' => $this->univA->id,
            'user_id' => $deptAdminUser->id,
            'primary_role_id' => $deptAdminRole->id,
            'status' => MembershipStatus::Approved,
        ]);
        TeacherProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $deptAdminMembership->id,
            'employee_id' => 'DEPT-HEAD-1',
            'department_id' => $this->deptA->id,
            'designation' => 'Professor',
        ]);

        $applicant = User::factory()->create(['status' => AccountStatus::PendingVerification->value]);
        $applicantMembership = UniversityMembership::create([
            'university_id' => $this->univA->id,
            'user_id' => $applicant->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::PendingVerification,
        ]);
        TeacherProfile::create([
            'university_id' => $this->univA->id,
            'membership_id' => $applicantMembership->id,
            'employee_id' => 'FAC-NEW-2',
            'department_id' => $this->deptA->id,
            'designation' => 'Lecturer',
        ]);
        $vr = VerificationRequest::create([
            'university_id' => $this->univA->id,
            'membership_id' => $applicantMembership->id,
            'user_id' => $applicant->id,
            'requested_role_slug' => 'department_admin',
            'status' => 'pending',
        ]);

        Sanctum::actingAs($deptAdminUser);
        $this->withHeaders(['X-University-ID' => $this->univA->id])
            ->postJson("/api/v1/admin/verification-requests/{$vr->id}/approve")
            ->assertForbidden();
    }
}
