<?php

declare(strict_types=1);

namespace App\Modules\Academic\Services;

use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Models\GroupMembership;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

final class CourseOfferingService
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function createOffering(
        string $universityId,
        ?string $actorUserId,
        ?string $actorMembershipId,
        array $data,
        ?string $ip = null,
        ?string $userAgent = null,
    ): CourseOffering {
        return DB::transaction(function () use ($universityId, $actorUserId, $actorMembershipId, $data, $ip, $userAgent): CourseOffering {
            $offering = CourseOffering::create([
                'university_id' => $universityId,
                'course_id' => (string) $data['course_id'],
                'semester_id' => (string) $data['semester_id'],
                'academic_section_id' => $data['academic_section_id'] ?? null,
                'section_code' => strtoupper(trim((string) $data['section_code'])),
                'batch_code' => isset($data['batch_code']) ? trim((string) $data['batch_code']) : null,
                'lead_teacher_membership_id' => $data['lead_teacher_membership_id'] ?? null,
                'room_code' => isset($data['room_code']) ? trim((string) $data['room_code']) : null,
                'schedule_json' => $data['schedule_json'] ?? null,
                'max_students' => $data['max_students'] ?? null,
                'status' => (string) ($data['status'] ?? 'active'),
            ]);

            $createOfficialGroup = (bool) ($data['create_official_group'] ?? false);
            $creatorMembershipId = $offering->lead_teacher_membership_id ?? $actorMembershipId;

            if ($createOfficialGroup && $creatorMembershipId !== null) {
                $course = Course::query()->where('university_id', $universityId)->findOrFail($offering->course_id);
                $groupName = "{$course->code} — Section {$offering->section_code}";
                $slug = Str::slug("{$course->code}-{$offering->section_code}-".Str::lower(Str::random(5)));

                $group = Group::create([
                    'university_id' => $universityId,
                    'type' => 'course',
                    'name' => $groupName,
                    'slug' => $slug,
                    'description' => "Official course group for {$course->code} ({$course->title}), Section {$offering->section_code}.",
                    'department_id' => $course->department_id,
                    'course_offering_id' => $offering->id,
                    'created_by_membership_id' => $creatorMembershipId,
                    'join_policy' => 'auto_enrollment',
                    'is_read_only' => false,
                    'is_private' => true,
                    'member_count' => 1,
                ]);

                GroupMembership::create([
                    'university_id' => $universityId,
                    'group_id' => $group->id,
                    'membership_id' => $creatorMembershipId,
                    'role' => 'owner',
                    'status' => 'active',
                    'joined_at' => now()->utc(),
                ]);

                $conversation = Conversation::create([
                    'university_id' => $universityId,
                    'type' => 'group',
                    'group_id' => $group->id,
                    'created_by_membership_id' => $creatorMembershipId,
                ]);

                ConversationParticipant::create([
                    'university_id' => $universityId,
                    'conversation_id' => $conversation->id,
                    'membership_id' => $creatorMembershipId,
                    'joined_at' => now()->utc(),
                ]);
            }

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $actorUserId,
                'actor_membership_id' => $actorMembershipId,
                'action' => 'course_offering.created',
                'auditable_type' => CourseOffering::class,
                'auditable_id' => $offering->id,
                'after_json' => $offering->only(['course_id', 'semester_id', 'section_code', 'lead_teacher_membership_id', 'status']),
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $offering->load(['course:id,code,title', 'semester:id,code,name', 'groups:id,name,slug,course_offering_id']);
        });
    }

    /**
     * Enrolls one or more approved university members into a course offering atomically
     * and optionally syncs them into linked official course groups.
     *
     * @param  list<string>  $membershipIds
     * @return list<CourseEnrollment>
     */
    public function enrollMembers(
        CourseOffering $offering,
        array $membershipIds,
        string $enrollmentRole = 'student',
        bool $syncCourseGroups = true,
        ?string $actorUserId = null,
        ?string $actorMembershipId = null,
        ?string $ip = null,
        ?string $userAgent = null,
    ): array {
        return DB::transaction(function () use (
            $offering,
            $membershipIds,
            $enrollmentRole,
            $syncCourseGroups,
            $actorUserId,
            $actorMembershipId,
            $ip,
            $userAgent
        ): array {
            $uniqueIds = array_values(array_unique($membershipIds));

            if ($offering->max_students !== null && $enrollmentRole === 'student') {
                $currentCount = CourseEnrollment::query()
                    ->where('university_id', $offering->university_id)
                    ->where('course_offering_id', $offering->id)
                    ->where('enrollment_role', 'student')
                    ->where('status', 'enrolled')
                    ->whereNotIn('membership_id', $uniqueIds)
                    ->count();

                if (($currentCount + count($uniqueIds)) > $offering->max_students) {
                    throw new RuntimeException('Enrollment exceeds course offering maximum student capacity.');
                }
            }

            $enrolled = [];
            $officialGroups = $syncCourseGroups
                ? Group::query()
                    ->with('conversation')
                    ->where('university_id', $offering->university_id)
                    ->where('course_offering_id', $offering->id)
                    ->get()
                : collect();

            foreach ($uniqueIds as $memberId) {
                $record = CourseEnrollment::query()->updateOrCreate(
                    [
                        'university_id' => $offering->university_id,
                        'course_offering_id' => $offering->id,
                        'membership_id' => $memberId,
                    ],
                    [
                        'enrollment_role' => $enrollmentRole,
                        'status' => 'enrolled',
                        'enrolled_at' => now()->utc(),
                        'dropped_at' => null,
                    ],
                );

                $enrolled[] = $record;

                foreach ($officialGroups as $group) {
                    $gm = GroupMembership::query()->firstOrCreate(
                        [
                            'university_id' => $offering->university_id,
                            'group_id' => $group->id,
                            'membership_id' => $memberId,
                        ],
                        [
                            'role' => $enrollmentRole === 'co_teacher' ? 'admin' : 'member',
                            'status' => 'active',
                            'joined_at' => now()->utc(),
                        ],
                    );

                    if ($gm->wasRecentlyCreated) {
                        $group->increment('member_count');
                    }

                    if ($group->conversation !== null) {
                        ConversationParticipant::query()->firstOrCreate(
                            [
                                'university_id' => $offering->university_id,
                                'conversation_id' => $group->conversation->id,
                                'membership_id' => $memberId,
                            ],
                            ['joined_at' => now()->utc()],
                        );
                    }
                }
            }

            AuditLog::create([
                'university_id' => $offering->university_id,
                'actor_user_id' => $actorUserId,
                'actor_membership_id' => $actorMembershipId,
                'action' => 'course_offering.members.enrolled',
                'auditable_type' => CourseOffering::class,
                'auditable_id' => $offering->id,
                'metadata_json' => [
                    'membership_ids' => $uniqueIds,
                    'enrollment_role' => $enrollmentRole,
                    'synced_groups' => $officialGroups->pluck('id')->all(),
                ],
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $enrolled;
        });
    }
}
