<?php

declare(strict_types=1);

namespace App\Modules\Messaging\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Files\Models\FileObject;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Messaging\Models\Conversation;
use App\Modules\Messaging\Models\ConversationParticipant;
use App\Modules\Messaging\Models\Message;
use App\Modules\Messaging\Models\MessageAttachment;
use App\Modules\Messaging\Models\UserBlock;
use App\Modules\Messaging\Models\UserPresenceRecord;
use App\Modules\Messaging\Services\MessagingService;
use App\Modules\Messaging\Services\PresenceService;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SafeFilename;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ConversationController extends Controller
{
    public function __construct(
        private readonly MessagingService $service,
        private readonly PresenceService $presenceService,
    ) {}

    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::success([], 'No university membership context bound.');
        }

        $viewerMembership = UniversityMembership::query()
            ->with('primaryRole:id,slug')
            ->where('university_id', $universityId)
            ->find($membershipId);
        $viewerRole = $viewerMembership?->primaryRole?->slug ?? 'student';
        $viewerCanSeeStudentId = in_array($viewerRole, ['teacher', 'department_admin', 'university_admin'], true)
            || (bool) $request->user()?->is_super_admin;

        $perPage = min(max(1, (int) $request->integer('per_page', 30)), 100);

        $query = ConversationParticipant::query()
            ->with([
                'conversation.group:id,name,type,slug,avatar_file_id,is_read_only,member_count,course_offering_id',
                'conversation.group.courseOffering.course:id,code,title',
                'conversation.lastMessage.sender.user:id,name',
                'conversation.participants.membership.user:id,name,avatar_file_id',
                'conversation.participants.membership.primaryRole:id,slug',
                'conversation.participants.membership.studentProfile.department:id,code,name,short_name',
                'conversation.participants.membership.studentProfile.program:id,code,name',
                'conversation.participants.membership.teacherProfile.department:id,code,name,short_name',
            ])
            ->where('university_id', $universityId)
            ->where('membership_id', $membershipId)
            ->where('is_archived', $request->boolean('archived', false));

        if ($request->boolean('unread_only', false)) {
            $query->where('unread_count', '>', 0);
        }

        $typeFilter = $request->query('type');
        if (in_array($typeFilter, ['direct', 'group'], true)) {
            $query->whereHas('conversation', static fn ($q) => $q->where('type', $typeFilter));
        }

        $paginator = $query
            ->orderByDesc('is_pinned')
            ->latest('updated_at')
            ->paginate($perPage);

        $allParticipantMemberIds = [];
        foreach ($paginator->items() as $p) {
            foreach ($p->conversation?->participants ?? [] as $cp) {
                $allParticipantMemberIds[] = $cp->membership_id;
            }
        }

        $tz = (string) ($request->user()?->preferred_timezone ?? 'Asia/Dhaka');
        $presenceMap = $this->presenceService->snapshotForMemberships(
            universityId: $universityId,
            viewerMembershipId: $membershipId,
            membershipIds: $allParticipantMemberIds,
            displayTimezone: $tz,
        );

        // Build shared course context map between viewer and direct peers in 2 compact queries
        $sharedCoursesByPeer = $this->resolveSharedCourseContextMap($universityId, $membershipId, $viewerRole, $allParticipantMemberIds);

        $items = collect($paginator->items())->map(static function (ConversationParticipant $p) use (
            $membershipId,
            $viewerCanSeeStudentId,
            $presenceMap,
            $sharedCoursesByPeer
        ): array {
            $participants = $p->conversation?->participants?->map(static function (ConversationParticipant $cp) use (
                $membershipId,
                $viewerCanSeeStudentId,
                $presenceMap,
                $sharedCoursesByPeer
            ): array {
                $m = $cp->membership;
                $role = $m?->primaryRole?->slug ?? 'student';
                $sp = $m?->studentProfile;
                $tp = $m?->teacherProfile;
                $dept = $tp?->department ?? $sp?->department;

                return [
                    'membership_id' => $cp->membership_id,
                    'user_id' => $m?->user_id,
                    'name' => $m?->user?->name,
                    'avatar_file_id' => $m?->user?->avatar_file_id,
                    'role' => $role,
                    'department' => $dept ? [
                        'id' => $dept->id,
                        'code' => $dept->code,
                        'name' => $dept->name,
                        'short_name' => $dept->short_name,
                    ] : null,
                    'designation' => $tp?->designation,
                    'student_id' => ($viewerCanSeeStudentId || $cp->membership_id === $membershipId) ? $sp?->student_id : null,
                    'batch_code' => $sp?->batch_code,
                    'section_code' => $sp?->section_code,
                    'shared_courses' => $sharedCoursesByPeer[$cp->membership_id] ?? [],
                    'presence' => $presenceMap[$cp->membership_id] ?? [
                        'status' => 'offline',
                        'is_online' => false,
                        'last_seen_at' => null,
                        'last_seen_label' => 'Offline',
                        'availability_status' => 'available',
                        'active_connections' => 0,
                        'hidden_by_privacy' => false,
                    ],
                ];
            })->values()->all() ?? [];

            return [
                'conversation_id' => $p->conversation_id,
                'type' => $p->conversation?->type,
                'group' => $p->conversation?->group,
                'participants' => $participants,
                'unread_count' => $p->unread_count,
                'is_muted' => $p->is_muted,
                'is_pinned' => $p->is_pinned,
                'is_archived' => $p->is_archived,
                'last_read_message_id' => $p->last_read_message_id,
                'last_message' => $p->conversation?->lastMessage?->only(['id', 'message_type', 'body', 'sender_membership_id', 'created_at']),
                'last_message_at' => $p->conversation?->last_message_at?->utc()->toIso8601ZuluString(),
            ];
        })->all();

        $search = trim((string) $request->query('q', ''));
        if ($search !== '') {
            $needle = mb_strtolower($search);
            $items = array_values(array_filter($items, static function (array $item) use ($needle, $membershipId): bool {
                if (isset($item['group']['name']) && str_contains(mb_strtolower((string) $item['group']['name']), $needle)) {
                    return true;
                }
                foreach ($item['participants'] as $part) {
                    if ($part['membership_id'] === $membershipId) {
                        continue;
                    }
                    if (str_contains(mb_strtolower((string) ($part['name'] ?? '')), $needle)
                        || str_contains(mb_strtolower((string) ($part['student_id'] ?? '')), $needle)
                        || str_contains(mb_strtolower((string) ($part['department']['code'] ?? '')), $needle)) {
                        return true;
                    }
                }

                return false;
            }));
        }

        return ApiResponse::paginatedOffset($paginator, $items, 'Conversations retrieved successfully.');
    }

    /**
     * Authorized contacts directory:
     * - Students see teachers from their enrolled courses (to start direct chats).
     * - Teachers/Admins see students from their courses (with authorized academic context) and colleagues.
     */
    public function contacts(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'Approved university membership required.', 403);
        }

        $viewer = UniversityMembership::query()
            ->with('primaryRole:id,slug')
            ->where('university_id', $universityId)
            ->find($membershipId);

        if ($viewer === null) {
            return ApiResponse::error('FORBIDDEN', 'Membership not found.', 403);
        }

        $viewerRole = $viewer->primaryRole?->slug ?? 'student';
        $tz = (string) ($request->user()?->preferred_timezone ?? 'Asia/Dhaka');

        // Existing direct conversations map: peer_membership_id => conversation_id
        $existingDirect = [];
        $myDirectConvs = Conversation::query()
            ->with('participants:id,conversation_id,membership_id')
            ->where('university_id', $universityId)
            ->where('type', 'direct')
            ->whereHas('participants', static fn ($q) => $q->where('membership_id', $membershipId))
            ->get();

        foreach ($myDirectConvs as $conv) {
            foreach ($conv->participants as $cp) {
                if ($cp->membership_id !== $membershipId) {
                    $existingDirect[$cp->membership_id] = $conv->id;
                }
            }
        }

        $teachers = [];
        $students = [];

        if (in_array($viewerRole, ['student', 'cr_moderator'], true)) {
            $enrolledOfferings = CourseEnrollment::query()
                ->with([
                    'courseOffering.course:id,code,title',
                    'courseOffering.leadTeacher.user:id,name,avatar_file_id',
                    'courseOffering.leadTeacher.primaryRole:id,slug',
                    'courseOffering.leadTeacher.teacherProfile.department:id,code,name,short_name',
                ])
                ->where('university_id', $universityId)
                ->where('membership_id', $membershipId)
                ->where('status', 'enrolled')
                ->get();

            $byTeacher = [];
            foreach ($enrolledOfferings as $enrollment) {
                $offering = $enrollment->courseOffering;
                $teacher = $offering?->leadTeacher;
                if ($offering === null || $teacher === null || $teacher->id === $membershipId) {
                    continue;
                }
                if (! isset($byTeacher[$teacher->id])) {
                    $tp = $teacher->teacherProfile;
                    $byTeacher[$teacher->id] = [
                        'membership_id' => $teacher->id,
                        'user_id' => $teacher->user_id,
                        'name' => $teacher->user?->name,
                        'avatar_file_id' => $teacher->user?->avatar_file_id,
                        'role' => $teacher->primaryRole?->slug ?? 'teacher',
                        'designation' => $tp?->designation,
                        'office_room' => $tp?->office_room,
                        'office_hours' => $tp?->office_hours_json,
                        'department' => $tp?->department ? [
                            'id' => $tp->department->id,
                            'code' => $tp->department->code,
                            'name' => $tp->department->name,
                            'short_name' => $tp->department->short_name,
                        ] : null,
                        'courses' => [],
                        'conversation_id' => $existingDirect[$teacher->id] ?? null,
                    ];
                }
                if ($offering->course !== null) {
                    $byTeacher[$teacher->id]['courses'][] = [
                        'offering_id' => $offering->id,
                        'code' => $offering->course->code,
                        'title' => $offering->course->title,
                        'section_code' => $offering->section_code,
                    ];
                }
            }

            $presence = $this->presenceService->snapshotForMemberships(
                universityId: $universityId,
                viewerMembershipId: $membershipId,
                membershipIds: array_keys($byTeacher),
                displayTimezone: $tz,
            );
            foreach ($byTeacher as $tid => &$tRow) {
                $tRow['presence'] = $presence[$tid] ?? null;
            }
            unset($tRow);
            $teachers = array_values($byTeacher);
        } else {
            // Teacher / Admin: list students in offerings taught by this teacher (or university-wide for admin)
            $offeringsQuery = CourseOffering::query()
                ->with('course:id,code,title')
                ->where('university_id', $universityId);

            if ($viewerRole === 'teacher') {
                $offeringsQuery->where('lead_teacher_membership_id', $membershipId);
            }

            $offerings = $offeringsQuery->get()->keyBy('id');
            $enrollments = CourseEnrollment::query()
                ->with([
                    'membership.user:id,name,avatar_file_id',
                    'membership.primaryRole:id,slug',
                    'membership.studentProfile.department:id,code,name,short_name',
                    'membership.studentProfile.program:id,code,name',
                ])
                ->where('university_id', $universityId)
                ->whereIn('course_offering_id', $offerings->keys()->all())
                ->where('enrollment_role', 'student')
                ->where('status', 'enrolled')
                ->get();

            $byStudent = [];
            foreach ($enrollments as $enr) {
                $m = $enr->membership;
                $offering = $offerings->get($enr->course_offering_id);
                if ($m === null || $m->id === $membershipId) {
                    continue;
                }
                if (! isset($byStudent[$m->id])) {
                    $sp = $m->studentProfile;
                    $byStudent[$m->id] = [
                        'membership_id' => $m->id,
                        'user_id' => $m->user_id,
                        'name' => $m->user?->name,
                        'avatar_file_id' => $m->user?->avatar_file_id,
                        'role' => $m->primaryRole?->slug ?? 'student',
                        'student_id' => $sp?->student_id,
                        'batch_code' => $sp?->batch_code,
                        'section_code' => $sp?->section_code,
                        'department' => $sp?->department ? [
                            'id' => $sp->department->id,
                            'code' => $sp->department->code,
                            'name' => $sp->department->name,
                        ] : null,
                        'program' => $sp?->program ? [
                            'id' => $sp->program->id,
                            'code' => $sp->program->code,
                            'name' => $sp->program->name,
                        ] : null,
                        'courses' => [],
                        'conversation_id' => $existingDirect[$m->id] ?? null,
                    ];
                }
                if ($offering?->course !== null) {
                    $byStudent[$m->id]['courses'][] = [
                        'offering_id' => $offering->id,
                        'code' => $offering->course->code,
                        'title' => $offering->course->title,
                        'section_code' => $offering->section_code,
                    ];
                }
            }

            $presence = $this->presenceService->snapshotForMemberships(
                universityId: $universityId,
                viewerMembershipId: $membershipId,
                membershipIds: array_keys($byStudent),
                displayTimezone: $tz,
            );
            foreach ($byStudent as $sid => &$sRow) {
                $sRow['presence'] = $presence[$sid] ?? null;
            }
            unset($sRow);
            $students = array_values($byStudent);
        }

        return ApiResponse::success([
            'viewer_role' => $viewerRole,
            'teachers' => $teachers,
            'students' => $students,
        ], 'Authorized messaging contacts retrieved.');
    }

    public function startDirect(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required to start a direct chat.', 403);
        }

        $validated = $request->validate([
            'target_membership_id' => [
                'required',
                'string',
                Rule::exists('university_memberships', 'id')
                    ->where('university_id', $universityId)
                    ->where('status', MembershipStatus::Approved->value),
            ],
        ]);

        $targetId = (string) $validated['target_membership_id'];
        if ($targetId === $membershipId) {
            return ApiResponse::error('VALIDATION_FAILED', 'You cannot create a direct chat with yourself.', 422);
        }

        $initiator = UniversityMembership::query()->with('primaryRole:id,slug')->where('university_id', $universityId)->find($membershipId);
        $target = UniversityMembership::query()->with('primaryRole:id,slug')->where('university_id', $universityId)->find($targetId);

        if ($initiator === null || $target === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Target university member not found.', 404);
        }

        if (! $this->service->canInitiateDirectChat($universityId, $initiator, $target)) {
            return ApiResponse::error(
                'FORBIDDEN',
                'You are not authorized to start a direct conversation with this user.',
                403,
            );
        }

        $conversation = $this->service->findOrCreateDirectConversation($universityId, $membershipId, $targetId);

        return ApiResponse::created($conversation, 'Direct conversation ready.');
    }

    public function show(string $conversationId, UniversityContext $context): JsonResponse
    {
        $conversation = Conversation::query()
            ->with(['group', 'participants.membership.user:id,name,avatar_file_id', 'lastMessage'])
            ->where('university_id', $context->requireUniversityId())
            ->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        return ApiResponse::success($conversation, 'Conversation retrieved successfully.');
    }

    /**
     * Rich privacy-aware profile panel + shared attachments gallery for the active conversation.
     */
    public function profile(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $viewerMembershipId = (string) $context->membershipId();

        $conversation = Conversation::query()
            ->with([
                'group.department:id,code,name',
                'group.courseOffering.course:id,code,title',
                'participants.membership.user:id,name,email,avatar_file_id',
                'participants.membership.university:id,code,name,short_name',
                'participants.membership.primaryRole:id,slug',
                'participants.membership.studentProfile.department:id,code,name,short_name',
                'participants.membership.studentProfile.program:id,code,name',
                'participants.membership.teacherProfile.department:id,code,name,short_name',
            ])
            ->where('university_id', $universityId)
            ->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $viewerMembership = UniversityMembership::query()
            ->with('primaryRole:id,slug')
            ->where('university_id', $universityId)
            ->find($viewerMembershipId);
        $viewerRole = $viewerMembership?->primaryRole?->slug ?? 'student';
        $viewerIsStaff = in_array($viewerRole, ['teacher', 'department_admin', 'university_admin'], true)
            || (bool) $request->user()?->is_super_admin;

        $tz = (string) ($request->user()?->preferred_timezone ?? 'Asia/Dhaka');

        $sharedAttachments = MessageAttachment::query()
            ->with('fileObject:id,original_name,mime_type,size_bytes,created_at')
            ->where('university_id', $universityId)
            ->whereHas('message', static fn ($q) => $q->where('conversation_id', $conversation->id))
            ->orderByDesc('created_at')
            ->limit(30)
            ->get()
            ->map(static fn (MessageAttachment $att): array => [
                'id' => $att->id,
                'message_id' => $att->message_id,
                'file_object_id' => $att->file_object_id,
                'original_name' => $att->fileObject?->original_name,
                'mime_type' => $att->fileObject?->mime_type,
                'size_bytes' => $att->fileObject?->size_bytes,
                'created_at' => $att->created_at?->utc()->toIso8601ZuluString(),
            ])
            ->values()
            ->all();

        $myParticipant = $conversation->participants->firstWhere('membership_id', $viewerMembershipId);

        if ($conversation->type === 'group') {
            $memberIds = $conversation->participants->pluck('membership_id')->all();
            $presenceMap = $this->presenceService->snapshotForMemberships($universityId, $viewerMembershipId, $memberIds, $tz);

            return ApiResponse::success([
                'type' => 'group',
                'conversation_id' => $conversation->id,
                'preferences' => [
                    'is_pinned' => (bool) ($myParticipant?->is_pinned ?? false),
                    'is_muted' => (bool) ($myParticipant?->is_muted ?? false),
                    'is_archived' => (bool) ($myParticipant?->is_archived ?? false),
                ],
                'group' => [
                    'id' => $conversation->group?->id,
                    'name' => $conversation->group?->name,
                    'type' => $conversation->group?->type,
                    'description' => $conversation->group?->description,
                    'is_read_only' => (bool) ($conversation->group?->is_read_only ?? false),
                    'member_count' => $conversation->group?->member_count ?? $conversation->participants->count(),
                    'department' => $conversation->group?->department?->only(['id', 'code', 'name']),
                    'course' => $conversation->group?->courseOffering?->course?->only(['id', 'code', 'title']),
                ],
                'members' => $conversation->participants->map(static fn (ConversationParticipant $cp): array => [
                    'membership_id' => $cp->membership_id,
                    'name' => $cp->membership?->user?->name,
                    'role' => $cp->membership?->primaryRole?->slug ?? 'student',
                    'presence' => $presenceMap[$cp->membership_id] ?? null,
                ])->values()->all(),
                'shared_attachments' => $sharedAttachments,
            ], 'Group conversation profile retrieved.');
        }

        // Direct conversation: build peer Teacher or Student profile
        $peerParticipant = $conversation->participants->firstWhere('membership_id', '!=', $viewerMembershipId);
        $peer = $peerParticipant?->membership;

        if ($peer === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation peer not found.', 404);
        }

        $peerRole = $peer->primaryRole?->slug ?? 'student';
        $presenceMap = $this->presenceService->snapshotForMemberships($universityId, $viewerMembershipId, [$peer->id], $tz);
        $presenceRecord = UserPresenceRecord::query()->find($peer->user_id);

        $isBlockedByMe = UserBlock::query()
            ->where('university_id', $universityId)
            ->where('blocker_membership_id', $viewerMembershipId)
            ->where('blocked_membership_id', $peer->id)
            ->exists();
        $hasBlockedMe = UserBlock::query()
            ->where('university_id', $universityId)
            ->where('blocker_membership_id', $peer->id)
            ->where('blocked_membership_id', $viewerMembershipId)
            ->exists();

        $sharedCourses = $this->resolveSharedCourseContextMap($universityId, $viewerMembershipId, $viewerRole, [$peer->id])[$peer->id] ?? [];

        $emailVisibility = $presenceRecord?->email_visibility ?? 'university';
        $showOfficialEmail = $emailVisibility === 'university'
            || ($emailVisibility === 'enrolled_students' && ($sharedCourses !== [] || $viewerIsStaff))
            || $viewerIsStaff;

        $profileData = [
            'membership_id' => $peer->id,
            'user_id' => $peer->user_id,
            'name' => $peer->user?->name,
            'avatar_file_id' => $peer->user?->avatar_file_id,
            'role' => $peerRole,
            'university' => $peer->university?->only(['id', 'code', 'name', 'short_name']),
            'presence' => $presenceMap[$peer->id] ?? null,
            'availability_status' => $presenceRecord?->availability_status ?? 'available',
            'shared_courses' => $sharedCourses,
            'is_blocked_by_me' => $isBlockedByMe,
            'has_blocked_me' => $hasBlockedMe,
        ];

        if ($peerRole === 'teacher' && $peer->teacherProfile !== null) {
            $tp = $peer->teacherProfile;
            $coursesTaught = CourseOffering::query()
                ->with('course:id,code,title')
                ->where('university_id', $universityId)
                ->where('lead_teacher_membership_id', $peer->id)
                ->get()
                ->map(static fn (CourseOffering $o): array => [
                    'offering_id' => $o->id,
                    'code' => $o->course?->code,
                    'title' => $o->course?->title,
                    'section_code' => $o->section_code,
                    'room_code' => $o->room_code,
                ])
                ->values()
                ->all();

            $profileData['teacher'] = [
                'designation' => $tp->designation,
                'department' => $tp->department?->only(['id', 'code', 'name', 'short_name']),
                'office_room' => $tp->office_room,
                'office_hours' => $tp->office_hours_json,
                'specialization' => $tp->specialization,
                'official_email' => $showOfficialEmail ? ($peer->institutional_email ?? $peer->user?->email) : null,
                'courses_taught' => $coursesTaught,
            ];
        } elseif ($peer->studentProfile !== null) {
            $sp = $peer->studentProfile;
            $profileData['student'] = [
                'department' => $sp->department?->only(['id', 'code', 'name', 'short_name']),
                'program' => $sp->program?->only(['id', 'code', 'name']),
                'batch_code' => $sp->batch_code,
                'section_code' => $sp->section_code,
                // Protect student ID: visible only to authorized teachers/admins (or self)
                'student_id' => $viewerIsStaff ? $sp->student_id : null,
                'academic_status' => $sp->academic_status,
            ];
        }

        return ApiResponse::success([
            'type' => 'direct',
            'conversation_id' => $conversation->id,
            'preferences' => [
                'is_pinned' => (bool) ($myParticipant?->is_pinned ?? false),
                'is_muted' => (bool) ($myParticipant?->is_muted ?? false),
                'is_archived' => (bool) ($myParticipant?->is_archived ?? false),
            ],
            'peer' => $profileData,
            'shared_attachments' => $sharedAttachments,
        ], 'Conversation profile retrieved.');
    }

    public function updatePreferences(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = (string) $context->membershipId();

        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);
        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $validated = $request->validate([
            'is_pinned' => ['sometimes', 'boolean'],
            'is_muted' => ['sometimes', 'boolean'],
            'is_archived' => ['sometimes', 'boolean'],
        ]);

        $participant = ConversationParticipant::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->where('membership_id', $membershipId)
            ->firstOrFail();

        $participant->fill($validated);
        $participant->save();

        return ApiResponse::success([
            'conversation_id' => $conversation->id,
            'is_pinned' => $participant->is_pinned,
            'is_muted' => $participant->is_muted,
            'is_archived' => $participant->is_archived,
        ], 'Conversation preferences updated.');
    }

    public function listBlocks(UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = (string) $context->membershipId();

        $blocks = UserBlock::query()
            ->with('blocked.user:id,name')
            ->where('university_id', $universityId)
            ->where('blocker_membership_id', $membershipId)
            ->orderByDesc('created_at')
            ->get();

        return ApiResponse::success($blocks, 'Blocked users retrieved.');
    }

    public function blockMember(Request $request, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = (string) $context->membershipId();

        $validated = $request->validate([
            'blocked_membership_id' => [
                'required',
                'string',
                Rule::exists('university_memberships', 'id')->where('university_id', $universityId),
            ],
            'reason' => ['nullable', 'string', 'max:300'],
        ]);

        $blockedId = (string) $validated['blocked_membership_id'];
        if ($blockedId === $membershipId) {
            return ApiResponse::error('VALIDATION_FAILED', 'You cannot block yourself.', 422);
        }

        $block = UserBlock::query()->firstOrCreate(
            [
                'university_id' => $universityId,
                'blocker_membership_id' => $membershipId,
                'blocked_membership_id' => $blockedId,
            ],
            [
                'reason' => $validated['reason'] ?? null,
                'created_at' => now()->utc(),
            ],
        );

        return ApiResponse::created($block, 'User blocked.');
    }

    public function unblockMember(string $blockedMembershipId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $membershipId = (string) $context->membershipId();

        UserBlock::query()
            ->where('university_id', $universityId)
            ->where('blocker_membership_id', $membershipId)
            ->where('blocked_membership_id', $blockedMembershipId)
            ->delete();

        return ApiResponse::success(['unblocked_membership_id' => $blockedMembershipId], 'User unblocked.');
    }

    public function markRead(Request $request, string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $validated = $request->validate([
            'message_id' => ['nullable', 'string'],
        ]);

        $messageId = isset($validated['message_id']) && is_string($validated['message_id']) && $validated['message_id'] !== ''
            ? $validated['message_id']
            : $conversation->last_message_id;

        if ($messageId === null) {
            ConversationParticipant::query()
                ->where('university_id', $universityId)
                ->where('conversation_id', $conversation->id)
                ->where('membership_id', (string) $context->membershipId())
                ->update(['unread_count' => 0, 'last_read_at' => now()->utc()]);

            return ApiResponse::success([
                'conversation_id' => $conversation->id,
                'last_read_message_id' => null,
                'unread_count' => 0,
            ], 'Conversation marked as read.');
        }

        $message = Message::query()
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->find($messageId);

        if ($message === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Message not found in this conversation.', 404);
        }

        $this->service->markAsRead($conversation, $message, (string) $context->membershipId());

        return ApiResponse::success([
            'conversation_id' => $conversation->id,
            'last_read_message_id' => $message->id,
            'unread_count' => 0,
        ], 'Conversation marked as read.');
    }

    public function pinnedMessages(string $conversationId, UniversityContext $context): JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $pinned = Message::query()
            ->with(['sender.user:id,name', 'attachments.fileObject:id,original_name,mime_type,size_bytes'])
            ->where('university_id', $universityId)
            ->where('conversation_id', $conversation->id)
            ->where('is_pinned', true)
            ->orderByDesc('id')
            ->get();

        return ApiResponse::success($pinned, 'Pinned messages retrieved successfully.');
    }

    public function downloadAttachment(string $conversationId, string $fileObjectId, UniversityContext $context): StreamedResponse|JsonResponse
    {
        $universityId = $context->requireUniversityId();
        $conversation = Conversation::query()->where('university_id', $universityId)->find($conversationId);

        if ($conversation === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Conversation not found.', 404);
        }

        Gate::authorize('participate', $conversation);

        $attachmentExists = MessageAttachment::query()
            ->where('university_id', $universityId)
            ->where('file_object_id', $fileObjectId)
            ->whereHas('message', fn ($q) => $q->where('conversation_id', $conversation->id))
            ->exists();

        if (! $attachmentExists) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Attachment not found in this conversation.', 404);
        }

        $file = FileObject::query()->where('university_id', $universityId)->find($fileObjectId);
        if ($file === null || ! Storage::disk($file->disk)->exists($file->storage_key)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Attachment file not found.', 404);
        }

        return Storage::disk($file->disk)->download($file->storage_key, SafeFilename::sanitize($file->original_name, 'chat-attachment'), [
            'Content-Type' => $file->mime_type,
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Resolve shared course codes & sections between the viewer and peer memberships.
     *
     * @param  list<string>  $peerMembershipIds
     * @return array<string, list<array{code: string|null, title: string|null, section_code: string}>>
     */
    private function resolveSharedCourseContextMap(
        string $universityId,
        string $viewerMembershipId,
        string $viewerRole,
        array $peerMembershipIds,
    ): array {
        $peerIds = array_values(array_unique(array_filter(
            $peerMembershipIds,
            static fn (string $id): bool => $id !== $viewerMembershipId,
        )));

        if ($peerIds === []) {
            return [];
        }

        $map = [];

        if (in_array($viewerRole, ['teacher', 'department_admin', 'university_admin'], true)) {
            $myOfferings = CourseOffering::query()
                ->with('course:id,code,title')
                ->where('university_id', $universityId)
                ->when($viewerRole === 'teacher', static fn ($q) => $q->where('lead_teacher_membership_id', $viewerMembershipId))
                ->get()
                ->keyBy('id');

            if ($myOfferings->isNotEmpty()) {
                $enrollments = CourseEnrollment::query()
                    ->where('university_id', $universityId)
                    ->whereIn('course_offering_id', $myOfferings->keys()->all())
                    ->whereIn('membership_id', $peerIds)
                    ->where('status', 'enrolled')
                    ->get();

                foreach ($enrollments as $enr) {
                    $off = $myOfferings->get($enr->course_offering_id);
                    if ($off === null) {
                        continue;
                    }
                    $map[$enr->membership_id][] = [
                        'code' => $off->course?->code,
                        'title' => $off->course?->title,
                        'section_code' => $off->section_code,
                    ];
                }
            }
        } else {
            $myEnrollments = CourseEnrollment::query()
                ->with('courseOffering.course:id,code,title')
                ->where('university_id', $universityId)
                ->where('membership_id', $viewerMembershipId)
                ->where('status', 'enrolled')
                ->get();

            foreach ($myEnrollments as $enr) {
                $off = $enr->courseOffering;
                if ($off !== null && $off->lead_teacher_membership_id !== null && in_array($off->lead_teacher_membership_id, $peerIds, true)) {
                    $map[$off->lead_teacher_membership_id][] = [
                        'code' => $off->course?->code,
                        'title' => $off->course?->title,
                        'section_code' => $off->section_code,
                    ];
                }
            }
        }

        return $map;
    }
}
