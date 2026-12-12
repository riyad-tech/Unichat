<?php

declare(strict_types=1);

namespace Tests\Feature\Calendar;

use App\Models\User;
use App\Modules\Calendar\Jobs\DispatchDueRemindersJob;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\NoticeUserState;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class AcademicPlannerAndCalendarTest extends TestCase
{
    use RefreshDatabase;

    private University $university;

    private User $teacher;

    private UniversityMembership $teacherMember;

    private User $student;

    private UniversityMembership $studentMember;

    private Group $group;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);

        $this->university = University::factory()->create();
        $teacherRole = Role::query()->where('scope_key', 'global')->where('slug', 'teacher')->firstOrFail();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $this->teacher = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $this->teacherMember = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->teacher->id,
            'primary_role_id' => $teacherRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->student = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $this->studentMember = UniversityMembership::create([
            'university_id' => $this->university->id,
            'user_id' => $this->student->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $this->group = Group::factory()->create([
            'university_id' => $this->university->id,
            'created_by_membership_id' => $this->teacherMember->id,
        ]);

        GroupMembership::create(['university_id' => $this->university->id, 'group_id' => $this->group->id, 'membership_id' => $this->teacherMember->id, 'role' => 'owner', 'status' => 'active']);
        GroupMembership::create(['university_id' => $this->university->id, 'group_id' => $this->group->id, 'membership_id' => $this->studentMember->id, 'role' => 'member', 'status' => 'active']);
    }

    public function test_notice_deadlines_sync_to_calendar_without_duplication_on_edits_and_respect_custom_reminders(): void
    {
        $headers = ['X-University-ID' => $this->university->id];

        // Student customizes default reminder offsets to [720, 60] minutes via email
        Sanctum::actingAs($this->student);
        $this->withHeaders($headers)->putJson('/api/v1/calendar/reminder-preferences', [
            'default_offsets_minutes' => [60, 720],
            'default_channel' => 'email',
            'reminders_enabled' => true,
        ])->assertOk()
            ->assertJsonPath('data.default_offsets_minutes', [720, 60])
            ->assertJsonPath('data.default_channel', 'email');

        // Teacher publishes an assignment notice
        Sanctum::actingAs($this->teacher);
        $initialDeadline = now()->utc()->addDays(2)->startOfHour();
        $noticeId = (string) $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Assignment 3: Query Optimization',
            'body' => 'Optimize 5 SQL queries.',
            'notice_type' => 'assignment',
            'target_group_ids' => [$this->group->id],
            'deadline_at' => $initialDeadline->toIso8601ZuluString(),
        ])->assertCreated()->json('data.id');

        // Calendar event imported automatically with event_type = assignment
        $this->assertSame(1, AcademicCalendarEvent::query()->where('source_type', 'academic_notice')->where('source_id', $noticeId)->count());
        $calEvent = AcademicCalendarEvent::query()->where('source_type', 'academic_notice')->where('source_id', $noticeId)->firstOrFail();
        $this->assertSame('assignment', $calEvent->event_type);

        // Student's customized offsets [720, 60] & channel 'email' were honored!
        $reminders = Reminder::query()
            ->where('user_id', $this->student->id)
            ->where('remindable_type', 'academic_notice')
            ->where('remindable_id', $noticeId)
            ->orderByDesc('offset_minutes')
            ->get();
        $this->assertSame([720, 60], $reminders->pluck('offset_minutes')->all());
        $this->assertSame(['email', 'email'], $reminders->pluck('channel')->all());

        // Edit the notice title and deadline TWICE -> still EXACTLY 1 calendar event (never duplicated!)
        $updatedDeadline = now()->utc()->addDays(4)->startOfHour();
        $this->withHeaders($headers)->patchJson("/api/v1/notices/{$noticeId}", [
            'title' => 'Assignment 3: Query Optimization (Revised)',
            'deadline_at' => $updatedDeadline->toIso8601ZuluString(),
        ])->assertOk();

        $this->withHeaders($headers)->patchJson("/api/v1/notices/{$noticeId}", [
            'title' => 'Assignment 3: Query Optimization (Final)',
        ])->assertOk();

        $this->assertSame(1, AcademicCalendarEvent::query()->where('source_type', 'academic_notice')->where('source_id', $noticeId)->count());
        $calEvent->refresh();
        $this->assertSame('Assignment 3: Query Optimization (Final)', $calEvent->title);
        $this->assertSame($updatedDeadline->toIso8601ZuluString(), $calEvent->starts_at->utc()->toIso8601ZuluString());

        // Student marks the calendar event saved & completed -> syncs back to notice_user_states!
        Sanctum::actingAs($this->student);
        $this->withHeaders($headers)->postJson("/api/v1/calendar/events/{$calEvent->id}/save")->assertOk()->assertJsonPath('data.is_saved', true);
        $this->withHeaders($headers)->postJson("/api/v1/calendar/events/{$calEvent->id}/complete")->assertOk()->assertJsonPath('data.is_completed', true);

        $noticeState = NoticeUserState::query()
            ->where('notice_id', $noticeId)
            ->where('membership_id', $this->studentMember->id)
            ->firstOrFail();
        $this->assertTrue($noticeState->is_saved);
        $this->assertTrue($noticeState->is_completed);
    }

    public function test_calendar_views_timezone_conversion_overdue_highlighting_conflict_detection_and_personal_reminders(): void
    {
        $headers = ['X-University-ID' => $this->university->id];
        Sanctum::actingAs($this->teacher);

        // Two overlapping exams on Dec 18, 2026 at 04:00-05:30 UTC (10:00-11:30 AM Asia/Dhaka) and 05:00-06:30 UTC (11:00 AM-12:30 PM Asia/Dhaka)
        $midterm = $this->withHeaders($headers)->postJson('/api/v1/calendar/events', [
            'event_type' => 'midterm',
            'title' => 'CSE311 Midterm Exam',
            'starts_at' => '2026-12-18T04:00:00Z',
            'ends_at' => '2026-12-18T05:30:00Z',
            'group_id' => $this->group->id,
        ])->assertCreated();
        $midtermId = (string) $midterm->json('data.id');

        $labExam = $this->withHeaders($headers)->postJson('/api/v1/calendar/events', [
            'event_type' => 'lab_exam',
            'title' => 'CSE312 Lab Exam',
            'starts_at' => '2026-12-18T05:00:00Z',
            'ends_at' => '2026-12-18T06:30:00Z',
            'group_id' => $this->group->id,
        ])->assertCreated();
        $labExamId = (string) $labExam->json('data.id');

        // An overdue class_test (yesterday)
        $this->withHeaders($headers)->postJson('/api/v1/calendar/events', [
            'event_type' => 'class_test',
            'title' => 'Overdue Class Test',
            'starts_at' => now()->utc()->subHours(5)->toIso8601ZuluString(),
            'ends_at' => now()->utc()->subHours(4)->toIso8601ZuluString(),
            'group_id' => $this->group->id,
        ])->assertCreated();

        // Student adds a personal event with automatic 30-minute personal reminder
        Sanctum::actingAs($this->student);
        $personalResp = $this->withHeaders($headers)->postJson('/api/v1/calendar/personal-events', [
            'title' => 'Study Group Prep Session',
            'category' => 'study',
            'starts_at' => '2026-12-18T19:00:00Z', // 01:00 AM on Dec 19 in Asia/Dhaka (+06:00)! Tests timezone day boundary!
            'ends_at' => '2026-12-18T20:00:00Z',
            'is_saved' => true,
            'reminder_offset_minutes' => 30,
            'reminder_channel' => 'push',
        ])->assertCreated();

        $personalReminderId = (string) $personalResp->json('data.reminder.id');
        $this->assertNotEmpty($personalReminderId);

        // Verify Monthly, Weekly, Daily, and Agenda views + Timezone Conversion (Asia/Dhaka vs UTC)
        $monthlyDhaka = $this->withHeaders($headers)
            ->getJson('/api/v1/calendar/view?view=monthly&date=2026-12-18&timezone=Asia/Dhaka')
            ->assertOk()
            ->assertJsonPath('data.view', 'monthly')
            ->assertJsonPath('data.display_timezone', 'Asia/Dhaka')
            ->assertJsonPath('data.summary.conflict_count', 1);

        // In Asia/Dhaka (+06:00), 2026-12-18T19:00:00Z falls on local_date 2026-12-19!
        $this->assertArrayHasKey('2026-12-19', $monthlyDhaka->json('data.days'));
        $this->assertArrayHasKey('2026-12-18', $monthlyDhaka->json('data.days'));

        // In UTC, the same event falls on 2026-12-18!
        $dailyUtc = $this->withHeaders($headers)
            ->getJson('/api/v1/calendar/view?view=daily&date=2026-12-18&timezone=UTC')
            ->assertOk()
            ->assertJsonPath('data.display_timezone', 'UTC')
            ->assertJsonCount(3, 'data.events');

        $this->assertSame(1, $dailyUtc->json('data.summary.conflict_count'));

        $this->withHeaders($headers)
            ->getJson('/api/v1/calendar/view?view=weekly&date=2026-12-18&timezone=Asia/Dhaka')
            ->assertOk()
            ->assertJsonPath('data.view', 'weekly');

        $this->withHeaders($headers)
            ->getJson('/api/v1/calendar/view?view=agenda&date=2026-12-18&timezone=Asia/Dhaka')
            ->assertOk()
            ->assertJsonPath('data.view', 'agenda');

        // Verify explicit Conflict Detection endpoint
        $this->withHeaders($headers)
            ->getJson('/api/v1/calendar/conflicts?from=2026-12-18&to=2026-12-19&timezone=UTC')
            ->assertOk()
            ->assertJsonPath('data.conflict_count', 1)
            ->assertJsonPath('data.conflicts.0.event_a_id', $midtermId)
            ->assertJsonPath('data.conflicts.0.event_b_id', $labExamId);

        // Verify Overdue highlighting via /calendar/tasks?status=overdue
        $this->withHeaders($headers)
            ->getJson('/api/v1/calendar/tasks?status=overdue')
            ->assertOk()
            ->assertJsonPath('data.count', 1)
            ->assertJsonPath('data.tasks.0.is_overdue', true)
            ->assertJsonPath('data.tasks.0.countdown.status', 'overdue');

        // Verify Scheduled Reminder Delivery for Personal Event when time arrives (and idempotency!)
        $this->travelTo('2026-12-18 18:35:00');
        (new DispatchDueRemindersJob)->handle();
        (new DispatchDueRemindersJob)->handle();

        $this->assertSame(
            1,
            UserNotification::query()
                ->where('user_id', $this->student->id)
                ->where('category', 'reminder')
                ->where('title', 'Personal Reminder: Study Group Prep Session')
                ->count(),
        );
    }
}
