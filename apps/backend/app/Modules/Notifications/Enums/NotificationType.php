<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Enums;

enum NotificationType: string
{
    case NewMessage = 'new_message';
    case NewGroupMessage = 'new_group_message';
    case NewAcademicNotice = 'new_academic_notice';
    case AssignmentPublished = 'assignment_published';
    case QuizAnnounced = 'quiz_announced';
    case DeadlineApproaching = 'deadline_approaching';
    case DeadlineChanged = 'deadline_changed';
    case NewGroupInvitation = 'new_group_invitation';
    case VerificationApproved = 'verification_approved';
    case VerificationRejected = 'verification_rejected';
    case UniversityAnnouncement = 'university_announcement';
    case RoutineUpdated = 'routine_updated';

    public function category(): string
    {
        return match ($this) {
            self::NewMessage, self::NewGroupMessage => 'message',
            self::NewAcademicNotice, self::RoutineUpdated => 'notice',
            self::AssignmentPublished, self::QuizAnnounced => 'assessment',
            self::DeadlineApproaching, self::DeadlineChanged => 'reminder',
            self::NewGroupInvitation => 'group',
            self::VerificationApproved, self::VerificationRejected => 'verification',
            self::UniversityAnnouncement => 'announcement',
        };
    }

    public function containsPrivateContent(): bool
    {
        return match ($this) {
            self::NewMessage, self::NewGroupMessage => true,
            default => false,
        };
    }

    /** @return list<string> */
    public static function categories(): array
    {
        return ['message', 'notice', 'assessment', 'reminder', 'group', 'verification', 'announcement'];
    }
}
