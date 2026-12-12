<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Actions\PublishAcademicNoticeAction;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeUserState;
use App\Modules\Universities\Models\University;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class CanonicalNoticeArchitectureTest extends TestCase
{
    use RefreshDatabase;

    private Role $teacherRole;

    private Role $studentRole;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);
        $this->teacherRole = Role::query()->where('scope_key', 'global')->where('slug', 'teacher')->firstOrFail();
        $this->studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();
    }

    public function test_one_canonical_notice_targets_multiple_groups_with_independent_user_states(): void
    {
        $univ = University::factory()->create();
        $teacher = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->teacherRole->id,
        ]);
        $studentA = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $studentB = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $unrelatedStudent = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);

        $groupA = Group::factory()->create(['university_id' => $univ->id, 'created_by_membership_id' => $teacher->id]);
        $groupB = Group::factory()->create(['university_id' => $univ->id, 'created_by_membership_id' => $teacher->id]);

        GroupMembership::create(['university_id' => $univ->id, 'group_id' => $groupA->id, 'membership_id' => $studentA->id, 'status' => 'active']);
        GroupMembership::create(['university_id' => $univ->id, 'group_id' => $groupB->id, 'membership_id' => $studentB->id, 'status' => 'active']);

        $notice = (new PublishAcademicNoticeAction)->execute(
            author: $teacher,
            attributes: [
                'title' => 'Final Lab Evaluation Notice',
                'body' => 'Bring your project documentation to the lab.',
                'priority' => 'important',
                'requires_acknowledgement' => true,
            ],
            targetGroupIds: [$groupA->id, $groupB->id],
        );

        // Exactly ONE canonical notice row exists — never duplicated per student
        $this->assertDatabaseCount('academic_notices', 1);
        $this->assertDatabaseCount('notice_target_groups', 2);

        $visibleToA = AcademicNotice::query()->visibleToMembership($studentA)->pluck('id')->all();
        $visibleToB = AcademicNotice::query()->visibleToMembership($studentB)->pluck('id')->all();
        $visibleToUnrelated = AcademicNotice::query()->visibleToMembership($unrelatedStudent)->pluck('id')->all();

        $this->assertSame([$notice->id], $visibleToA);
        $this->assertSame([$notice->id], $visibleToB);
        $this->assertSame([], $visibleToUnrelated);

        // Independent per-user read/saved/acknowledged state
        NoticeUserState::create([
            'university_id' => $univ->id,
            'notice_id' => $notice->id,
            'membership_id' => $studentA->id,
            'is_read' => true,
            'read_at' => now()->utc(),
            'is_saved' => true,
            'saved_at' => now()->utc(),
            'is_acknowledged' => true,
            'acknowledged_at' => now()->utc(),
        ]);

        NoticeUserState::create([
            'university_id' => $univ->id,
            'notice_id' => $notice->id,
            'membership_id' => $studentB->id,
            'is_read' => true,
            'read_at' => now()->utc(),
            'is_saved' => false,
            'is_acknowledged' => false,
        ]);

        $this->assertSame(2, $notice->userStates()->count());
        $this->assertSame(1, $notice->userStates()->where('is_acknowledged', true)->count());
    }

    public function test_publishing_notice_rolls_back_atomically_if_target_group_belongs_to_another_university(): void
    {
        $univA = University::factory()->create();
        $univB = University::factory()->create();

        $teacherA = UniversityMembership::factory()->create([
            'university_id' => $univA->id,
            'primary_role_id' => $this->teacherRole->id,
        ]);
        $teacherB = UniversityMembership::factory()->create([
            'university_id' => $univB->id,
            'primary_role_id' => $this->teacherRole->id,
        ]);

        $groupA = Group::factory()->create(['university_id' => $univA->id, 'created_by_membership_id' => $teacherA->id]);
        $groupB = Group::factory()->create(['university_id' => $univB->id, 'created_by_membership_id' => $teacherB->id]);

        try {
            (new PublishAcademicNoticeAction)->execute(
                author: $teacherA,
                attributes: ['title' => 'Cross Tenant Should Fail', 'body' => 'Must roll back'],
                targetGroupIds: [$groupA->id, $groupB->id],
            );
            $this->fail('Expected QueryException when targeting another university group.');
        } catch (QueryException) {
            // Transaction must roll back completely — zero orphaned notices or targets
            $this->assertDatabaseCount('academic_notices', 0);
            $this->assertDatabaseCount('notice_target_groups', 0);
        }
    }
}
