<?php

declare(strict_types=1);

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Modules\Authentication\Mail\OtpCodeMail;
use App\Modules\Authentication\Models\EmailOtp;
use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Files\Models\FileObject;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use App\Modules\Universities\Models\UniversityDomain;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class RegistrationAndOtpWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private University $university;

    private Department $department;

    private AcademicProgram $program;

    private User $universityAdmin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->university = University::factory()->create([
            'code' => 'TESTU',
            'primary_domain' => 'testu.edu.bd',
            'student_id_pattern' => '^[0-9]{3}-[0-9]{2}-[0-9]{4}$',
        ]);

        UniversityDomain::create([
            'university_id' => $this->university->id,
            'domain' => 'faculty.testu.edu.bd',
            'allowed_role_hint' => 'teacher',
            'is_verified' => true,
            'verified_at' => now()->utc(),
        ]);

        $this->department = Department::factory()->create([
            'university_id' => $this->university->id,
            'code' => 'CSE',
        ]);

        $this->program = AcademicProgram::create([
            'university_id' => $this->university->id,
            'department_id' => $this->department->id,
            'code' => 'BSC-CSE',
            'name' => 'B.Sc. in CSE',
            'degree_level' => 'undergraduate',
            'duration_years' => 4,
            'is_active' => true,
        ]);

        $adminRole = Role::query()->where('scope_key', 'global')->where('slug', 'university_admin')->firstOrFail();
        $this->universityAdmin = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->universityAdmin->id,
            'primary_role_id' => $adminRole->id,
            'status' => MembershipStatus::Approved,
            'verified_at' => now()->utc(),
        ]);
    }

    public function test_student_registration_hashes_otp_stores_private_id_card_and_verifies_email(): void
    {
        Mail::fake();
        Storage::fake('local');

        $idCard = UploadedFile::fake()->create('student-id.pdf', 120, 'application/pdf');

        $response = $this->post('/api/v1/auth/register/student', [
            'name' => 'Amina Khatun',
            'email' => 'amina@testu.edu.bd',
            'phone' => '+8801711223344',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->university->id,
            'department_id' => $this->department->id,
            'program_id' => $this->program->id,
            'batch' => '61',
            'student_id' => '221-15-4040',
            'id_card' => $idCard,
        ], ['Accept' => 'application/json']);

        $response->assertCreated()
            ->assertJson([
                'success' => true,
                'data' => [
                    'user' => ['status' => 'pending_email'],
                    'membership' => ['status' => 'pending_email'],
                    'verification_request' => [
                        'requested_role_slug' => 'student',
                        'status' => 'pending',
                        'has_id_card' => true,
                    ],
                ],
            ]);

        // Verify OTP was mailed and stored ONLY as a cryptographic hash
        $capturedOtp = null;
        Mail::assertSent(OtpCodeMail::class, function (OtpCodeMail $mail) use (&$capturedOtp): bool {
            $capturedOtp = $mail->otpCode;

            return $mail->hasTo('amina@testu.edu.bd') && $mail->purpose === 'email_verification';
        });

        $this->assertNotNull($capturedOtp);
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', (string) $capturedOtp);

        $otpRecord = EmailOtp::query()->where('email', 'amina@testu.edu.bd')->firstOrFail();
        $this->assertNotSame($capturedOtp, $otpRecord->otp_hash);
        $this->assertTrue(Hash::check((string) $capturedOtp, $otpRecord->otp_hash));

        // Verify private file storage
        $file = FileObject::query()->firstOrFail();
        $this->assertSame('private', $file->visibility);
        $this->assertSame('local', $file->disk);
        Storage::disk('local')->assertExists($file->storage_key);

        // Verify email with OTP transitions pending_email -> pending_verification and notifies University Admins
        $this->postJson('/api/v1/auth/email/verify-otp', [
            'email' => 'amina@testu.edu.bd',
            'otp' => $capturedOtp,
        ])->assertOk()
            ->assertJson([
                'success' => true,
                'data' => ['status' => 'pending_verification'],
            ]);

        $this->assertDatabaseHas('users', [
            'email' => 'amina@testu.edu.bd',
            'status' => 'pending_verification',
        ]);

        $this->assertTrue(
            UserNotification::query()
                ->where('user_id', $this->universityAdmin->id)
                ->where('university_id', $this->university->id)
                ->exists(),
        );
    }

    public function test_teacher_registration_requires_official_domain_and_never_auto_grants_teacher_role(): void
    {
        Mail::fake();

        // Non-official personal email must be rejected
        $this->postJson('/api/v1/auth/register/teacher', [
            'name' => 'Dr. Personal Email',
            'email' => 'teacher@gmail.com',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->university->id,
            'employee_id' => 'FAC-9001',
            'department_id' => $this->department->id,
            'designation' => 'Lecturer',
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonValidationErrors(['email'], 'error.fields');

        // Official domain succeeds, BUT must NOT auto-assign teacher role or approved status
        $this->postJson('/api/v1/auth/register/teacher', [
            'name' => 'Dr. Mahmud Hasan',
            'email' => 'mahmud@faculty.testu.edu.bd',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->university->id,
            'employee_id' => 'FAC-9001',
            'department_id' => $this->department->id,
            'designation' => 'Assistant Professor',
        ])->assertCreated();

        $user = User::query()->where('email', 'mahmud@faculty.testu.edu.bd')->firstOrFail();
        $membership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with('primaryRole')
            ->where('user_id', $user->id)
            ->firstOrFail();

        $this->assertSame(AccountStatus::PendingEmail->value, $user->status);
        $this->assertSame(MembershipStatus::PendingEmail, $membership->status);
        $this->assertNotSame('teacher', $membership->primaryRole?->slug);
        $this->assertSame('student', $membership->primaryRole?->slug);
    }

    public function test_otp_resend_enforces_cooldown_and_prevents_enumeration(): void
    {
        Mail::fake();

        $this->postJson('/api/v1/auth/register/student', [
            'name' => 'Karim Uddin',
            'email' => 'karim@testu.edu.bd',
            'phone' => '+8801811223344',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->university->id,
            'department_id' => $this->department->id,
            'program_id' => $this->program->id,
            'batch' => '61',
            'student_id' => '221-15-4041',
        ])->assertCreated();

        // Immediate resend blocked by cooldown
        $this->postJson('/api/v1/auth/email/resend-otp', [
            'email' => 'karim@testu.edu.bd',
            'purpose' => 'email_verification',
        ])->assertStatus(429)
            ->assertHeader('Retry-After')
            ->assertJson(['success' => false, 'error' => ['code' => 'OTP_COOLDOWN_ACTIVE']]);

        // After cooldown passes, resend succeeds
        $this->travel(65)->seconds();

        $this->postJson('/api/v1/auth/email/resend-otp', [
            'email' => 'karim@testu.edu.bd',
            'purpose' => 'email_verification',
        ])->assertOk();

        // Unknown email returns uniform 200 anti-enumeration response
        $this->postJson('/api/v1/auth/email/resend-otp', [
            'email' => 'does-not-exist@testu.edu.bd',
            'purpose' => 'email_verification',
        ])->assertOk();
    }

    public function test_otp_verification_prevents_enumeration_and_invalidates_after_max_attempts(): void
    {
        Mail::fake();

        $this->postJson('/api/v1/auth/register/student', [
            'name' => 'Salma Akter',
            'email' => 'salma@testu.edu.bd',
            'phone' => '+8801911223344',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'university_id' => $this->university->id,
            'department_id' => $this->department->id,
            'program_id' => $this->program->id,
            'batch' => '61',
            'student_id' => '221-15-4042',
        ])->assertCreated();

        $capturedOtp = null;
        Mail::assertSent(OtpCodeMail::class, function (OtpCodeMail $mail) use (&$capturedOtp): bool {
            $capturedOtp = $mail->otpCode;

            return true;
        });

        $wrongOtp = $capturedOtp === '000000' ? '111111' : '000000';

        // Exhaust 5 attempts
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/email/verify-otp', [
                'email' => 'salma@testu.edu.bd',
                'otp' => $wrongOtp,
            ])->assertStatus(422)
                ->assertJson(['success' => false, 'error' => ['code' => 'INVALID_OTP']]);
        }

        // Now even the real OTP is invalidated
        $this->postJson('/api/v1/auth/email/verify-otp', [
            'email' => 'salma@testu.edu.bd',
            'otp' => $capturedOtp,
        ])->assertStatus(422)
            ->assertJson(['success' => false, 'error' => ['code' => 'INVALID_OTP']]);

        // Non-existent email returns exact same error payload
        $this->postJson('/api/v1/auth/email/verify-otp', [
            'email' => 'nobody@testu.edu.bd',
            'otp' => '123456',
        ])->assertStatus(422)
            ->assertJson(['success' => false, 'error' => ['code' => 'INVALID_OTP']]);
    }
}
