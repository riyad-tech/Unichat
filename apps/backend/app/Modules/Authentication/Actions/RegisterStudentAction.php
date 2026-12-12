<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Actions;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\StudentProfile;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

final class RegisterStudentAction
{
    public function __construct(
        private readonly IssueEmailOtpAction $issueEmailOtp,
        private readonly StorePrivateVerificationDocumentAction $storeDocument,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{user: User, membership: UniversityMembership, student_profile: StudentProfile, verification_request: VerificationRequest}
     */
    public function execute(array $data, ?UploadedFile $idCard = null, ?string $ipAddress = null, ?string $userAgent = null): array
    {
        $result = DB::transaction(function () use ($data, $idCard, $ipAddress, $userAgent): array {
            $studentRole = Role::query()
                ->where('scope_key', 'global')
                ->where('slug', 'student')
                ->firstOrFail();

            $email = strtolower(trim((string) $data['email']));

            $user = User::create([
                'name' => trim((string) $data['name']),
                'email' => $email,
                'phone' => trim((string) $data['phone']),
                'preferred_timezone' => (string) ($data['preferred_timezone'] ?? config('unichat.default_display_timezone', 'Asia/Dhaka')),
                'is_super_admin' => false,
                'status' => AccountStatus::PendingEmail->value,
                'password' => (string) $data['password'],
            ]);

            $membership = UniversityMembership::create([
                'university_id' => (string) $data['university_id'],
                'user_id' => $user->id,
                'primary_role_id' => $studentRole->id,
                'status' => MembershipStatus::PendingEmail,
                'institutional_email' => $email,
                'joined_at' => now()->utc(),
            ]);

            $studentProfile = StudentProfile::create([
                'university_id' => (string) $data['university_id'],
                'membership_id' => $membership->id,
                'student_id' => trim((string) $data['student_id']),
                'department_id' => (string) $data['department_id'],
                'program_id' => (string) $data['program_id'],
                'batch_code' => trim((string) $data['batch']),
                'section_code' => isset($data['section_code']) ? trim((string) $data['section_code']) : null,
                'academic_status' => 'active',
            ]);

            $verificationRequest = VerificationRequest::create([
                'university_id' => (string) $data['university_id'],
                'membership_id' => $membership->id,
                'user_id' => $user->id,
                'requested_role_slug' => 'student',
                'submitted_student_id' => $studentProfile->student_id,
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
                'action' => 'auth.student.registered',
                'auditable_type' => VerificationRequest::class,
                'auditable_id' => $verificationRequest->id,
                'after_json' => [
                    'status' => AccountStatus::PendingEmail->value,
                    'student_id' => $studentProfile->student_id,
                    'has_id_card' => $idCard !== null,
                ],
                'ip_address' => $ipAddress,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return [
                'user' => $user,
                'membership' => $membership,
                'student_profile' => $studentProfile,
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
