<?php

declare(strict_types=1);

namespace Tests\Feature\Notices;

use App\Models\User;
use App\Modules\Academic\Models\Course;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Departments\Models\Department;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Events\NoticePublished;
use App\Modules\Notices\Jobs\ProcessPublishedNoticeJob;
use App\Modules\Notices\Services\NoticeReminderScheduler;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class SmartNoticeCenterAggregationTest extends TestCase
{
    use RefreshDatabase;

    private University $university;

    private Course $course;

    private User $teacherUser;

    private UniversityMembership $teacherMember;

    private User $multiGroupStudentUser;

    private UniversityMembership $multiGroupStudentMember;

    private User $outsiderStudentUser;

    private Group $groupA;

    private Group $groupB;

    private Group $groupUnjoined;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->university = University::factory()->create();
        $dept = Department::factory()->create(['university_id' => $this->university->id]);
        $this->course = Course::factory()->create([
            'university_id' => $this->university->id,
            'department_id' => $dept->id,
            'code' => 'CSE311',
            'title' => 'Database Management Systems',
        ]);

        $teacherRole = Role::query()->where('scope_key', 'global')->where('slug', 'teacher')->firstOrFail();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $this->teacherUser = User::factory()->create(['name' => 'Dr. Farhana Rahman', 'status' => AccountStatus::Approved->value]);
        $this->teacherMember = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->teacherUser->id,
            'primary_role_id' => $teacherRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->multiGroupStudentUser = User::factory()->create(['name' => 'Tanvir Ahmed', 'status' => AccountStatus::Approved->value]);
        $this->multiGroupStudentMember = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->multiGroupStudentUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->outsiderStudentUser = User::factory()->create(['name' => 'Outsider Student', 'status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->outsiderStudentUser->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->groupA = Group::factory()->create(['university_id' => $this->university->id, 'created_by_membership_id' => $this->teacherMember->id, 'name' => 'CSE311 Section A']);
        $this->groupB = Group::factory()->create(['university_id' => $this->university->id, 'created_by_membership_id' => $this->teacherMember->id, 'name' => 'CSE311 Section B']);
        $this->groupUnjoined = Group::factory()->create(['university_id' => $this->university->id, 'created_by_membership_id' => $this->teacherMember->id, 'name' => 'Other Section C']);

        // Teacher belongs to A & B; multiGroupStudent belongs to BOTH A & B (tests deduplication!)
        GroupMembership::create(['university_id' => $this->university->id, 'group_id' => $this->groupA->id, 'membership_id' => $this->teacherMember->id, 'role' => 'owner', 'status' => 'active']);
        GroupMembership::create(['university_id' => $this->university->id, 'group_id' => $this->groupB->id, 'membership_id' => $this->teacherMember->id, 'role' => 'owner', 'status' => 'active']);
        GroupMembership::create(['university_id' => $this->university->id, 'group_id' => $this->groupA->id, 'membership_id' => $this->multiGroupStudentMember->id, 'role' => 'member', 'status' => 'active']);
        GroupMembership::create(['university_id' => $this->university->id, 'group_id' => $this->groupB->id, 'membership_id' => $this->multiGroupStudentMember->id, 'role' => 'member', 'status' => 'active']);
    }

    public function test_multi_group_canonical_notice_deduplicates_student_delivery_syncs_calendar_and_schedules_4_reminders(): void
    {
        Event::fake([NoticePublished::class]);
        Storage::fake('local');

        $headers = ['X-University-ID' => $this->university->id];
        Sanctum::actingAs($this->teacherUser);

        $pdf = UploadedFile::fake()->create('assignment-brief.pdf', 180, 'application/pdf');
        $deadlineUtc = now()->utc()->addDays(3)->toIso8601ZuluString();

        // Target BOTH Group A and Group B (plus duplicate Group A ID to verify deduplication)
        $resp = $this->withHeaders(array_merge($headers, ['Accept' => 'application/json']))
            ->post('/api/v1/notices', [
                'title' => 'Assignment 2: Indexing & Query Plans',
                'body' => 'Submit your EXPLAIN ANALYZE report before the deadline.',
                'notice_type' => 'assignment',
                'priority' => 'important',
                'course_id' => $this->course->id,
                'target_group_ids' => [$this->groupA->id, $this->groupB->id, $this->groupA->id],
                'deadline_at' => $deadlineUtc,
                'requires_acknowledgement' => true,
                'attachments' => [$pdf],
            ])->assertCreated();

        $noticeId = (string) $resp->json('data.id');
        $fileId = (string) $resp->json('data.attachments.0.file_object_id');

        // Exactly ONE canonical notice row and TWO target group rows (no per-student duplication!)
        $this->assertDatabaseCount('academic_notices', 1);
        $this->assertDatabaseCount('notice_target_groups', 2);

        // Calendar automatically synced
        $this->assertTrue(
            AcademicCalendarEvent::query()
                ->where('source_type', 'academic_notice')
                ->where('source_id', $noticeId)
                ->exists(),
        );

        Event::assertDispatched(NoticePublished::class);

        // Student in BOTH targeted groups receives exactly ONE notification and ONE set of 4 reminders (24h, 3h, 30m, 0m)
        $this->assertSame(
            1,
            UserNotification::query()
                ->where('user_id', $this->multiGroupStudentUser->id)
                ->where('category', 'notice')
                ->count(),
        );

        $offsets = Reminder::query()
            ->where('user_id', $this->multiGroupStudentUser->id)
            ->where('remindable_type', 'academic_notice')
            ->where('remindable_id', $noticeId)
            ->orderByDesc('offset_minutes')
            ->pluck('offset_minutes')
            ->all();
        $this->assertSame([1440, 180, 30, 0], $offsets);

        // Re-running ProcessPublishedNoticeJob must be idempotent for reminders (still exactly 4)
        (new ProcessPublishedNoticeJob($this->university->id, $noticeId))->handle(app(NoticeReminderScheduler::class));
        $this->assertSame(4, Reminder::query()->where('remindable_id', $noticeId)->count());

        // Student sees ONE deduplicated item in Notice Center with all required display fields & Asia/Dhaka countdown
        Sanctum::actingAs($this->multiGroupStudentUser);
        $centerResp = $this->withHeaders($headers)
            ->getJson('/api/v1/notice-center')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $noticeId)
            ->assertJsonPath('data.0.course.title', 'Database Management Systems')
            ->assertJsonPath('data.0.teacher.name', 'Dr. Farhana Rahman')
            ->assertJsonPath('data.0.notice_type', 'assignment')
            ->assertJsonPath('data.0.countdown.status', 'upcoming')
            ->assertJsonPath('data.0.countdown.display_timezone', 'Asia/Dhaka')
            ->assertJsonPath('data.0.user_state.is_read', false);

        $this->assertCount(2, $centerResp->json('data.0.source_groups'));

        // Eligible student can download private attachment
        $this->withHeaders($headers)->get("/api/v1/notices/{$noticeId}/attachments/{$fileId}")->assertOk();

        // Outsider student CANNOT view notice or download private attachment
        Sanctum::actingAs($this->outsiderStudentUser);
        $this->withHeaders($headers)->getJson('/api/v1/notice-center')->assertOk()->assertJsonCount(0, 'data');
        $this->withHeaders($headers)->getJson("/api/v1/notice-center/{$noticeId}")->assertForbidden();
        $this->withHeaders($headers)->get("/api/v1/notices/{$noticeId}/attachments/{$fileId}", ['Accept' => 'application/json'])->assertForbidden();
    }

    public function test_notice_center_supports_all_filters_user_states_and_countdown_statuses(): void
    {
        $headers = ['X-University-ID' => $this->university->id];
        Sanctum::actingAs($this->teacherUser);

        // 1. Urgent Quiz (2 hours away -> status: urgent)
        $quizId = (string) $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Quiz 1: SQL Joins',
            'body' => 'Bring student ID card.',
            'notice_type' => 'quiz',
            'course_id' => $this->course->id,
            'target_group_ids' => [$this->groupA->id],
            'deadline_at' => now()->utc()->addHours(2)->toIso8601ZuluString(),
        ])->assertCreated()->json('data.id');

        // 2. Due Soon Lab Task (12 hours away -> status: due_soon)
        $labId = (string) $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Lab Task 3: Stored Procedures',
            'body' => 'Push scripts to lab portal.',
            'notice_type' => 'lab_task',
            'target_group_ids' => [$this->groupA->id],
            'deadline_at' => now()->utc()->addHours(12)->toIso8601ZuluString(),
        ])->assertCreated()->json('data.id');

        // 3. Overdue Presentation (2 hours ago -> status: overdue)
        $presId = (string) $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Group Presentation Slides',
            'body' => 'Upload slide deck.',
            'notice_type' => 'presentation',
            'target_group_ids' => [$this->groupB->id],
            'deadline_at' => now()->utc()->subHours(2)->toIso8601ZuluString(),
        ])->assertCreated()->json('data.id');

        // 4. Final Exam (5 days away -> exam filter + upcoming)
        $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Final Exam Routine Published',
            'body' => 'Check seat plan.',
            'notice_type' => 'final_exam',
            'target_group_ids' => [$this->groupB->id],
            'deadline_at' => now()->utc()->addDays(5)->toIso8601ZuluString(),
        ])->assertCreated();

        // 5. General Notice (no deadline)
        $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Department Seminar Invitation',
            'body' => 'Open to all CSE students.',
            'notice_type' => 'general_notice',
            'target_group_ids' => [$this->groupA->id],
        ])->assertCreated();

        Sanctum::actingAs($this->multiGroupStudentUser);

        // Verify countdown statuses
        $this->withHeaders($headers)->getJson("/api/v1/notice-center/{$quizId}")
            ->assertOk()
            ->assertJsonPath('data.countdown.status', 'urgent');

        $this->withHeaders($headers)->getJson("/api/v1/notice-center/{$labId}")
            ->assertOk()
            ->assertJsonPath('data.countdown.status', 'due_soon');

        $this->withHeaders($headers)->getJson("/api/v1/notice-center/{$presId}")
            ->assertOk()
            ->assertJsonPath('data.countdown.status', 'overdue');

        // Mark quiz as read + saved, mark lab task as completed
        $this->withHeaders($headers)->postJson("/api/v1/notice-center/{$quizId}/read")->assertOk();
        $this->withHeaders($headers)->postJson("/api/v1/notice-center/{$quizId}/save")->assertOk()->assertJsonPath('data.is_saved', true);
        $this->withHeaders($headers)->postJson("/api/v1/notice-center/{$quizId}/acknowledge")->assertOk()->assertJsonPath('data.is_acknowledged', true);
        $this->withHeaders($headers)->postJson("/api/v1/notice-center/{$labId}/complete")
            ->assertOk()
            ->assertJsonPath('data.is_completed', true)
            ->assertJsonPath('data.countdown.status', 'completed');

        // Verify Notice Center Filters
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=all')->assertOk()->assertJsonCount(5, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=quiz')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=lab_task')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=presentation')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=exam')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=general')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=saved')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=completed')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=overdue')->assertOk()->assertJsonCount(1, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=unread')->assertOk()->assertJsonCount(3, 'data');
        $this->withHeaders($headers)->getJson('/api/v1/notice-center?filter=upcoming')->assertOk()->assertJsonCount(2, 'data');
    }
}
