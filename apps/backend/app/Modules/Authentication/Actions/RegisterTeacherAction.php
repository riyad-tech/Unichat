<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Actions;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\TeacherProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

final class RegisterTeacherAction
{
    public function __construct(
        private readonly IssueEmailOtpAction $issueEmailOtp,
        private readonly StorePrivateVerificationDocumentAction $storeDocument,
    ) {}

    /**
     * Registers a teacher applicant WITHOUT ever auto-granting teacher/admin privileges based on email domain.
     * The membership starts with least-privilege baseline role and status = pending_email until OTP + admin approval.
     *
     * @param  array<string, mixed>  $data
     * @return array{user: User, membership: UniversityMembership, teacher_profile: TeacherProfile, verification_request: VerificationRequest}
     */
    public function execute(array $data, ?UploadedFile $idCard = null, ?string $ipAddress = null, ?string $userAgent = null): array
    {
        $result = DB::transaction(function () use ($data, $idCard, $ipAddress, $userAgent): array {
            // SECURITY: Never assign teacher/admin role automatically upon registration or email domain match.
            // Assign non-privileged baseline role ('student') until an authorized admin explicitly approves the application.
            $baselineRole = Role::query()
                ->where('scope_key', 'global')
                ->where('slug', 'student')
                ->firstOrFail();

            $email = strtolower(trim((string) $data['email']));

            $user = User::create([
                'name' => trim((string) $data['name']),
                'email' => $email,
                'phone' => isset($data['phone']) ? trim((string) $data['phone']) : null,
                'preferred_timezone' => (string) ($data['preferred_timezone'] ?? config('unichat.default_display_timezone', 'Asia/Dhaka')),
                'is_super_admin' => false,
                'status' => AccountStatus::PendingEmail->value,
                'password' => (string) $data['password'],
            ]);

            $membership = UniversityMembership::create([
                'university_id' => (string) $data['university_id'],
                'user_id' => $user->id,
                'primary_role_id' => $baselineRole->id,
                'status' => MembershipStatus::PendingEmail,
                'institutional_email' => $email,
                'joined_at' => now()->utc(),
            ]);

            $teacherProfile = TeacherProfile::create([
                'university_id' => (string) $data['university_id'],
                'membership_id' => $membership->id,
                'employee_id' => trim((string) $data['employee_id']),
                'department_id' => (string) $data['department_id'],
                'designation' => trim((string) $data['designation']),
                'office_room' => isset($data['office_room']) ? trim((string) $data['office_room']) : null,
                'specialization' => isset($data['specialization']) ? trim((string) $data['specialization']) : null,
                'employment_type' => (string) ($data['employment_type'] ?? 'full_time'),
            ]);

            $verificationRequest = VerificationRequest::create([
                'university_id' => (string) $data['university_id'],
                'membership_id' => $membership->id,
                'user_id' => $user->id,
                'requested_role_slug' => 'teacher',
                'submitted_employee_id' => $teacherProfile->employee_id,
                'submitted_institutional_email' => $email,
                'status' => 'pending',
            ]);

            if ($idCard !== null) {
                $this->storeDocument->execute($user, $verificationRequest, $idCard);
            }

            AuditLog::create([
                'university_id' => (string) $data['university_id'],
                'actor_user_id' => $user->id,
                'actor_membership_id' => $membership->id,
                'action' => 'auth.teacher.registered',
                'auditable_type' => VerificationRequest::class,
                'auditable_id' => $verificationRequest->id,
                'after_json' => [
                    'status' => AccountStatus::PendingEmail->value,
                    'requested_role' => 'teacher',
                    'assigned_initial_role' => 'student',
                    'employee_id' => $teacherProfile->employee_id,
                    'has_id_card' => $idCard !== null,
                ],
                'ip_address' => $ipAddress,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return [
                'user' => $user,
                'membership' => $membership,
                'teacher_profile' => $teacherProfile,
                'verification_request' => $verificationRequest->fresh(),
            ];
        });

        $this->issueEmailOtp->execute(
            user: $result['user'],
            email: $result['user']->email,
            purpose: 'email_verification',
            universityId: $result['membership']->university_id,
            ipAddress: $ipAddress,
            bypassCooldown: true,
        );

        return $result;
    }
}
