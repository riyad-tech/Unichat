<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Modules\Administration\Models\AuditLog;
use App\Modules\Assignments\Models\AcademicTask;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Universities\Models\University;
use App\Shared\Audit\AuditLogger;
use App\Shared\Context\UniversityContext;
use Database\Seeders\CoreRbacSeeder;
use Database\Seeders\Demo\DiuDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class SeedersAndAuditLogTest extends TestCase
{
    use RefreshDatabase;

    public function test_core_rbac_and_diu_demo_seeders_are_idempotent_and_populate_all_domains(): void
    {
        $this->seed(CoreRbacSeeder::class);
        $this->seed(DiuDemoSeeder::class);

        // Run a second time to verify idempotency
        $this->seed(CoreRbacSeeder::class);
        $this->seed(DiuDemoSeeder::class);

        $this->assertDatabaseCount('universities', 2);
        $this->assertDatabaseHas('universities', ['code' => 'DIU']);
        $this->assertDatabaseHas('universities', ['code' => 'DTECH']);

        // Core tables populated without duplicates
        $this->assertDatabaseCount('roles', 7);
        $this->assertGreaterThanOrEqual(20, \DB::table('permissions')->count());
        $this->assertDatabaseCount('academic_notices', 1);
        $this->assertDatabaseCount('notice_target_groups', 2);
        $this->assertDatabaseCount('notice_user_states', 2);
        $this->assertDatabaseCount('academic_tasks', 3); // assignment + quiz + presentation
        $this->assertDatabaseCount('task_submissions', 1);
        $this->assertDatabaseCount('task_submission_files', 1);
        $this->assertDatabaseCount('academic_calendar_events', 1);
        $this->assertDatabaseCount('personal_events', 1);
        $this->assertDatabaseCount('reminders', 1);
        $this->assertDatabaseCount('user_notifications', 1);
        $this->assertDatabaseCount('notification_preferences', 1);
        $this->assertDatabaseCount('push_devices', 1);
        $this->assertDatabaseCount('moderation_reports', 1);
        $this->assertDatabaseCount('moderation_actions', 1);
        $this->assertDatabaseCount('security_login_logs', 1);
    }

    public function test_database_audit_logger_persists_utc_audit_entry_with_university_context(): void
    {
        $university = University::factory()->create();

        /** @var UniversityContext $context */
        $context = app(UniversityContext::class);
        $context->set($university->id);

        try {
            /** @var AuditLogger $logger */
            $logger = app(AuditLogger::class);
            $logger->record(
                action: 'university.settings.updated',
                auditableType: University::class,
                auditableId: $university->id,
                before: ['is_active' => true],
                after: ['is_active' => false],
                metadata: ['reason' => 'scheduled maintenance'],
            );
        } finally {
            $context->reset();
        }

        $log = AuditLog::query()->where('action', 'university.settings.updated')->firstOrFail();
        $this->assertSame($university->id, $log->university_id);
        $this->assertSame(['is_active' => true], $log->before_json);
        $this->assertSame(['is_active' => false], $log->after_json);
        $this->assertNotNull($log->created_at);
    }

    public function test_soft_deletes_preserve_records_on_core_domain_models(): void
    {
        $this->seed(CoreRbacSeeder::class);
        $this->seed(DiuDemoSeeder::class);

        $notice = AcademicNotice::query()->firstOrFail();
        $notice->delete();

        $this->assertSoftDeleted('academic_notices', ['id' => $notice->id]);
        $this->assertSame(0, AcademicNotice::query()->count());
        $this->assertSame(1, AcademicNotice::withTrashed()->count());

        $task = AcademicTask::query()->firstOrFail();
        $task->delete();
        $this->assertSoftDeleted('academic_tasks', ['id' => $task->id]);
    }
}
