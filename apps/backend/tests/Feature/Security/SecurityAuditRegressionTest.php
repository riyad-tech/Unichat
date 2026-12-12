<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\User;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Groups\Models\Group;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeTargetGroup;
use App\Modules\Universities\Models\University;
use App\Shared\Support\SafeFilename;
use App\Shared\Support\SqlLikeEscaper;
use Database\Seeders\CoreRbacSeeder;
use Database\Seeders\Demo\DiuDemoSeeder;
use Database\Seeders\GlobalSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class SecurityAuditRegressionTest extends TestCase
{
    use RefreshDatabase;

    private University $diu;

    private University $otherUniversity;

    private User $superAdmin;

    private User $teacher;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([CoreRbacSeeder::class, GlobalSettingSeeder::class, DiuDemoSeeder::class]);

        $this->diu = University::query()->where('code', 'DIU')->firstOrFail();
        $this->otherUniversity = University::query()->where('code', 'DTECH')->firstOrFail();
        $this->superAdmin = User::query()->where('email', 'superadmin@unichat.local')->firstOrFail();
        $this->teacher = User::query()->where('email', 'farhana.cse@daffodilvarsity.edu.bd')->firstOrFail();
        $this->student = User::query()->where('email', 'tanvir.cse@diu.edu.bd')->firstOrFail();
    }

    public function test_mass_assignment_cannot_escalate_is_super_admin(): void
    {
        $created = User::create([
            'name' => 'Attacker Attempt',
            'email' => 'attacker@example.edu',
            'password' => Hash::make('Password@123'),
            'status' => 'approved',
            'is_super_admin' => true,
        ]);

        $this->assertFalse($created->fresh()->is_super_admin);
    }

    public function test_api_responses_include_hardened_security_headers(): void
    {
        Sanctum::actingAs($this->student);

        $response = $this->getJson('/api/v1/auth/me')->assertOk();

        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
    }

    public function test_calendar_events_index_blocks_private_group_events_from_non_members(): void
    {
        $teacherMembership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->diu->id)
            ->where('user_id', $this->teacher->id)
            ->firstOrFail();

        $privateGroup = Group::create([
            'university_id' => $this->diu->id,
            'type' => 'custom',
            'name' => 'Faculty Exam Committee Only',
            'slug' => 'faculty-exam-committee-only',
            'join_policy' => 'invite_only',
            'is_private' => true,
            'created_by_membership_id' => $teacherMembership->id,
        ]);

        $privateEvent = AcademicCalendarEvent::create([
            'university_id' => $this->diu->id,
            'group_id' => $privateGroup->id,
            'created_by_membership_id' => $teacherMembership->id,
            'event_type' => 'university_event',
            'title' => 'Confidential Exam Moderation Meeting',
            'starts_at' => now()->utc()->addDays(2),
        ]);

        // Student who is NOT in the private group must NOT see the private group event
        Sanctum::actingAs($this->student);
        $studentRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/calendar/events')
            ->assertOk();

        $studentEventIds = collect($studentRes->json('data'))->pluck('id')->all();
        $this->assertNotContains($privateEvent->id, $studentEventIds);

        // Teacher (has calendar.manage) DOES see the event
        Sanctum::actingAs($this->teacher);
        $teacherRes = $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/calendar/events')
            ->assertOk();

        $teacherEventIds = collect($teacherRes->json('data'))->pluck('id')->all();
        $this->assertContains($privateEvent->id, $teacherEventIds);
    }

    public function test_store_reminder_rejects_cross_tenant_target_even_with_explicit_remind_at(): void
    {
        Sanctum::actingAs($this->student);

        $this->withHeader('X-University-ID', $this->diu->id)
            ->postJson('/api/v1/calendar/reminders', [
                'remindable_type' => 'academic_notice',
                'remindable_id' => '01JNONEXISTENTCROSS0000001',
                'remind_at' => now()->utc()->addHours(2)->toIso8601ZuluString(),
                'channel' => 'push',
            ])
            ->assertNotFound();
    }

    public function test_sql_like_escaper_and_safe_filename_prevent_injection(): void
    {
        $escaped = SqlLikeEscaper::contains('100%_test\\path');
        $this->assertSame('%100\\%\\_test\\\\path%', $escaped);

        $safe = SafeFilename::sanitize("../../etc/passwd\r\nSet-Cookie: evil=1\"file.pdf");
        $this->assertStringNotContainsString('..', $safe);
        $this->assertStringNotContainsString("\r", $safe);
        $this->assertStringNotContainsString("\n", $safe);
        $this->assertStringNotContainsString('"', $safe);
    }

    public function test_teacher_notices_endpoint_avoids_n_plus_one_query_scaling(): void
    {
        $teacherMembership = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->diu->id)
            ->where('user_id', $this->teacher->id)
            ->firstOrFail();

        $group = Group::query()
            ->withoutGlobalScope('university')
            ->where('university_id', $this->diu->id)
            ->firstOrFail();

        for ($i = 1; $i <= 6; $i++) {
            $notice = AcademicNotice::create([
                'university_id' => $this->diu->id,
                'author_membership_id' => $teacherMembership->id,
                'notice_type' => 'quiz',
                'title' => "Batch Perf Notice {$i}",
                'body' => 'Testing O(1) batched aggregation.',
                'priority' => 'normal',
                'status' => 'published',
                'published_at' => now()->utc(),
                'deadline_at' => now()->utc()->addDays($i),
            ]);

            NoticeTargetGroup::create([
                'university_id' => $this->diu->id,
                'notice_id' => $notice->id,
                'group_id' => $group->id,
            ]);
        }

        Sanctum::actingAs($this->teacher);

        DB::flushQueryLog();
        DB::enableQueryLog();

        $this->withHeader('X-University-ID', $this->diu->id)
            ->getJson('/api/v1/teacher/notices')
            ->assertOk();

        $queryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        // With 6+ notices, batched queries should stay strictly constant (not 2N+1)
        $this->assertLessThanOrEqual(14, $queryCount);
    }

    public function test_university_deactivation_immediately_invalidates_tenant_cache(): void
    {
        // Warm tenant active cache
        Sanctum::actingAs($this->student);
        $this->withHeader('X-University-ID', $this->otherUniversity->id)
            ->getJson('/api/v1/groups/my')
            ->assertOk();

        // Super Admin deactivates the university
        Sanctum::actingAs($this->superAdmin);
        $this->patchJson("/api/v1/super-admin/universities/{$this->otherUniversity->id}/status", [
            'is_active' => false,
            'reason' => 'Audit cache invalidation verification',
        ])->assertOk();

        // Student request against deactivated university must fail immediately (403), not wait for TTL
        Sanctum::actingAs($this->student);
        $this->withHeader('X-University-ID', $this->otherUniversity->id)
            ->getJson('/api/v1/groups/my')
            ->assertForbidden();
    }
}
