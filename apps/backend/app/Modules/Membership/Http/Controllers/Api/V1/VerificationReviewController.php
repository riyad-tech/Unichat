<?php

declare(strict_types=1);

namespace App\Modules\Membership\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Actions\StorePrivateVerificationDocumentAction;
use App\Modules\Authentication\Http\Requests\UploadVerificationIdCardRequest;
use App\Modules\Files\Models\FileObject;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Notifications\Models\UserNotification;
use App\Shared\Context\UniversityContext;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Enums\UniversityRole;
use App\Shared\Http\Responses\ApiResponse;
use App\Shared\Support\SafeFilename;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class VerificationReviewController extends Controller
{
    public function uploadIdCard(
        UploadVerificationIdCardRequest $request,
        string $verificationRequestId,
        StorePrivateVerificationDocumentAction $storeDocument,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $vr = VerificationRequest::query()
            ->withoutGlobalScope('university')
            ->where('id', $verificationRequestId)
            ->where('user_id', $user->id)
            ->where('status', 'pending')
            ->first();

        if ($vr === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Pending verification request not found.', 404);
        }

        $file = $storeDocument->execute($user, $vr, $request->file('id_card'));

        AuditLog::create([
            'university_id' => $vr->university_id,
            'actor_user_id' => $user->id,
            'actor_membership_id' => $vr->membership_id,
            'action' => 'verification.id_card.uploaded',
            'auditable_type' => VerificationRequest::class,
            'auditable_id' => $vr->id,
            'after_json' => ['file_object_id' => $file->id, 'mime_type' => $file->mime_type],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::created([
            'verification_request_id' => $vr->id,
            'file_id' => $file->id,
            'visibility' => $file->visibility,
        ], 'Private verification ID card uploaded successfully.');
    }

    public function index(Request $request, UniversityContext $context): JsonResponse
    {
        Gate::authorize('viewAny', VerificationRequest::class);

        $perPage = min(
            max(1, (int) $request->integer('per_page', (int) config('unichat.pagination.default_per_page', 25))),
            (int) config('unichat.pagination.max_per_page', 100),
        );

        $query = VerificationRequest::query()
            ->with([
                'user:id,name,email,phone,status',
                'membership.studentProfile',
                'membership.teacherProfile',
            ])
            ->where('university_id', $context->requireUniversityId())
            ->latest('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('requested_role_slug')) {
            $query->where('requested_role_slug', (string) $request->input('requested_role_slug'));
        }

        // Department Admins see only their own department's applications
        if (! $request->user()?->is_super_admin && $context->role() === UniversityRole::DepartmentAdmin) {
            $deptId = $context->membership()?->teacherProfile?->department_id;
            $query->whereHas('membership', function ($q) use ($deptId): void {
                $q->whereHas('studentProfile', fn ($sp) => $sp->where('department_id', $deptId))
                    ->orWhereHas('teacherProfile', fn ($tp) => $tp->where('department_id', $deptId));
            });
        }

        $paginator = $query->paginate($perPage);

        $items = collect($paginator->items())->map(static fn (VerificationRequest $vr): array => [
            'id' => $vr->id,
            'university_id' => $vr->university_id,
            'membership_id' => $vr->membership_id,
            'requested_role_slug' => $vr->requested_role_slug,
            'submitted_student_id' => $vr->submitted_student_id,
            'submitted_employee_id' => $vr->submitted_employee_id,
            'submitted_institutional_email' => $vr->submitted_institutional_email,
            'has_id_card' => $vr->evidence_file_id !== null,
            'status' => $vr->status,
            'review_notes' => $vr->review_notes,
            'reviewed_at' => $vr->reviewed_at?->utc()->toIso8601ZuluString(),
            'created_at' => $vr->created_at?->utc()->toIso8601ZuluString(),
            'applicant' => $vr->user?->only(['id', 'name', 'email', 'phone', 'status']),
            'student_profile' => $vr->membership?->studentProfile?->only(['student_id', 'department_id', 'program_id', 'batch_code']),
            'teacher_profile' => $vr->membership?->teacherProfile?->only(['employee_id', 'department_id', 'designation']),
        ])->all();

        return ApiResponse::paginatedOffset($paginator, $items, 'Verification requests retrieved successfully.');
    }

    public function downloadIdCard(Request $request, string $verificationRequestId): StreamedResponse|JsonResponse
    {
        $vr = VerificationRequest::query()
            ->withoutGlobalScope('university')
            ->find($verificationRequestId);

        if ($vr === null || $vr->evidence_file_id === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Verification document not found.', 404);
        }

        Gate::authorize('viewDocument', $vr);

        $file = FileObject::query()
            ->withoutGlobalScope('university')
            ->find($vr->evidence_file_id);

        if ($file === null || ! Storage::disk($file->disk)->exists($file->storage_key)) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Verification document file not found.', 404);
        }

        return Storage::disk($file->disk)->download($file->storage_key, SafeFilename::sanitize($file->original_name, 'verification-id-card'), [
            'Content-Type' => $file->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store, max-age=0',
        ]);
    }

    public function approve(Request $request, string $verificationRequestId, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'review_notes' => ['nullable', 'string', 'max:1000'],
            'assigned_role_slug' => ['nullable', 'string', 'in:student,class_representative,teacher,staff,department_admin'],
        ]);

        $vr = VerificationRequest::query()
            ->with(['user', 'membership.studentProfile', 'membership.teacherProfile'])
            ->where('university_id', $context->requireUniversityId())
            ->where('id', $verificationRequestId)
            ->first();

        if ($vr === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Verification request not found.', 404);
        }

        Gate::authorize('approve', $vr);

        if ($vr->status !== 'pending') {
            return ApiResponse::error('CONFLICT', 'This verification request has already been processed.', 409);
        }

        if ($vr->user?->email_verified_at === null) {
            return ApiResponse::error('CONFLICT', 'Applicant must verify their email via OTP before approval.', 409);
        }

        $targetRoleSlug = (string) ($validated['assigned_role_slug'] ?? $vr->requested_role_slug);

        // Department Admin cannot escalate assigned_role_slug beyond permitted roles
        if (! $request->user()?->is_super_admin
            && $context->role() === UniversityRole::DepartmentAdmin
            && ! in_array($targetRoleSlug, ['student', 'class_representative', 'teacher'], true)) {
            return ApiResponse::error('FORBIDDEN', 'You are not authorized to grant this role.', 403);
        }

        $targetRole = Role::query()
            ->where('scope_key', 'global')
            ->where('slug', $targetRoleSlug)
            ->firstOrFail();

        /** @var User $reviewer */
        $reviewer = $request->user();

        DB::transaction(function () use ($vr, $targetRole, $reviewer, $validated, $context, $request): void {
            $now = now()->utc();

            $vr->update([
                'status' => 'approved',
                'reviewed_by_user_id' => $reviewer->id,
                'reviewed_at' => $now,
                'review_notes' => $validated['review_notes'] ?? null,
            ]);

            $vr->membership->update([
                'primary_role_id' => $targetRole->id,
                'status' => MembershipStatus::Approved,
                'verified_by_user_id' => $reviewer->id,
                'verified_at' => $now,
            ]);

            if ($vr->user->status !== AccountStatus::Suspended->value) {
                $vr->user->update([
                    'status' => AccountStatus::Approved->value,
                ]);
            }

            UserNotification::create([
                'user_id' => $vr->user_id,
                'university_id' => $vr->university_id,
                'membership_id' => $vr->membership_id,
                'category' => 'system',
                'title' => 'University Verification Approved',
                'body' => "Your application has been approved with role: {$targetRole->name}.",
                'data_json' => ['verification_request_id' => $vr->id, 'role' => $targetRole->slug],
                'created_at' => $now,
            ]);

            AuditLog::create([
                'university_id' => $vr->university_id,
                'actor_user_id' => $reviewer->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'verification.approved',
                'auditable_type' => VerificationRequest::class,
                'auditable_id' => $vr->id,
                'before_json' => ['status' => 'pending'],
                'after_json' => ['status' => 'approved', 'assigned_role' => $targetRole->slug],
                'metadata_json' => ['review_notes' => $validated['review_notes'] ?? null],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => $now,
            ]);
        });

        return ApiResponse::success([
            'verification_request_id' => $vr->id,
            'status' => 'approved',
            'assigned_role' => $targetRole->slug,
            'membership_status' => MembershipStatus::Approved->value,
        ], 'Verification request approved successfully.');
    }

    public function reject(Request $request, string $verificationRequestId, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'review_notes' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $vr = VerificationRequest::query()
            ->with(['user', 'membership.studentProfile', 'membership.teacherProfile'])
            ->where('university_id', $context->requireUniversityId())
            ->where('id', $verificationRequestId)
            ->first();

        if ($vr === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Verification request not found.', 404);
        }

        Gate::authorize('reject', $vr);

        if ($vr->status !== 'pending') {
            return ApiResponse::error('CONFLICT', 'This verification request has already been processed.', 409);
        }

        /** @var User $reviewer */
        $reviewer = $request->user();

        DB::transaction(function () use ($vr, $reviewer, $validated, $context, $request): void {
            $now = now()->utc();

            $vr->update([
                'status' => 'rejected',
                'reviewed_by_user_id' => $reviewer->id,
                'reviewed_at' => $now,
                'review_notes' => $validated['review_notes'],
            ]);

            $vr->membership->update([
                'status' => MembershipStatus::Rejected,
            ]);

            $hasOtherApprovedMembership = $vr->user->memberships()
                ->withoutGlobalScope('university')
                ->where('id', '!=', $vr->membership_id)
                ->where('status', MembershipStatus::Approved->value)
                ->exists();

            if (! $hasOtherApprovedMembership) {
                $vr->user->update(['status' => AccountStatus::Rejected->value]);
                $vr->user->tokens()->delete();
            }

            UserNotification::create([
                'user_id' => $vr->user_id,
                'university_id' => $vr->university_id,
                'membership_id' => $vr->membership_id,
                'category' => 'system',
                'title' => 'University Verification Rejected',
                'body' => 'Your verification application was rejected: '.$validated['review_notes'],
                'data_json' => ['verification_request_id' => $vr->id],
                'created_at' => $now,
            ]);

            AuditLog::create([
                'university_id' => $vr->university_id,
                'actor_user_id' => $reviewer->id,
                'actor_membership_id' => $context->membershipId(),
                'action' => 'verification.rejected',
                'auditable_type' => VerificationRequest::class,
                'auditable_id' => $vr->id,
                'before_json' => ['status' => 'pending'],
                'after_json' => ['status' => 'rejected'],
                'metadata_json' => ['review_notes' => $validated['review_notes']],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => $now,
            ]);
        });

        return ApiResponse::success([
            'verification_request_id' => $vr->id,
            'status' => 'rejected',
            'membership_status' => MembershipStatus::Rejected->value,
        ], 'Verification request rejected.');
    }
}
