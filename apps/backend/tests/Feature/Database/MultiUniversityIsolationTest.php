<?php

declare(strict_types=1);

namespace Tests\Feature\Database;

use App\Models\User;
use App\Modules\Departments\Models\Department;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\MembershipStatus;
use Database\Seeders\CoreRbacSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class MultiUniversityIsolationTest extends TestCase
{
    use RefreshDatabase;

    private Role $studentRole;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreRbacSeeder::class);
        $this->studentRole = Role::query()->where('scope_key', 'global')->where('slug', 'student')->firstOrFail();
    }

    public function test_one_user_can_belong_to_multiple_universities_with_identical_student_id_across_tenants(): void
    {
        $user = User::factory()->create();
        $univA = University::factory()->create(['code' => 'UNIVA']);
        $univB = University::factory()->create(['code' => 'UNIVB']);

        $deptA = Department::factory()->create(['university_id' => $univA->id, 'code' => 'CSE']);
        $deptB = Department::factory()->create(['university_id' => $univB->id, 'code' => 'CSE']);

        $memberA = UniversityMembership::create([
            'university_id' => $univA->id,
            'user_id' => $user->id,
            'primary_role_id' => $this->studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        $memberB = UniversityMembership::create([
            'university_id' => $univB->id,
            'user_id' => $user->id,
            'primary_role_id' => $this->studentRole->id,
            'status' => MembershipStatus::Approved,
        ]);

        StudentProfile::create([
            'university_id' => $univA->id,
            'membership_id' => $memberA->id,
            'student_id' => '221-15-9999',
            'department_id' => $deptA->id,
        ]);

        StudentProfile::create([
            'university_id' => $univB->id,
            'membership_id' => $memberB->id,
            'student_id' => '221-15-9999',
            'department_id' => $deptB->id,
        ]);

        $this->assertSame(2, $user->universities()->count());
        $this->assertSame(2, StudentProfile::query()->where('student_id', '221-15-9999')->count());
    }

    public function test_duplicate_student_id_within_same_university_is_rejected(): void
    {
        $univ = University::factory()->create();
        $dept = Department::factory()->create(['university_id' => $univ->id]);

        $member1 = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);
        $member2 = UniversityMembership::factory()->create([
            'university_id' => $univ->id,
            'primary_role_id' => $this->studentRole->id,
        ]);

        StudentProfile::create([
            'university_id' => $univ->id,
            'membership_id' => $member1->id,
            'student_id' => '221-15-1001',
            'department_id' => $dept->id,
        ]);

        $this->expectException(QueryException::class);

        StudentProfile::create([
            'university_id' => $univ->id,
            'membership_id' => $member2->id,
            'student_id' => '221-15-1001',
            'department_id' => $dept->id,
        ]);
    }

    public function test_composite_foreign_key_blocks_cross_university_department_linking(): void
    {
        $univA = University::factory()->create();
        $univB = University::factory()->create();

        $deptB = Department::factory()->create(['university_id' => $univB->id]);
        $memberA = UniversityMembership::factory()->create([
            'university_id' => $univA->id,
            'primary_role_id' => $this->studentRole->id,
        ]);

        $this->expectException(QueryException::class);

        StudentProfile::create([
            'university_id' => $univA->id,
            'membership_id' => $memberA->id,
            'student_id' => '221-15-2002',
            'department_id' => $deptB->id, // Department from University B must be rejected
        ]);
    }

    public function test_belongs_to_university_global_scope_isolates_tenant_queries(): void
    {
        $univA = University::factory()->create();
        $univB = University::factory()->create();

        Department::factory()->create(['university_id' => $univA->id, 'code' => 'CSE']);
        Department::factory()->create(['university_id' => $univB->id, 'code' => 'EEE']);

        /** @var UniversityContext $context */
        $context = app(UniversityContext::class);
        $context->set($univA->id);

        try {
            $visibleCodes = Department::query()->pluck('code')->all();
            $this->assertSame(['CSE'], $visibleCodes);
        } finally {
            $context->reset();
        }
    }
}
