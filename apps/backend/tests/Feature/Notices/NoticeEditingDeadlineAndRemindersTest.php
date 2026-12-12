<?php

declare(strict_types=1);

namespace Tests\Feature\Notices;

use App\Models\User;
use App\Modules\Calendar\Jobs\DispatchDueRemindersJob;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notifications\Models\UserNotification;
use App\Modules\Universities\Models\University;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class NoticeEditingDeadlineAndRemindersTest extends TestCase
{
    use RefreshDatabase;

    public function test_notice_editing_deadline_update_cancellation_authorization_and_idempotent_reminder_dispatch(): void
    {
        $this->seed(CoreRbacSeeder::class);

        $univ = University::factory()->create();
        $teacherRole = Role::query()->where('scope_key', 'global')->where('slug', 'teacher')->firstOrFail();
        $studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();

        $teacherA = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $teacherAMember = UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $teacherA->id,
            'primary_role_id' => $teacherRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $teacherB = User::factory()->create(['status' => AccountStatus::Approved->value]);
        UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $teacherB->id,
            'primary_role_id' => $teacherRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $student = User::factory()->create(['status' => AccountStatus::Approved->value]);
        $studentMember = UniversityMembership::create([
            'university_id' => $univ->id,
            'user_id' => $student->id,
            'primary_role_id' => $studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $groupA = Group::factory()->create(['university_id' => $univ->id, 'created_by_membership_id' => $teacherAMember->id]);
        $unjoinedGroup = Group::factory()->create(['university_id' => $univ->id, 'created_by_membership_id' => $teacherAMember->id]);

        GroupMembership::create(['university_id' => $univ->id, 'group_id' => $groupA->id, 'membership_id' => $teacherAMember->id, 'role' => 'owner', 'status' => 'active']);
        GroupMembership::create(['university_id' => $univ->id, 'group_id' => $groupA->id, 'membership_id' => $studentMember->id, 'role' => 'member', 'status' => 'active']);

        $headers = ['X-University-ID' => $univ->id];

        // Unauthorized access: regular student CANNOT publish a notice
        Sanctum::actingAs($student);
        $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Unauthorized Student Notice',
            'body' => 'Should be forbidden',
            'notice_type' => 'general_notice',
            'target_group_ids' => [$groupA->id],
        ])->assertForbidden();

        // Teacher CANNOT publish to a group they are not a member of
        Sanctum::actingAs($teacherA);
        $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Unjoined Group Notice',
            'body' => 'Should be forbidden',
            'notice_type' => 'class_test',
            'target_group_ids' => [$unjoinedGroup->id],
        ])->assertForbidden();

        // Teacher A publishes Class Test with deadline 48h from now
        $initialDeadline = now()->utc()->addHours(48)->startOfSecond();
        $noticeId = (string) $this->withHeaders($headers)->postJson('/api/v1/notices', [
            'title' => 'Class Test 1: Normalization',
            'body' => 'Covers 1NF to BCNF.',
            'notice_type' => 'class_test',
            'target_group_ids' => [$groupA->id],
            'deadline_at' => $initialDeadline->toIso8601ZuluString(),
        ])->assertCreated()->json('data.id');

        // Another teacher (Teacher B) CANNOT edit or cancel Teacher A's notice
        Sanctum::actingAs($teacherB);
        $this->withHeaders($headers)->patchJson("/api/v1/notices/{$noticeId}", [
            'title' => 'Hijacked Title',
        ])->assertForbidden();
        $this->withHeaders($headers)->postJson("/api/v1/notices/{$noticeId}/cancel", [
            'reason' => 'Unauthorized cancellation',
        ])->assertForbidden();

        // Teacher A updates deadline (+72h) -> updates calendar, cancels old pending reminders, creates 4 new reminders, notifies student
        Sanctum::actingAs($teacherA);
        $newDeadline = now()->utc()->addHours(72)->startOfSecond();
        $this->withHeaders($headers)->patchJson("/api/v1/notices/{$noticeId}", [
            'title' => 'Class Test 1: Normalization (Extended)',
            'deadline_at' => $newDeadline->toIso8601ZuluString(),
        ])->assertOk()
            ->assertJsonPath('data.title', 'Class Test 1: Normalization (Extended)');

        $calendarEvent = AcademicCalendarEvent::query()
            ->where('source_type', 'academic_notice')
            ->where('source_id', $noticeId)
            ->firstOrFail();
        $this->assertSame($newDeadline->toIso8601ZuluString(), $calendarEvent->starts_at->utc()->toIso8601ZuluString());

        $this->assertSame(4, Reminder::query()->where('remindable_id', $noticeId)->where('status', 'cancelled')->count());
        $this->assertSame(4, Reminder::query()->where('remindable_id', $noticeId)->where('status', 'pending')->count());

        $this->assertTrue(
            UserNotification::query()
                ->where('user_id', $student->id)
                ->where('title', 'like', 'Deadline Updated:%')
                ->exists(),
        );

        // Travel forward to trigger the 24h reminder (48h from now = 24h before 72h deadline)
        $this->travel(48)->hours();
        (new DispatchDueRemindersJob)->handle();
        // Run a second time immediately to prove idempotency (zero duplicate reminder notifications!)
        (new DispatchDueRemindersJob)->handle();

        $this->assertSame(
            1,
            UserNotification::query()
                ->where('user_id', $student->id)
                ->where('category', 'reminder')
                ->count(),
        );
        $this->assertSame(1, Reminder::query()->where('remindable_id', $noticeId)->where('status', 'sent')->count());
        $this->assertSame(3, Reminder::query()->where('remindable_id', $noticeId)->where('status', 'pending')->count());

        // Teacher A cancels the notice -> remaining pending reminders cancelled, calendar soft-deleted, countdown = cancelled
        $this->withHeaders($headers)->postJson("/api/v1/notices/{$noticeId}/cancel", [
            'reason' => 'Rescheduled due to university holiday.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'cancelled')
            ->assertJsonPath('data.countdown.status', 'cancelled');

        $this->assertSame(0, Reminder::query()->where('remindable_id', $noticeId)->where('status', 'pending')->count());
        $this->assertSoftDeleted('academic_calendar_events', ['id' => $calendarEvent->id]);
    }
}
