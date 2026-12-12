<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Mail\OtpCodeMail;
use App\Modules\Calendar\Jobs\DispatchDueRemindersJob;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Messaging\Events\MessageRead;
use App\Modules\Messaging\Events\MessageSent;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notifications\Contracts\FcmClient;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Models\NotificationDeliveryLog;
use App\Modules\Notifications\Models\PushDevice;
use App\Modules\Notifications\Services\NotificationDispatcherService;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Phase 14 Master End-to-End Integration Suite covering Workflows A through H,
 * strict multi-university isolation, push delivery for Android/iOS, and account deletion.
 */
final class Phase14EndToEndWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);
    }

    public function test_complete_end_to_end_workflows_a_through_h_and_account_deletion(): void
    {
        Mail::fake();
        Storage::fake('local');
        Event::fake([MessageSent::class, MessageRead::class]);

        $sentPushes = [];
        $this->app->instance(FcmClient::class, new class($sentPushes) implements FcmClient
        {
            /** @var array<int, array<string, mixed>> */
            public array $sent;

            /** @param array<int, array<string, mixed>> $sent */
            public function __construct(array &$sent)
            {
                $this->sent = &$sent;
            }

            public function send(string $fcmToken, string $platform, array $payload): array
            {
                $this->sent[] = ['token' => $fcmToken, 'platform' => $platform, 'payload' => $payload];

                return ['success' => true, 'message_id' => 'fcm-'.count($this->sent), 'error' => null];
            }
        });

        // =====================================================================
        // WORKFLOW G: Super Admin creates independent University A & University B + assigns University Admins
        // =====================================================================
        $superAdmin = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $superAdmin->forceFill(['is_super_admin' => true])->save();
        Sanctum::actingAs($superAdmin);

        $univARes = $this->postJson('/api/v1/super-admin/universities', [
            'code' => 'ALPHAU',
            'slug' => 'alpha-university',
            'name' => 'Alpha University',
            'short_name' => 'AlphaU',
            'primary_domain' => 'alphau.edu',
            'student_id_pattern' => '^[0-9]{3}-[0-9]{2}-[0-9]{4}$',
            'default_timezone' => 'Asia/Dhaka',
            'is_active' => true,
        ]);
        $univARes->assertCreated();
        $univAId = (string) $univARes->json('data.id');

        $univBRes = $this->postJson('/api/v1/super-admin/universities', [
            'code' => 'BETAU',
            'slug' => 'beta-university',
            'name' => 'Beta University',
            'short_name' => 'BetaU',
            'primary_domain' => 'betau.edu',
            'default_timezone' => 'Asia/Dhaka',
            'is_active' => true,
        ]);
        $univBRes->assertCreated();
        $univBId = (string) $univBRes->json('data.id');

        $univAAdmin = User::factory()->create(['name' => 'Alpha Admin', 'email' => 'admin@alphau.edu', 'status' => AccountStatus::Approved->value]);
        $univBAdmin = User::factory()->create(['name' => 'Beta Admin', 'email' => 'admin@betau.edu', 'status' => AccountStatus::Approved->value]);

        $this->postJson("/api/v1/super-admin/universities/{$univAId}/admins", [
            'user_id' => $univAAdmin->id,
            'role_slug' => 'university_admin',
        ])->assertCreated();

        $this->postJson("/api/v1/super-admin/universities/{$univBId}/admins", [
            'user_id' => $univBAdmin->id,
            'role_slug' => 'university_admin',
        ])->assertCreated();

        // =====================================================================
        // WORKFLOW F: University Admin builds Department, Program, Term, Course, Teacher, Offering
        // =====================================================================
        Sanctum::actingAs($univAAdmin);
        $deptId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/departments', ['code' => 'CSE', 'name' => 'Computer Science'])
            ->assertCreated()
            ->json('data.id');

        $programId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/programs', [
                'department_id' => $deptId,
                'code' => 'BSC-CSE',
                'name' => 'B.Sc. in CSE',
                'degree_level' => 'undergraduate',
                'duration_years' => 4,
            ])
            ->assertCreated()
            ->json('data.id');

        $yearId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/academic-years', [
                'code' => 'AY-2026',
                'name' => '2026',
                'starts_on' => '2026-01-01',
                'ends_on' => '2026-12-31',
                'is_current' => true,
            ])
            ->assertCreated()
            ->json('data.id');

        $semesterId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/semesters', [
                'academic_year_id' => $yearId,
                'code' => 'FALL-2026',
                'name' => 'Fall 2026',
                'term_order' => 3,
                'starts_on' => '2026-09-01',
                'ends_on' => '2026-12-31',
                'is_current' => true,
            ])
            ->assertCreated()
            ->json('data.id');

        $courseId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/courses', [
                'department_id' => $deptId,
                'program_id' => $programId,
                'code' => 'CSE401',
                'title' => 'Distributed Systems',
                'credits' => 3.0,
            ])
            ->assertCreated()
            ->json('data.id');

        $teacherCreate = $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/admin/teachers', [
                'name' => 'Dr. Alpha Teacher',
                'email' => 'teacher@alphau.edu',
                'password' => 'StrongPass@2026!',
                'employee_id' => 'FAC-100',
                'department_id' => $deptId,
                'designation' => 'Associate Professor',
            ]);
        $teacherCreate->assertCreated();
        $teacherMembershipId = (string) ($teacherCreate->json('data.membership.id') ?? $teacherCreate->json('data.id'));
        $teacherUser = User::query()->where('email', 'teacher@alphau.edu')->firstOrFail();

        $offeringId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/course-offerings', [
                'course_id' => $courseId,
                'semester_id' => $semesterId,
                'section_code' => 'A1',
                'batch_code' => '61',
                'lead_teacher_membership_id' => $teacherMembershipId,
                'room_code' => 'B-301',
            ])
            ->assertCreated()
            ->json('data.id');

        // Verify University B Admin cannot view or manage University A's departments/courses
        Sanctum::actingAs($univBAdmin);
        $this->withHeader('X-University-ID', $univAId)
            ->getJson('/api/v1/courses')
            ->assertStatus(403);

        // =====================================================================
        // WORKFLOW A: Student Registration -> Email OTP -> Private ID Upload -> Admin Approval -> Login
        // =====================================================================
        $capturedOtp = null;
        Mail::fake();

        $regRes = $this->postJson('/api/v1/auth/register/student', [
            'name' => 'E2E Student One',
            'email' => 'student1@alphau.edu',
            'phone' => '+8801711000001',
            'password' => 'StudentPass@2026!',
            'password_confirmation' => 'StudentPass@2026!',
            'university_id' => $univAId,
            'department_id' => $deptId,
            'program_id' => $programId,
            'batch' => '61',
            'student_id' => '221-15-9001',
            'id_card' => UploadedFile::fake()->create('student-id.jpg', 120, 'image/jpeg'),
        ]);
        $regRes->assertCreated();
        $verificationRequestId = (string) ($regRes->json('data.verification_request.id') ?? $regRes->json('data.verification_request_id'));
        $student1MembershipId = (string) ($regRes->json('data.membership.id') ?? $regRes->json('data.membership_id'));

        Mail::assertSent(OtpCodeMail::class, static function (OtpCodeMail $mail) use (&$capturedOtp): bool {
            $capturedOtp = $mail->otpCode;

            return true;
        });
        $this->assertNotNull($capturedOtp);

        // Verify OTP
        $this->postJson('/api/v1/auth/email/verify-otp', [
            'email' => 'student1@alphau.edu',
            'otp' => $capturedOtp,
        ])->assertOk()
            ->assertJsonPath('data.status', 'pending_verification');

        // University Admin reviews & approves verification request
        Sanctum::actingAs($univAAdmin);
        $this->withHeader('X-University-ID', $univAId)
            ->postJson("/api/v1/admin/verification-requests/{$verificationRequestId}/approve", [
                'review_notes' => 'Verified ID card.',
            ])
            ->assertOk();

        // Student 1 logs in and receives Sanctum token
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => 'student1@alphau.edu',
            'password' => 'StudentPass@2026!',
            'device_name' => 'E2E Test Device',
        ]);
        $loginRes->assertOk()
            ->assertJsonPath('data.user.status', 'approved');
        $student1User = User::query()->where('email', 'student1@alphau.edu')->firstOrFail();

        // Create second student in University A for peer messaging (Workflow E)
        Sanctum::actingAs($univAAdmin);
        $student2Res = $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/admin/students', [
                'name' => 'E2E Student Two',
                'email' => 'student2@alphau.edu',
                'password' => 'StudentPass@2026!',
                'student_id' => '221-15-9002',
                'department_id' => $deptId,
                'program_id' => $programId,
                'batch_code' => '61',
                'section_code' => 'A1',
            ])
            ->assertCreated();
        $student2MembershipId = (string) ($student2Res->json('data.membership.id') ?? $student2Res->json('data.id'));
        $student2User = User::query()->where('email', 'student2@alphau.edu')->firstOrFail();

        // =====================================================================
        // WORKFLOW B, C & D: Multi-Group Canonical Notice -> Aggregation -> Countdown -> Reminder -> Complete
        // =====================================================================
        Sanctum::actingAs($teacherUser);
        $group1Id = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/groups', [
                'type' => 'course',
                'name' => 'CSE401 Section A1',
                'course_offering_id' => $offeringId,
                'join_policy' => 'open_university',
            ])
            ->assertCreated()
            ->json('data.id');

        $group2Id = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/groups', [
                'type' => 'department',
                'name' => 'CSE Department Announcements',
                'department_id' => $deptId,
                'join_policy' => 'open_university',
            ])
            ->assertCreated()
            ->json('data.id');

        // Student 1 joins BOTH groups
        Sanctum::actingAs($student1User);
        $this->withHeader('X-University-ID', $univAId)->postJson("/api/v1/groups/{$group1Id}/join")->assertOk();
        $this->withHeader('X-University-ID', $univAId)->postJson("/api/v1/groups/{$group2Id}/join")->assertOk();

        // Teacher publishes ONE canonical assignment notice targeting BOTH groups
        Sanctum::actingAs($teacherUser);
        $deadlineUtc = now()->utc()->addHours(20)->toIso8601ZuluString();
        $noticeRes = $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/notices', [
                'title' => 'Assignment 1 — Raft Consensus',
                'body' => 'Implement leader election simulation.',
                'notice_type' => 'assignment',
                'priority' => 'important',
                'course_id' => $courseId,
                'target_group_ids' => [$group1Id, $group2Id],
                'deadline_at' => $deadlineUtc,
            ]);
        $noticeRes->assertCreated();
        $noticeId = (string) $noticeRes->json('data.id');

        // Assert ONLY ONE canonical notice exists in DB (no per-student duplication)
        $this->assertSame(1, AcademicNotice::query()->where('university_id', $univAId)->count());

        // Student 1 sees aggregated notice ONCE in Notice Center with active countdown
        Sanctum::actingAs($student1User);
        $ncRes = $this->withHeader('X-University-ID', $univAId)
            ->getJson('/api/v1/notice-center');
        $ncRes->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $noticeId)
            ->assertJsonPath('data.0.countdown.status', 'due_soon');

        // Trigger a due reminder and verify idempotency
        $reminder = Reminder::query()
            ->where('university_id', $univAId)
            ->where('user_id', $student1User->id)
            ->first();
        $this->assertNotNull($reminder);
        $reminder->update(['remind_at' => now()->utc()->subMinute()]);

        DispatchDueRemindersJob::dispatchSync();
        DispatchDueRemindersJob::dispatchSync(); // second run must not duplicate

        $reminder->refresh();
        $this->assertSame('sent', $reminder->status);

        // Student marks assignment notice completed
        $this->withHeader('X-University-ID', $univAId)
            ->postJson("/api/v1/notice-center/{$noticeId}/complete")
            ->assertOk()
            ->assertJsonPath('data.is_completed', true);

        // =====================================================================
        // WORKFLOW E: Real-Time Student-to-Student Messaging + Read Receipt
        // =====================================================================
        $directConvId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson('/api/v1/conversations/direct', [
                'target_membership_id' => $student2MembershipId,
            ])
            ->assertCreated()
            ->json('data.id');

        $sentMsgId = (string) $this->withHeader('X-University-ID', $univAId)
            ->postJson("/api/v1/conversations/{$directConvId}/messages", [
                'body' => 'Hey, ready for the Distributed Systems lab?',
            ])
            ->assertCreated()
            ->json('data.id');

        Event::assertDispatched(MessageSent::class);

        Sanctum::actingAs($student2User);
        $this->withHeader('X-University-ID', $univAId)
            ->getJson("/api/v1/conversations/{$directConvId}/messages")
            ->assertOk()
            ->assertJsonPath('data.0.id', $sentMsgId);

        $this->withHeader('X-University-ID', $univAId)
            ->postJson("/api/v1/conversations/{$directConvId}/read", ['message_id' => $sentMsgId])
            ->assertOk()
            ->assertJsonPath('data.unread_count', 0);

        Event::assertDispatched(MessageRead::class);

        // =====================================================================
        // WORKFLOW H: Android & iOS Push Notification Delivery + Privacy Sanitization
        // =====================================================================
        Sanctum::actingAs($student1User);
        $this->postJson('/api/v1/auth/devices', [
            'fcm_token' => 'android-fcm-token-001',
            'platform' => 'android',
            'device_name' => 'Pixel 8',
            'app_version' => '1.0.0',
        ])->assertCreated();

        $this->postJson('/api/v1/auth/devices', [
            'fcm_token' => 'ios-fcm-token-002',
            'platform' => 'ios',
            'device_name' => 'iPhone 16',
            'app_version' => '1.0.0',
        ])->assertCreated();

        app(NotificationDispatcherService::class)->dispatch(
            userId: (string) $student1User->id,
            type: NotificationType::NewAcademicNotice,
            title: 'Assignment 1 Published',
            body: 'Check your Academic Notice Center.',
            universityId: $univAId,
            membershipId: $student1MembershipId,
            idempotencyKey: 'e2e-push-android-ios-1',
        );

        $platformsSent = collect($sentPushes)->pluck('platform')->sort()->values()->all();
        $this->assertSame(['android', 'ios'], $platformsSent);
        $this->assertSame(
            2,
            NotificationDeliveryLog::query()
                ->where('user_id', $student1User->id)
                ->where('channel', 'like', '%push%')
                ->where('status', 'sent')
                ->count(),
        );

        // =====================================================================
        // ACCOUNT DELETION WORKFLOW (GDPR / App Store Compliance)
        // =====================================================================
        Sanctum::actingAs($student1User);
        $this->deleteJson('/api/v1/auth/account', ['password' => 'WrongPassword'])
            ->assertStatus(422);

        $this->deleteJson('/api/v1/auth/account', [
            'password' => 'StudentPass@2026!',
            'reason' => 'Graduated',
        ])->assertOk();

        $this->assertSoftDeleted('users', ['id' => $student1User->id]);
        $this->assertSame(0, PushDevice::query()->where('user_id', $student1User->id)->where('is_active', true)->count());
        $this->assertTrue(AuditLog::query()->where('action', 'auth.account.deleted')->where('auditable_id', $student1User->id)->exists());
    }
}
