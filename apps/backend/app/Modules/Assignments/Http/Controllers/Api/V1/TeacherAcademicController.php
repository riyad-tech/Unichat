<?php

declare(strict_types=1);

namespace App\Modules\Assignments\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Assignments\Models\AcademicTask;
use App\Modules\Assignments\Models\TaskSubmission;
use App\Modules\Assignments\Models\TaskSubmissionFile;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Files\Models\FileObject;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SafeFilename;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class TeacherAcademicController extends Controller
{
    public const TASK_TYPES = ['assignment', 'quiz', 'presentation', 'lab_report', 'project'];

    public function myCourses(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher or academic administrator privileges are required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();
        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');

        $query = CourseOffering::query()
            ->with([
                'course:id,code,title,credit_hours,department_id',
                'semester:id,name,code,is_current',
                'academicSection:id,code,batch_code',
                'leadTeacher.user:id,name,email',
                'groups:id,course_offering_id,name,type,member_count',
            ])
            ->withCount([
                'enrollments' => static fn ($q) => $q->where('status', 'enrolled'),
                'tasks',
            ])
            ->where('university_id', $universityId)
            ->orderByDesc('created_at');

        if (! $isAdmin && $membershipId !== null) {
            $query->where('lead_teacher_membership_id', $membershipId);
        }

        $offerings = $query->get();

        return ApiResponse::success($offerings, 'Teacher course offerings retrieved successfully.');
    }

    public function courseStudents(Request $request, string $offeringId, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher or academic administrator privileges are required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $offering = CourseOffering::query()
            ->with(['course:id,code,title', 'semester:id,name,code'])
            ->where('university_id', $universityId)
            ->find($offeringId);

        if ($offering === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Course offering not found in this university.', 404);
        }

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('enrollments.manage');
        if (! $isAdmin && $offering->lead_teacher_membership_id !== $context->membershipId()) {
            return ApiResponse::error('FORBIDDEN', 'You are not assigned to this course offering.', 403);
        }

        $enrollments = CourseEnrollment::query()
            ->with(['membership.user:id,name,email,phone', 'membership.studentProfile'])
            ->where('university_id', $universityId)
            ->where('course_offering_id', $offering->id)
            ->orderBy('enrolled_at')
            ->get()
            ->map(static fn (CourseEnrollment $e): array => [
                'enrollment_id' => $e->id,
                'membership_id' => $e->membership_id,
                'status' => $e->status,
                'enrolled_at' => $e->enrolled_at?->utc()->toIso8601ZuluString(),
                'name' => $e->membership?->user?->name,
                'email' => $e->membership?->user?->email,
                'phone' => $e->membership?->user?->phone,
                'student_id' => $e->membership?->studentProfile?->student_id,
                'batch_code' => $e->membership?->studentProfile?->batch_code,
                'section_code' => $e->membership?->studentProfile?->section_code,
            ])
            ->values();

        return ApiResponse::success([
            'course_offering' => $offering->only(['id', 'section_code', 'batch_code', 'room_code', 'course', 'semester']),
            'student_count' => $enrollments->count(),
            'students' => $enrollments,
        ], 'Enrolled student roster retrieved successfully.');
    }

    public function indexTasks(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher privileges are required to manage academic tasks.', 403);
        }

        $universityId = $context->requireUniversityId();
        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');

        $query = AcademicTask::query()
            ->with([
                'courseOffering.course:id,code,title',
                'group:id,name,type',
                'creator.user:id,name',
            ])
            ->withCount([
                'submissions',
                'submissions as graded_submissions_count' => static fn ($q) => $q->whereIn('status', ['graded', 'returned']),
            ])
            ->where('university_id', $universityId)
            ->orderBy('due_at');

        if (! $isAdmin && $context->membershipId() !== null) {
            $memberId = $context->membershipId();
            $query->where(static function ($q) use ($memberId): void {
                $q->where('created_by_membership_id', $memberId)
                    ->orWhereHas('courseOffering', static fn ($oq) => $oq->where('lead_teacher_membership_id', $memberId));
            });
        }

        if ($request->filled('task_type')) {
            $query->where('task_type', (string) $request->input('task_type'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('course_offering_id')) {
            $query->where('course_offering_id', (string) $request->input('course_offering_id'));
        }

        return ApiResponse::success($query->get(), 'Academic tasks retrieved successfully.');
    }

    public function storeTask(Request $request, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'You do not have permission to create academic tasks.', 403);
        }

        $universityId = $context->requireUniversityId();
        $membershipId = $context->membershipId();

        if ($membershipId === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $validated = $request->validate([
            'course_offering_id' => [
                'required',
                'string',
                Rule::exists('course_offerings', 'id')->where('university_id', $universityId),
            ],
            'group_id' => [
                'nullable',
                'string',
                Rule::exists('groups', 'id')->where('university_id', $universityId),
            ],
            'task_type' => ['required', 'string', Rule::in(self::TASK_TYPES)],
            'title' => ['required', 'string', 'min:3', 'max:240'],
            'instructions' => ['nullable', 'string', 'max:10000'],
            'max_score' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'weight_percentage' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'due_at' => ['required', 'date'],
            'late_submission_allowed' => ['nullable', 'boolean'],
            'late_cutoff_at' => ['nullable', 'date', 'after_or_equal:due_at'],
            'status' => ['nullable', 'string', 'in:draft,published,closed'],
        ]);

        $offering = CourseOffering::query()
            ->where('university_id', $universityId)
            ->findOrFail((string) $validated['course_offering_id']);

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');
        if (! $isAdmin && $offering->lead_teacher_membership_id !== $membershipId) {
            return ApiResponse::error('FORBIDDEN', 'You can only create tasks for your assigned course offerings.', 403);
        }

        $task = DB::transaction(function () use ($validated, $universityId, $membershipId, $request): AcademicTask {
            $dueUtc = Carbon::parse((string) $validated['due_at'])->utc();
            $status = (string) ($validated['status'] ?? 'published');

            $task = AcademicTask::create([
                'university_id' => $universityId,
                'course_offering_id' => (string) $validated['course_offering_id'],
                'group_id' => $validated['group_id'] ?? null,
                'created_by_membership_id' => $membershipId,
                'task_type' => (string) $validated['task_type'],
                'title' => trim((string) $validated['title']),
                'instructions' => $validated['instructions'] ?? null,
                'max_score' => $validated['max_score'] ?? null,
                'weight_percentage' => $validated['weight_percentage'] ?? null,
                'published_at' => $status === 'published' ? now()->utc() : null,
                'due_at' => $dueUtc,
                'late_submission_allowed' => (bool) ($validated['late_submission_allowed'] ?? false),
                'late_cutoff_at' => isset($validated['late_cutoff_at'])
                    ? Carbon::parse((string) $validated['late_cutoff_at'])->utc()
                    : null,
                'status' => $status,
            ]);

            if ($status === 'published') {
                $this->syncTaskToCalendar($task);
            }

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $membershipId,
                'action' => 'academic_task.created',
                'auditable_type' => AcademicTask::class,
                'auditable_id' => $task->id,
                'after_json' => [
                    'task_type' => $task->task_type,
                    'title' => $task->title,
                    'due_at' => $task->due_at?->utc()->toIso8601ZuluString(),
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $task->fresh(['courseOffering.course:id,code,title', 'group:id,name,type']);
        });

        return ApiResponse::created($task, 'Academic task created successfully.');
    }

    public function updateTask(Request $request, string $taskId, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher privileges are required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $task = AcademicTask::query()
            ->with('courseOffering')
            ->where('university_id', $universityId)
            ->find($taskId);

        if ($task === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic task not found.', 404);
        }

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');
        if (
            ! $isAdmin
            && $task->created_by_membership_id !== $context->membershipId()
            && $task->courseOffering?->lead_teacher_membership_id !== $context->membershipId()
        ) {
            return ApiResponse::error('FORBIDDEN', 'You cannot modify this academic task.', 403);
        }

        $validated = $request->validate([
            'task_type' => ['sometimes', 'string', Rule::in(self::TASK_TYPES)],
            'title' => ['sometimes', 'string', 'min:3', 'max:240'],
            'instructions' => ['nullable', 'string', 'max:10000'],
            'max_score' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'weight_percentage' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'due_at' => ['sometimes', 'date'],
            'late_submission_allowed' => ['sometimes', 'boolean'],
            'late_cutoff_at' => ['nullable', 'date'],
            'status' => ['sometimes', 'string', 'in:draft,published,closed'],
        ]);

        $updated = DB::transaction(function () use ($task, $validated, $context, $request): AcademicTask {
            $before = ['title' => $task->title, 'due_at' => $task->due_at?->utc()->toIso8601ZuluString(), 'status' => $task->status];

            if (isset($validated['due_at'])) {
                $validated['due_at'] = Carbon::parse((string) $validated['due_at'])->utc();
            }

            if (array_key_exists('late_cutoff_at', $validated)) {
                $validated['late_cutoff_at'] = $validated['late_cutoff_at'] !== null
                    ? Carbon::parse((string) $validated['late_cutoff_at'])->utc()
                    : null;
            }

            if (($validated['status'] ?? null) === 'published' && $task->published_at === null) {
                $validated['published_at'] = now()->utc();
            }

            $task->update($validated);
            $fresh = $task->fresh(['courseOffering.course:id,code,title', 'group:id,name,type']);

            if ($fresh !== null && $fresh->status === 'published') {
                $this->syncTaskToCalendar($fresh);
            } elseif ($fresh !== null && $fresh->status === 'draft') {
                AcademicCalendarEvent::query()
                    ->where('university_id', $fresh->university_id)
                    ->where('source_type', 'academic_task')
                    ->where('source_id', $fresh->id)
                    ->delete();
            }

            AuditLog::create([
                'university_id' => $task->university_id,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'academic_task.updated',
                'auditable_type' => AcademicTask::class,
                'auditable_id' => $task->id,
                'before_json' => $before,
                'after_json' => ['title' => $fresh?->title, 'due_at' => $fresh?->due_at?->utc()->toIso8601ZuluString(), 'status' => $fresh?->status],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $fresh ?? $task;
        });

        return ApiResponse::success($updated, 'Academic task updated successfully.');
    }

    public function destroyTask(Request $request, string $taskId, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher privileges are required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $task = AcademicTask::query()
            ->with('courseOffering')
            ->where('university_id', $universityId)
            ->find($taskId);

        if ($task === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic task not found.', 404);
        }

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');
        if (
            ! $isAdmin
            && $task->created_by_membership_id !== $context->membershipId()
            && $task->courseOffering?->lead_teacher_membership_id !== $context->membershipId()
        ) {
            return ApiResponse::error('FORBIDDEN', 'You cannot delete this academic task.', 403);
        }

        DB::transaction(function () use ($task, $context, $request): void {
            AcademicCalendarEvent::query()
                ->where('university_id', $task->university_id)
                ->where('source_type', 'academic_task')
                ->where('source_id', $task->id)
                ->delete();

            $task->delete();

            AuditLog::create([
                'university_id' => $task->university_id,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'academic_task.deleted',
                'auditable_type' => AcademicTask::class,
                'auditable_id' => $task->id,
                'before_json' => ['title' => $task->title, 'task_type' => $task->task_type],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success(null, 'Academic task deleted successfully.');
    }

    public function listSubmissions(Request $request, string $taskId, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher privileges are required to view submissions.', 403);
        }

        $universityId = $context->requireUniversityId();
        $task = AcademicTask::query()
            ->with('courseOffering.course:id,code,title')
            ->where('university_id', $universityId)
            ->find($taskId);

        if ($task === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Academic task not found.', 404);
        }

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');
        if (
            ! $isAdmin
            && $task->created_by_membership_id !== $context->membershipId()
            && $task->courseOffering?->lead_teacher_membership_id !== $context->membershipId()
        ) {
            return ApiResponse::error('FORBIDDEN', 'You cannot access submissions for this task.', 403);
        }

        $submissions = TaskSubmission::query()
            ->with([
                'student.user:id,name,email',
                'student.studentProfile:id,membership_id,student_id,batch_code,section_code',
                'grader.user:id,name',
                'files.fileObject:id,original_name,mime_type,size_bytes',
            ])
            ->where('university_id', $universityId)
            ->where('academic_task_id', $task->id)
            ->latest('submitted_at')
            ->get()
            ->map(static fn (TaskSubmission $sub): array => [
                'id' => $sub->id,
                'academic_task_id' => $sub->academic_task_id,
                'student_membership_id' => $sub->student_membership_id,
                'attempt_number' => $sub->attempt_number,
                'submission_text' => $sub->submission_text,
                'status' => $sub->status,
                'is_late' => $sub->is_late,
                'submitted_at' => $sub->submitted_at?->utc()->toIso8601ZuluString(),
                'score' => $sub->score,
                'feedback' => $sub->feedback,
                'graded_at' => $sub->graded_at?->utc()->toIso8601ZuluString(),
                'graded_by' => $sub->grader?->user?->name,
                'student' => [
                    'name' => $sub->student?->user?->name,
                    'email' => $sub->student?->user?->email,
                    'student_id' => $sub->student?->studentProfile?->student_id,
                    'batch_code' => $sub->student?->studentProfile?->batch_code,
                ],
                'files' => $sub->files->map(static fn ($f): array => [
                    'id' => $f->id,
                    'file_object_id' => $f->file_object_id,
                    'original_name' => $f->fileObject?->original_name,
                    'mime_type' => $f->fileObject?->mime_type,
                    'size_bytes' => $f->fileObject?->size_bytes,
                ])->values()->all(),
            ])
            ->values();

        return ApiResponse::success([
            'task' => $task->only(['id', 'title', 'task_type', 'max_score', 'due_at', 'status', 'courseOffering']),
            'submission_count' => $submissions->count(),
            'submissions' => $submissions,
        ], 'Task submissions retrieved successfully.');
    }

    public function gradeSubmission(Request $request, string $submissionId, UniversityContext $context): JsonResponse
    {
        if (! $this->canActAsTeacher($request, $context)) {
            return ApiResponse::error('FORBIDDEN', 'Teacher privileges are required to grade submissions.', 403);
        }

        $universityId = $context->requireUniversityId();
        $submission = TaskSubmission::query()
            ->with('task.courseOffering')
            ->where('university_id', $universityId)
            ->find($submissionId);

        if ($submission === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Submission not found.', 404);
        }

        $isAdmin = (bool) $request->user()?->is_super_admin || $context->hasPermission('academic.manage');
        if (
            ! $isAdmin
            && $submission->task?->created_by_membership_id !== $context->membershipId()
            && $submission->task?->courseOffering?->lead_teacher_membership_id !== $context->membershipId()
        ) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to grade this submission.', 403);
        }

        $maxScore = $submission->task?->max_score !== null ? (float) $submission->task->max_score : 1000.0;

        $validated = $request->validate([
            'score' => ['required', 'numeric', 'min:0', "max:{$maxScore}"],
            'feedback' => ['nullable', 'string', 'max:4000'],
            'status' => ['nullable', 'string', 'in:graded,returned'],
        ]);

        $updated = DB::transaction(function () use ($submission, $validated, $context, $request): TaskSubmission {
            $before = ['score' => $submission->score, 'status' => $submission->status];

            $submission->update([
                'score' => $validated['score'],
                'feedback' => $validated['feedback'] ?? $submission->feedback,
                'status' => (string) ($validated['status'] ?? 'graded'),
                'graded_by_membership_id' => $context->membershipId(),
                'graded_at' => now()->utc(),
            ]);

            AuditLog::create([
                'university_id' => $submission->university_id,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'task_submission.graded',
                'auditable_type' => TaskSubmission::class,
                'auditable_id' => $submission->id,
                'before_json' => $before,
                'after_json' => ['score' => $submission->score, 'status' => $submission->status],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $submission->fresh(['student.user:id,name,email', 'grader.user:id,name']);
        });

        return ApiResponse::success($updated, 'Submission graded successfully.');
    }

    public function studentTasks(Request $request, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $universityId = $context->requireUniversityId();

        $enrolledOfferingIds = CourseEnrollment::query()
            ->where('university_id', $universityId)
            ->where('membership_id', $membership->id)
            ->where('status', 'enrolled')
            ->pluck('course_offering_id')
            ->unique()
            ->values()
            ->all();

        if ($enrolledOfferingIds === []) {
            return ApiResponse::success([
                'summary' => [
                    'total' => 0,
                    'pending' => 0,
                    'submitted' => 0,
                    'graded' => 0,
                    'overdue' => 0,
                ],
                'tasks' => [],
            ], 'Student academic tasks retrieved successfully.');
        }

        $query = AcademicTask::query()
            ->with([
                'courseOffering.course:id,code,title',
                'courseOffering.leadTeacher.user:id,name',
                'submissions' => static function ($q) use ($universityId, $membership): void {
                    $q->where('university_id', $universityId)
                        ->where('student_membership_id', $membership->id)
                        ->with([
                            'grader.user:id,name',
                            'files.fileObject:id,original_name,mime_type,size_bytes',
                        ])
                        ->orderByDesc('attempt_number');
                },
            ])
            ->where('university_id', $universityId)
            ->whereIn('course_offering_id', $enrolledOfferingIds)
            ->whereIn('status', ['published', 'closed'])
            ->orderBy('due_at');

        if ($request->filled('task_type')) {
            $query->where('task_type', (string) $request->input('task_type'));
        }

        if ($request->filled('course_offering_id')) {
            $query->where('course_offering_id', (string) $request->input('course_offering_id'));
        }

        $nowUtc = now()->utc();
        $tasks = $query->get();

        $pending = 0;
        $submitted = 0;
        $graded = 0;
        $overdue = 0;

        $mapped = $tasks->map(static function (AcademicTask $task) use ($nowUtc, &$pending, &$submitted, &$graded, &$overdue): array {
            $studentSubs = $task->submissions->map(static fn (TaskSubmission $sub): array => [
                'id' => $sub->id,
                'attempt_number' => $sub->attempt_number,
                'submission_text' => $sub->submission_text,
                'status' => $sub->status,
                'is_late' => (bool) $sub->is_late,
                'submitted_at' => $sub->submitted_at?->utc()->toIso8601ZuluString(),
                'score' => $sub->score !== null ? (string) $sub->score : null,
                'feedback' => $sub->feedback,
                'graded_at' => $sub->graded_at?->utc()->toIso8601ZuluString(),
                'graded_by' => $sub->grader?->user?->name,
                'files' => $sub->files->map(static fn ($f): array => [
                    'id' => $f->id,
                    'file_object_id' => $f->file_object_id,
                    'original_name' => $f->fileObject?->original_name,
                    'mime_type' => $f->fileObject?->mime_type,
                    'size_bytes' => $f->fileObject?->size_bytes,
                ])->values()->all(),
            ])->values()->all();

            $latest = $studentSubs[0] ?? null;
            $isPastDue = $task->due_at !== null && $nowUtc->greaterThan($task->due_at);
            $isPastCutoff = $task->late_cutoff_at !== null && $nowUtc->greaterThan($task->late_cutoff_at);
            $canSubmit = $task->status === 'published'
                && (! $isPastDue || ($task->late_submission_allowed && ! $isPastCutoff));

            $studentStatus = 'pending';
            if ($latest !== null) {
                if (in_array($latest['status'], ['graded', 'returned'], true)) {
                    $studentStatus = 'graded';
                    $graded++;
                } else {
                    $studentStatus = 'submitted';
                    $submitted++;
                }
            } else {
                $pending++;
                if ($isPastDue) {
                    $overdue++;
                }
            }

            return [
                'id' => $task->id,
                'course_offering_id' => $task->course_offering_id,
                'task_type' => $task->task_type,
                'title' => $task->title,
                'instructions' => $task->instructions,
                'max_score' => $task->max_score !== null ? (string) $task->max_score : null,
                'weight_percentage' => $task->weight_percentage !== null ? (string) $task->weight_percentage : null,
                'published_at' => $task->published_at?->utc()->toIso8601ZuluString(),
                'due_at' => $task->due_at?->utc()->toIso8601ZuluString(),
                'late_submission_allowed' => (bool) $task->late_submission_allowed,
                'late_cutoff_at' => $task->late_cutoff_at?->utc()->toIso8601ZuluString(),
                'status' => $task->status,
                'student_status' => $studentStatus,
                'is_overdue' => $latest === null && $isPastDue,
                'can_submit' => $canSubmit,
                'course_offering' => [
                    'id' => $task->courseOffering?->id,
                    'section_code' => $task->courseOffering?->section_code,
                    'course' => $task->courseOffering?->course?->only(['id', 'code', 'title']),
                    'teacher_name' => $task->courseOffering?->leadTeacher?->user?->name,
                ],
                'latest_submission' => $latest,
                'attempts_count' => count($studentSubs),
                'submissions' => $studentSubs,
            ];
        })->values()->all();

        return ApiResponse::success([
            'summary' => [
                'total' => count($mapped),
                'pending' => $pending,
                'submitted' => $submitted,
                'graded' => $graded,
                'overdue' => $overdue,
            ],
            'tasks' => $mapped,
        ], 'Student academic tasks retrieved successfully.');
    }

    public function submitTask(Request $request, string $taskId, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $universityId = $context->requireUniversityId();
        $task = AcademicTask::query()
            ->where('university_id', $universityId)
            ->where('status', 'published')
            ->find($taskId);

        if ($task === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Published academic task not found.', 404);
        }

        $isEnrolled = CourseEnrollment::query()
            ->where('university_id', $universityId)
            ->where('course_offering_id', $task->course_offering_id)
            ->where('membership_id', $membership->id)
            ->where('status', 'enrolled')
            ->exists();

        if (! $isEnrolled) {
            return ApiResponse::error('FORBIDDEN', 'You must be enrolled in this course offering to submit.', 403);
        }

        $validated = $request->validate([
            'submission_text' => ['nullable', 'required_without:files', 'string', 'min:1', 'max:20000'],
            'files' => ['nullable', 'required_without:submission_text', 'array', 'max:5'],
            'files.*' => [
                'file',
                'max:25600',
                'mimes:jpg,jpeg,png,webp,pdf,doc,docx,ppt,pptx,xls,xlsx,txt,csv,zip',
            ],
        ]);

        $nowUtc = now()->utc();
        $isLate = $task->due_at !== null && $nowUtc->greaterThan($task->due_at);
        if ($isLate && ! $task->late_submission_allowed) {
            return ApiResponse::error('SUBMISSION_CLOSED', 'The deadline for this task has passed and late submissions are not allowed.', 422);
        }

        if ($isLate && $task->late_cutoff_at !== null && $nowUtc->greaterThan($task->late_cutoff_at)) {
            return ApiResponse::error('SUBMISSION_CLOSED', 'The late submission cutoff time has passed.', 422);
        }

        /** @var list<UploadedFile> $uploadedFiles */
        $uploadedFiles = $request->file('files', []);
        if (! is_array($uploadedFiles)) {
            $uploadedFiles = $uploadedFiles !== null ? [$uploadedFiles] : [];
        }

        $submission = DB::transaction(function () use ($universityId, $task, $membership, $validated, $isLate, $nowUtc, $uploadedFiles, $request): TaskSubmission {
            $nextAttempt = ((int) TaskSubmission::query()
                ->where('university_id', $universityId)
                ->where('academic_task_id', $task->id)
                ->where('student_membership_id', $membership->id)
                ->max('attempt_number')) + 1;

            $submission = TaskSubmission::create([
                'university_id' => $universityId,
                'academic_task_id' => $task->id,
                'student_membership_id' => $membership->id,
                'attempt_number' => $nextAttempt,
                'submission_text' => isset($validated['submission_text']) ? trim((string) $validated['submission_text']) : null,
                'status' => $isLate ? 'late' : 'submitted',
                'submitted_at' => $nowUtc,
                'is_late' => $isLate,
            ]);

            $disk = (string) config('unichat.auth.verification_disk', 'local');
            foreach ($uploadedFiles as $idx => $file) {
                $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
                $storageKey = "universities/{$universityId}/submissions/{$submission->id}/".Str::ulid().".{$ext}";
                $contents = $file->get();
                Storage::disk($disk)->put($storageKey, $contents, ['visibility' => 'private']);

                $fileObject = FileObject::create([
                    'university_id' => $universityId,
                    'uploaded_by_user_id' => (string) $request->user()?->id,
                    'disk' => $disk,
                    'storage_key' => $storageKey,
                    'original_name' => basename($file->getClientOriginalName()),
                    'mime_type' => (string) ($file->getMimeType() ?: 'application/octet-stream'),
                    'size_bytes' => (int) $file->getSize(),
                    'checksum_sha256' => hash('sha256', $contents),
                    'visibility' => 'private',
                    'scan_status' => 'clean',
                ]);

                TaskSubmissionFile::create([
                    'university_id' => $universityId,
                    'task_submission_id' => $submission->id,
                    'file_object_id' => $fileObject->id,
                    'sort_order' => $idx,
                ]);
            }

            AuditLog::create([
                'university_id' => $universityId,
                'actor_user_id' => $request->user()?->id,
                'actor_membership_id' => $membership->id,
                'action' => 'task_submission.submitted',
                'auditable_type' => TaskSubmission::class,
                'auditable_id' => $submission->id,
                'after_json' => [
                    'academic_task_id' => $task->id,
                    'attempt_number' => $submission->attempt_number,
                    'is_late' => $isLate,
                    'files_count' => count($uploadedFiles),
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => $nowUtc,
            ]);

            return $submission->load(['files.fileObject:id,original_name,mime_type,size_bytes']);
        });

        return ApiResponse::created($submission, 'Task submitted successfully.');
    }

    public function downloadSubmissionFile(
        Request $request,
        string $submissionId,
        string $fileObjectId,
        UniversityContext $context,
    ): StreamedResponse|JsonResponse {
        $universityId = $context->requireUniversityId();
        $submission = TaskSubmission::query()
            ->with('task.courseOffering')
            ->where('university_id', $universityId)
            ->find($submissionId);

        if ($submission === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Submission not found.', 404);
        }

        $membershipId = $context->membershipId();
        $isOwnerStudent = $membershipId !== null && $submission->student_membership_id === $membershipId;
        $isAuthorizedStaff = (bool) $request->user()?->is_super_admin
            || $context->hasPermission('academic.manage')
            || ($membershipId !== null && (
                $submission->task?->created_by_membership_id === $membershipId
                || $submission->task?->courseOffering?->lead_teacher_membership_id === $membershipId
            ));

        if (! $isOwnerStudent && ! $isAuthorizedStaff) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to download this submission file.', 403);
        }

        $linked = TaskSubmissionFile::query()
            ->where('university_id', $universityId)
            ->where('task_submission_id', $submission->id)
            ->where('file_object_id', $fileObjectId)
            ->exists();

        if (! $linked) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Submission file not found.', 404);
        }

        $file = FileObject::query()->where('university_id', $universityId)->find($fileObjectId);
        if ($file === null || ! Storage::disk($file->disk)->exists($file->storage_key)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Stored file not found.', 404);
        }

        return Storage::disk($file->disk)->download(
            $file->storage_key,
            SafeFilename::sanitize($file->original_name, 'submission-file'),
            [
                'Content-Type' => $file->mime_type,
                'Cache-Control' => 'private, no-store, max-age=0',
                'X-Content-Type-Options' => 'nosniff',
            ],
        );
    }

    private function canActAsTeacher(Request $request, UniversityContext $context): bool
    {
        return (bool) $request->user()?->is_super_admin
            || $context->hasPermission('tasks.manage')
            || $context->hasPermission('academic.manage');
    }

    private function syncTaskToCalendar(AcademicTask $task): void
    {
        $eventType = match ($task->task_type) {
            'quiz' => 'quiz',
            'presentation' => 'presentation',
            default => 'assignment',
        };

        AcademicCalendarEvent::query()->updateOrCreate(
            [
                'university_id' => $task->university_id,
                'source_type' => 'academic_task',
                'source_id' => $task->id,
            ],
            [
                'course_offering_id' => $task->course_offering_id,
                'group_id' => $task->group_id,
                'created_by_membership_id' => $task->created_by_membership_id,
                'event_type' => $eventType,
                'title' => $task->title,
                'description' => $task->instructions,
                'starts_at' => $task->due_at,
                'ends_at' => $task->due_at,
                'is_all_day' => false,
            ],
        );
    }
}
