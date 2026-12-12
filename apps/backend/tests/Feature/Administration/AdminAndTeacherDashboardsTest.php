<?php

declare(strict_types=1);

namespace Tests\Feature\Administration;

use App\Models\User;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Moderation\Models\ModerationReport;
use App\Modules\Universities\Models\University;
use Database\Seeders\CoreRbacSeeder;
use Database\Seeders\Demo\DiuDemoSeeder;
use Database\Seeders\GlobalSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class AdminAndTeacherDashboardsTest extends TestCase
{
    use RefreshDatabase;

    private University $diu;

    private University $otherUniversity;

    private User $superAdmin;

    private User $diuAdmin;

    private User $teacher;

    private User $student;

    private UniversityMembership $studentDiuMembership;

    private UniversityMembership $studentOtherMembership;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([CoreRbacSeeder::class, GlobalSettingSeeder::class, DiuDemoSeeder::class]);

        $this->diu = University::query()->where('code', 'DIU')->firstOrFail();
        $this->otherUniversity = University::query()->where('code', 'DTECH')->firstOrFail();
        $this->superAdmin = User::query()->where('email', 'superadmin@unichat.local')->firstOrFail();
        $this->diuAdmin = User::query()->where('email', 'admin@diu.edu.bd')->firstOrFail();
        $this->teacher = User::query()->where('email', 'farhana.cse@daffodilvarsity.edu.bd')->firstOrFail();
        $this->student = User::query()->where('email', 'tanvir.cse@diu.edu.bd')->firstOrFail();

        $this->studentDiuMembership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('user_id', $this->student->id)
            ->where('university_id', $this->diu->id)
            ->firstOrFail();

        $this->studentOtherMembership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('user_id', $this->student->id)
            ->where('university_id', $this->otherUniversity->id)
            ->firstOrFail();
    }

    public function test_super_admin_can_view_users_admins_audit_security_logs_and_reports(): void
    {
        SecurityLoginLog::create([
            'user_id' => $this->student->id,
            'university_id' => $this->diu->id,
            'identifier_attempted' => $this->student->email,
            'event_type' => 'login_success',
            'succeeded' => true,
            'ip_address' => '127.0.0.1',
            'created_at' => now()->utc(),
        ]);

        $report = ModerationReport::create([
            'university_id' => $this->diu->id,
            'reporter_membership_id' => $this->studentDiuMembership->id,
            'target_type' => 'message',
            'target_id' => '01J00000000000000000000001',
            'reason' => 'spam',
            'details' => 'Repeated spam links in course chat.',
            'status' => 'open',
        ]);

        // University admin must be blocked from Super Admin plane
        Sanctum::actingAs($this->diuAdmin);
        $this->getJson('/api/v1/super-admin/users')->assertForbidden();
        $this->getJson('/api/v1/super-admin/security-logs')->assertForbidden();
        $this->getJson('/api/v1/super-admin/reports')->assertForbidden();

        // Super Admin has full governance visibility
        Sanctum::actingAs($this->superAdmin);
        $this->getJson('/api/v1/super-admin/users')->assertOk()->assertJsonPath('success', true);
        $this->getJson('/api/v1/super-admin/admins')->assertOk()->assertJsonPath('success', true);
        $this->getJson('/api/v1/super-admin/audit-logs')->assertOk()->assertJsonPath('success', true);
        $this->getJson('/api/v1/super-admin/security-logs')
            ->assertOk()
            ->assertJsonPath('data.0.event_type', 'login_success');

        $platformReports = $this->getJson('/api/v1/super-admin/reports')->assertOk();
        $this->assertContains($report->id, collect($platformReports->json('data'))->pluck('id')->all());

        $this->postJson("/api/v1/super-admin/reports/{$report->id}/resolve", [
            'status' => 'resolved',
            'resolution_notes' => 'Reviewed and confirmed moderation compliance.',
        ])->assertOk()->assertJsonPath('data.status', 'resolved');

        $this->assertTrue(
            AuditLog::query()->where('action', 'super_admin.moderation.report.resolved')->exists(),
        );
    }

    public function test_university_admin_dashboard_and_reports_enforce_strict_tenant_isolation(): void
    {
        $diuReport = ModerationReport::create([
            'university_id' => $this->diu->id,
            'reporter_membership_id' => $this->studentDiuMembership->id,
            'target_type' => 'group',
            'target_id' => '01J00000000000000000000002',
            'reason' => 'inappropriate',
            'details' => 'Off-topic spam in DIU group.',
            'status' => 'open',
        ]);

        $otherReport = ModerationReport::create([
            'university_id' => $this->otherUniversity->id,
            'reporter_membership_id' => $this->studentOtherMembership->id,
            'target_type' => 'message',
            'target_id' => '01J00000000000000000000003',
            'reason' => 'harassment',
            'details' => 'Private DEMO university incident.',
            'status' => 'open',
        ]);

        // Student cannot access University Admin dashboard or moderation queue
        Sanctum::actingAs($this->student);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/admin/dashboard')
            ->assertForbidden();
        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/admin/reports')
            ->assertForbidden();

        // DIU Admin accesses DIU dashboard and sees ONLY DIU reports
        Sanctum::actingAs($this->diuAdmin);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('data.university_id', $this->diu->id)
            ->assertJsonPath('data.metrics.open_reports', 1);

        $reportsRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/admin/reports')
            ->assertOk();
        $reportIds = collect($reportsRes->json('data'))->pluck('id')->all();
        $this->assertContains($diuReport->id, $reportIds);
        $this->assertNotContains($otherReport->id, $reportIds);

        // DIU Admin cannot resolve DEMO university's report
        $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson("/api/v1/admin/reports/{$otherReport->id}/resolve", [
                'status' => 'resolved',
                'resolution_notes' => 'Attempted cross-tenant resolve.',
            ])
            ->assertNotFound();

        // DIU Admin cannot switch context header to DEMO university
        $this->withHeader('X-University-ID', $this->otherUniversity->id)
            ->getJson('/api/v1/admin/dashboard')
            ->assertForbidden();

        // DIU Admin resolves DIU report cleanly with audit trail
        $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson("/api/v1/admin/reports/{$diuReport->id}/resolve", [
                'status' => 'resolved',
                'action_type' => 'warn',
                'resolution_notes' => 'Issued official warning to offender.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'resolved');

        $this->assertTrue(
            AuditLog::query()
                ->where('university_id', $this->diu->id)
                ->where('action', 'moderation.report.resolved')
                ->exists(),
        );
    }

    public function test_teacher_courses_tasks_submissions_grading_and_notice_read_statistics(): void
    {
        $group = Group::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->diu->id)
            ->whereNotNull('course_offering_id')
            ->firstOrFail();

        $offering = CourseOffering::query()
            ->withoutGlobalScope('university')
            ->findOrFail($group->course_offering_id);

        // Students cannot access teacher courses/tasks APIs
        Sanctum::actingAs($this->student);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/teacher/courses')
            ->assertForbidden();

        // Teacher views courses & enrolled student roster
        Sanctum::actingAs($this->teacher);
        $teacherCourses = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/teacher/courses')
            ->assertOk();
        $this->assertContains($offering->id, collect($teacherCourses->json('data'))->pluck('id')->all());

        $studentsRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson("/api/v1/teacher/courses/{$offering->id}/students")
            ->assertOk();
        $this->assertGreaterThanOrEqual(1, (int) $studentsRes->json('data.student_count'));

        // Teacher creates an assignment task with deadline
        $createTask = $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson('/api/v1/teacher/tasks', [
                'course_offering_id' => $offering->id,
                'group_id' => $group->id,
                'task_type' => 'assignment',
                'title' => 'Assignment 2: Red-Black Trees',
                'instructions' => 'Implement insertion and balancing.',
                'max_score' => 20,
                'due_at' => now()->utc()->addDays(4)->toIso8601ZuluString(),
                'status' => 'published',
            ])
            ->assertCreated();

        $taskId = (string) $createTask->json('data.id');

        // Enrolled student submits the assignment
        Sanctum::actingAs($this->student);
        $submitRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson("/api/v1/tasks/{$taskId}/submit", [
                'submission_text' => 'Completed Red-Black Tree implementation with unit tests.',
            ])
            ->assertCreated();

        $submissionId = (string) $submitRes->json('data.id');

        // Teacher lists submissions & grades student submission
        Sanctum::actingAs($this->teacher);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson("/api/v1/teacher/tasks/{$taskId}/submissions")
            ->assertOk()
            ->assertJsonPath('data.submission_count', 1);

        $this->withHeader('X-University-ID', $this->diu->id)
            ->patchJson("/api/v1/teacher/submissions/{$submissionId}/grade", [
                'score' => 18.5,
                'feedback' => 'Clean rotation logic and well-tested.',
                'status' => 'graded',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'graded');

        // Teacher creates a notice and checks read statistics
        $noticeRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson('/api/v1/notices', [
                'title' => 'Quiz 3 Announcement',
                'body' => 'Covers balanced BSTs and heaps.',
                'notice_type' => 'quiz',
                'priority' => 'important',
                'course_id' => $offering->course_id,
                'course_offering_id' => $offering->id,
                'target_group_ids' => [$group->id],
                'deadline_at' => now()->utc()->addDays(2)->toIso8601ZuluString(),
                'requires_acknowledgement' => true,
            ])
            ->assertCreated();

        $noticeId = (string) $noticeRes->json('data.id');

        // Student reads & acknowledges the notice
        Sanctum::actingAs($this->student);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson("/api/v1/notice-center/{$noticeId}/read")
            ->assertOk();
        $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson("/api/v1/notice-center/{$noticeId}/acknowledge")
            ->assertOk();

        // Teacher inspects read statistics
        Sanctum::actingAs($this->teacher);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/teacher/notices')
            ->assertOk();

        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson("/api/v1/teacher/notices/{$noticeId}/stats")
            ->assertOk()
            ->assertJsonPath('data.summary.read_count', 1)
            ->assertJsonPath('data.summary.acknowledged_count', 1);
    }

    public function test_other_university_teacher_cannot_view_diu_course_students(): void
    {
        $otherTeacher = User::factory()->create(['status' => 'approved']);
        $teacherRole = Role::query()->where('slug', 'teacher')->firstOrFail();

        UniversityMembership::create([
            'user_id' => $otherTeacher->id,
            'university_id' => $this->otherUniversity->id,
            'primary_role_id' => $teacherRole->id,
            'status' => 'approved',
            'verified_at' => now()->utc(),
        ]);

        $diuOffering = CourseOffering::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->diu->id)
            ->firstOrFail();

        Sanctum::actingAs($otherTeacher);
        $this->withHeader('X-University-ID', $this->otherUniversity->id)
            ->getJson("/api/v1/teacher/courses/{$diuOffering->id}/students")
            ->assertNotFound();
    }

    public function test_student_can_list_submit_files_download_and_view_grades_for_enrolled_tasks(): void
    {
        Storage::fake('local');

        $group = Group::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->diu->id)
            ->whereNotNull('course_offering_id')
            ->firstOrFail();

        $offering = CourseOffering::query()
            ->withoutGlobalScope('university')
            ->findOrFail($group->course_offering_id);

        // Teacher creates one published task and one draft task (draft must remain hidden from students)
        Sanctum::actingAs($this->teacher);
        $publishedRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson('/api/v1/teacher/tasks', [
                'course_offering_id' => $offering->id,
                'task_type' => 'lab_report',
                'title' => 'Lab 4: Query Optimization Report',
                'instructions' => 'Upload PDF report with EXPLAIN plans.',
                'max_score' => 25,
                'due_at' => now()->utc()->addDays(3)->toIso8601ZuluString(),
                'status' => 'published',
            ])
            ->assertCreated();

        $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson('/api/v1/teacher/tasks', [
                'course_offering_id' => $offering->id,
                'task_type' => 'quiz',
                'title' => 'Draft Hidden Quiz',
                'due_at' => now()->utc()->addDays(5)->toIso8601ZuluString(),
                'status' => 'draft',
            ])
            ->assertCreated();

        $taskId = (string) $publishedRes->json('data.id');

        // Student sees only the published task as pending
        Sanctum::actingAs($this->student);
        $listRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/tasks')
            ->assertOk();

        $tasks = collect($listRes->json('data.tasks'));
        $this->assertTrue($tasks->contains(fn ($t) => $t['id'] === $taskId && $t['student_status'] === 'pending'));
        $this->assertFalse($tasks->contains(fn ($t) => $t['title'] === 'Draft Hidden Quiz'));

        // Student submits with text + PDF file
        $pdf = UploadedFile::fake()->create('lab4-report.pdf', 120, 'application/pdf');
        $submitRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->post("/api/v1/tasks/{$taskId}/submit", [
                'submission_text' => 'Attached my query optimization report.',
                'files' => [$pdf],
            ])
            ->assertCreated();

        $submissionId = (string) $submitRes->json('data.id');
        $fileObjectId = (string) $submitRes->json('data.files.0.file_object_id');
        $this->assertNotEmpty($fileObjectId);

        // Student can download own submitted file
        $this->withHeader('X-University-ID', $this->diu->id)
            ->get("/api/v1/submissions/{$submissionId}/files/{$fileObjectId}")
            ->assertOk();

        // Teacher can download student's submitted file and grade it
        Sanctum::actingAs($this->teacher);
        $this->withHeader('X-University-ID', $this->diu->id)
            ->get("/api/v1/submissions/{$submissionId}/files/{$fileObjectId}")
            ->assertOk();

        $this->withHeader('X-University-ID', $this->diu->id)
            ->patchJson("/api/v1/teacher/submissions/{$submissionId}/grade", [
                'score' => 23,
                'feedback' => 'Excellent EXPLAIN analysis.',
                'status' => 'graded',
            ])
            ->assertOk();

        // Student sees updated graded status, score, and feedback on GET /api/v1/tasks
        Sanctum::actingAs($this->student);
        $afterRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/tasks')
            ->assertOk();

        $gradedTask = collect($afterRes->json('data.tasks'))->firstWhere('id', $taskId);
        $this->assertSame('graded', $gradedTask['student_status']);
        $this->assertSame('23.00', $gradedTask['latest_submission']['score']);
        $this->assertSame('Excellent EXPLAIN analysis.', $gradedTask['latest_submission']['feedback']);
    }
}
