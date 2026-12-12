<?php

declare(strict_types=1);

namespace App\Modules\Notices\Actions;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeTargetGroup;
use Illuminate\Support\Facades\DB;

final class PublishAcademicNoticeAction
{
    /**
     * Publishes one canonical AcademicNotice targeted to one or more groups atomically inside a transaction.
     *
     * @param  array<string, mixed>  $attributes
     * @param  list<string>  $targetGroupIds
     */
    public function execute(
        UniversityMembership $author,
        array $attributes,
        array $targetGroupIds,
    ): AcademicNotice {
        return DB::transaction(function () use ($author, $attributes, $targetGroupIds): AcademicNotice {
            $notice = AcademicNotice::create([
                'university_id' => $author->university_id,
                'author_membership_id' => $author->id,
                'course_id' => $attributes['course_id'] ?? null,
                'course_offering_id' => $attributes['course_offering_id'] ?? null,
                'title' => $attributes['title'],
                'body' => $attributes['body'],
                'category' => $attributes['category'] ?? 'general',
                'notice_type' => $attributes['notice_type'] ?? 'general_notice',
                'priority' => $attributes['priority'] ?? 'normal',
                'is_pinned' => (bool) ($attributes['is_pinned'] ?? false),
                'requires_acknowledgement' => (bool) ($attributes['requires_acknowledgement'] ?? false),
                'status' => 'published',
                'published_at' => $attributes['published_at'] ?? now()->utc(),
                'deadline_at' => $attributes['deadline_at'] ?? null,
                'expires_at' => $attributes['expires_at'] ?? null,
            ]);

            foreach (array_values(array_unique($targetGroupIds)) as $groupId) {
                NoticeTargetGroup::create([
                    'university_id' => $author->university_id,
                    'notice_id' => $notice->id,
                    'group_id' => $groupId,
                    'added_by_membership_id' => $author->id,
                    'created_at' => now()->utc(),
                ]);
            }

            return $notice->load('targetGroups');
        });
    }
}
