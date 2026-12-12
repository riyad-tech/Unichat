<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Actions\IssueEmailOtpAction;
use App\Modules\Authentication\Actions\NotifyUniversityAdminsOfVerificationAction;
use App\Modules\Authentication\Actions\RegisterStudentAction;
use App\Modules\Authentication\Actions\RegisterTeacherAction;
use App\Modules\Authentication\Actions\VerifyEmailOtpAction;
use App\Modules\Authentication\Exceptions\OtpCooldownException;
use App\Modules\Authentication\Http\Requests\LoginRequest;
use App\Modules\Authentication\Http\Requests\RegisterStudentRequest;
use App\Modules\Authentication\Http\Requests\RegisterTeacherRequest;
use App\Modules\Authentication\Http\Requests\ResendOtpRequest;
use App\Modules\Authentication\Http\Requests\VerifyEmailOtpRequest;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Notifications\Models\PushDevice;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\PersonalAccessToken;

final class AuthController extends Controller
{
    private static ?string $dummyPasswordHash = null;

    public function registerStudent(
        RegisterStudentRequest $request,
        RegisterStudentAction $action,
    ): JsonResponse {
        $result = $action->execute(
            data: $request->validated(),
            idCard: $request->file('id_card'),
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created([
            'user' => [
                'id' => $result['user']->id,
                'name' => $result['user']->name,
                'email' => $result['user']->email,
                'phone' => $result['user']->phone,
                'status' => $result['user']->status,
                'preferred_timezone' => $result['user']->preferred_timezone,
            ],
            'membership' => [
                'id' => $result['membership']->id,
                'university_id' => $result['membership']->university_id,
                'status' => $result['membership']->status->value,
            ],
            'verification_request' => [
                'id' => $result['verification_request']->id,
                'status' => $result['verification_request']->status,
                'requested_role_slug' => $result['verification_request']->requested_role_slug,
                'has_id_card' => $result['verification_request']->evidence_file_id !== null,
            ],
        ], 'Student registration submitted. Please verify your email using the OTP sent to your inbox.');
    }

    public function registerTeacher(
        RegisterTeacherRequest $request,
        RegisterTeacherAction $action,
    ): JsonResponse {
        $result = $action->execute(
            data: $request->validated(),
            idCard: $request->file('id_card'),
            ipAddress: $request->ip(),
            userAgent: $request->userAgent(),
        );

        return ApiResponse::created([
            'user' => [
                'id' => $result['user']->id,
                'name' => $result['user']->name,
                'email' => $result['user']->email,
                'status' => $result['user']->status,
                'preferred_timezone' => $result['user']->preferred_timezone,
            ],
            'membership' => [
                'id' => $result['membership']->id,
                'university_id' => $result['membership']->university_id,
                'status' => $result['membership']->status->value,
            ],
            'verification_request' => [
                'id' => $result['verification_request']->id,
                'status' => $result['verification_request']->status,
                'requested_role_slug' => $result['verification_request']->requested_role_slug,
                'has_id_card' => $result['verification_request']->evidence_file_id !== null,
            ],
        ], 'Teacher application submitted. Verify your email with the OTP; privileges are granted only after administrator approval.');
    }

    public function verifyEmailOtp(
        VerifyEmailOtpRequest $request,
        VerifyEmailOtpAction $verifyOtp,
        NotifyUniversityAdminsOfVerificationAction $notifyAdmins,
    ): JsonResponse {
        $email = strtolower(trim((string) $request->validated('email')));
        $otp = $verifyOtp->execute($email, 'email_verification', (string) $request->validated('otp'));

        if ($otp === null) {
            return ApiResponse::error(
                code: 'INVALID_OTP',
                message: 'Invalid or expired verification code.',
                status: 422,
            );
        }

        $verificationRequestsToNotify = [];

        $user = DB::transaction(function () use ($otp, $request, &$verificationRequestsToNotify): User {
            $user = User::query()->findOrFail($otp->user_id);

            if ($user->email_verified_at === null) {
                $user->email_verified_at = now()->utc();
            }

            if ($user->status === AccountStatus::PendingEmail->value) {
                $user->status = AccountStatus::PendingVerification->value;
            }
            $user->save();

            $memberships = UniversityMembership::query()
                ->withoutGlobalScope('university')
                ->where('user_id', $user->id)
                ->where('status', MembershipStatus::PendingEmail->value)
                ->get();

            foreach ($memberships as $membership) {
                $membership->update(['status' => MembershipStatus::PendingVerification]);

                $vr = VerificationRequest::query()
                    ->withoutGlobalScope('university')
                    ->where('membership_id', $membership->id)
                    ->where('status', 'pending')
                    ->latest('created_at')
                    ->first();

                if ($vr !== null) {
                    $verificationRequestsToNotify[] = $vr;
                }
            }

            AuditLog::create([
                'university_id' => $otp->university_id,
                'actor_user_id' => $user->id,
                'action' => 'auth.email.verified',
                'auditable_type' => User::class,
                'auditable_id' => $user->id,
                'after_json' => ['status' => $user->status],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);

            return $user;
        });

        foreach ($verificationRequestsToNotify as $vr) {
            $notifyAdmins->execute($vr);
        }

        return ApiResponse::success([
            'user_id' => $user->id,
            'email' => $user->email,
            'status' => $user->status,
            'email_verified_at' => $user->email_verified_at?->utc()->toIso8601ZuluString(),
        ], 'Email verified successfully. Your application has been forwarded to university administrators for review.');
    }

    public function resendOtp(
        ResendOtpRequest $request,
        IssueEmailOtpAction $issueOtp,
    ): JsonResponse {
        $email = strtolower(trim((string) $request->validated('email')));
        $purpose = (string) ($request->validated('purpose') ?? 'email_verification');

        $user = User::query()->where('email', $email)->first();

        // Prevent user enumeration: return identical success message if user doesn't exist
        if ($user === null) {
            return ApiResponse::success(
                data: ['cooldown_seconds' => (int) config('unichat.auth.otp_resend_cooldown_seconds', 60)],
                message: 'If the email is eligible, a new verification code has been sent.',
            );
        }

        if ($purpose === 'email_verification' && $user->email_verified_at !== null) {
            return ApiResponse::success(
                data: ['cooldown_seconds' => (int) config('unichat.auth.otp_resend_cooldown_seconds', 60)],
                message: 'If the email is eligible, a new verification code has been sent.',
            );
        }

        try {
            $membership = UniversityMembership::query()
                ->withoutGlobalScope('university')
                ->where('user_id', $user->id)
                ->latest('created_at')
                ->first();

            $issueOtp->execute(
                user: $user,
                email: $email,
                purpose: $purpose,
                universityId: $membership?->university_id,
                ipAddress: $request->ip(),
                bypassCooldown: false,
            );
        } catch (OtpCooldownException $e) {
            return ApiResponse::error(
                code: 'OTP_COOLDOWN_ACTIVE',
                message: "Please wait {$e->retryAfterSeconds} seconds before requesting another verification code.",
                status: 429,
            )->header('Retry-After', (string) $e->retryAfterSeconds);
        }

        return ApiResponse::success(
            data: ['cooldown_seconds' => (int) config('unichat.auth.otp_resend_cooldown_seconds', 60)],
            message: 'If the email is eligible, a new verification code has been sent.',
        );
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->validated('email')));
        $password = (string) $request->validated('password');
        $throttleKey = 'login:'.hash('sha256', $email.'|'.($request->ip() ?? 'unknown'));
        $maxAttempts = (int) config('unichat.auth.login_max_attempts', 5);
        $lockoutSeconds = (int) config('unichat.auth.login_lockout_minutes', 15) * 60;
        $requestId = is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null;

        if (RateLimiter::tooManyAttempts($throttleKey, $maxAttempts)) {
            $retryAfter = RateLimiter::availableIn($throttleKey);

            SecurityLoginLog::create([
                'identifier_attempted' => $email,
                'event_type' => 'lockout_triggered',
                'succeeded' => false,
                'failure_reason' => 'too_many_attempts',
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'device_platform' => $request->validated('platform'),
                'request_id' => $requestId,
                'created_at' => now()->utc(),
            ]);

            return ApiResponse::error(
                code: 'RATE_LIMITED',
                message: 'Too many failed login attempts. Please try again later.',
                status: 429,
            )->header('Retry-After', (string) $retryAfter);
        }

        $user = User::query()->where('email', $email)->first();

        self::$dummyPasswordHash ??= Hash::make('unichat-login-timing-normalization');
        $passwordMatches = Hash::check($password, $user?->password ?? self::$dummyPasswordHash);

        if ($user === null || ! $passwordMatches) {
            RateLimiter::hit($throttleKey, $lockoutSeconds);

            SecurityLoginLog::create([
                'user_id' => $user?->id,
                'identifier_attempted' => $email,
                'event_type' => 'login_failed',
                'succeeded' => false,
                'failure_reason' => 'invalid_credentials',
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'device_platform' => $request->validated('platform'),
                'request_id' => $requestId,
                'created_at' => now()->utc(),
            ]);

            return ApiResponse::error(
                code: 'INVALID_CREDENTIALS',
                message: 'The provided credentials are incorrect.',
                status: 401,
            );
        }

        if ($user->status === AccountStatus::PendingEmail->value || $user->email_verified_at === null) {
            return ApiResponse::error(
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Please verify your email address with the OTP before signing in.',
                status: 403,
            );
        }

        if ($user->status === AccountStatus::Suspended->value) {
            SecurityLoginLog::create([
                'user_id' => $user->id,
                'identifier_attempted' => $email,
                'event_type' => 'login_failed',
                'succeeded' => false,
                'failure_reason' => 'account_suspended',
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'device_platform' => $request->validated('platform'),
                'request_id' => $requestId,
                'created_at' => now()->utc(),
            ]);

            return ApiResponse::error(
                code: 'ACCOUNT_SUSPENDED',
                message: 'Your account has been suspended. Please contact your university administrator.',
                status: 403,
            );
        }

        if ($user->status === AccountStatus::Rejected->value) {
            return ApiResponse::error(
                code: 'ACCOUNT_REJECTED',
                message: 'Your verification application was rejected.',
                status: 403,
            );
        }

        RateLimiter::clear($throttleKey);

        $deviceName = (string) ($request->validated('device_name') ?: ($request->validated('platform') ?? 'api-client'));
        $abilities = $user->status === AccountStatus::Approved->value
            ? ['*']
            : ['verification:manage'];

        $expiresAt = now()->utc()->addMinutes((int) config('unichat.auth.token_expiration_minutes', 10080));
        $newToken = $user->createToken($deviceName, $abilities, $expiresAt);

        $user->forceFill(['last_login_at' => now()->utc()])->save();

        if (is_string($request->validated('fcm_token')) && $request->validated('fcm_token') !== '') {
            PushDevice::query()->updateOrCreate(
                ['fcm_token' => $request->validated('fcm_token')],
                [
                    'user_id' => $user->id,
                    'personal_access_token_id' => $newToken->accessToken->id,
                    'platform' => (string) ($request->validated('platform') ?? 'web'),
                    'device_name' => $deviceName,
                    'device_identifier' => $request->validated('device_identifier'),
                    'app_version' => $request->validated('app_version'),
                    'is_active' => true,
                    'last_seen_at' => now()->utc(),
                    'revoked_at' => null,
                ],
            );
        }

        SecurityLoginLog::create([
            'user_id' => $user->id,
            'identifier_attempted' => $email,
            'event_type' => 'login_success',
            'succeeded' => true,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'device_platform' => $request->validated('platform'),
            'request_id' => $requestId,
            'created_at' => now()->utc(),
        ]);

        $memberships = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with(['university:id,code,slug,name,short_name', 'primaryRole:id,slug,name'])
            ->where('user_id', $user->id)
            ->get();

        return ApiResponse::success([
            'token' => $newToken->plainTextToken,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toIso8601ZuluString(),
            'abilities' => $abilities,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'status' => $user->status,
                'is_super_admin' => $user->is_super_admin,
                'preferred_timezone' => $user->preferred_timezone,
            ],
            'memberships' => $memberships->map(static fn (UniversityMembership $m): array => [
                'id' => $m->id,
                'university_id' => $m->university_id,
                'university' => $m->university?->only(['id', 'code', 'slug', 'name', 'short_name']),
                'role' => $m->primaryRole?->slug,
                'status' => $m->status->value,
            ])->values(),
        ], 'Signed in successfully.');
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $token = $user->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            PushDevice::query()
                ->where('user_id', $user->id)
                ->where('personal_access_token_id', $token->id)
                ->update([
                    'is_active' => false,
                    'revoked_at' => now()->utc(),
                ]);

            $token->delete();
        }

        SecurityLoginLog::create([
            'user_id' => $user->id,
            'identifier_attempted' => $user->email,
            'event_type' => 'logout',
            'succeeded' => true,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::success(null, 'Signed out successfully.');
    }

    public function logoutAll(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        DB::transaction(function () use ($user, $request): void {
            $user->tokens()->delete();

            PushDevice::query()
                ->where('user_id', $user->id)
                ->where('is_active', true)
                ->update([
                    'is_active' => false,
                    'revoked_at' => now()->utc(),
                ]);

            SecurityLoginLog::create([
                'user_id' => $user->id,
                'identifier_attempted' => $user->email,
                'event_type' => 'token_revoked',
                'succeeded' => true,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'auth.sessions.revoked_all',
                'auditable_type' => User::class,
                'auditable_id' => $user->id,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);
        });

        return ApiResponse::success(null, 'All active sessions and devices have been revoked.');
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $memberships = UniversityMembership::query()
            ->withoutGlobalScope('university')
            ->with([
                'university:id,code,slug,name,short_name,default_timezone',
                'primaryRole:id,slug,name',
                'roles:id,slug,name',
                'studentProfile',
                'teacherProfile',
                'verificationRequests',
            ])
            ->where('user_id', $user->id)
            ->get();

        return ApiResponse::success([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'status' => $user->status,
                'is_super_admin' => $user->is_super_admin,
                'preferred_timezone' => $user->preferred_timezone,
                'email_verified_at' => $user->email_verified_at?->utc()->toIso8601ZuluString(),
                'last_login_at' => $user->last_login_at?->utc()->toIso8601ZuluString(),
            ],
            'memberships' => $memberships->map(static fn (UniversityMembership $m): array => [
                'id' => $m->id,
                'university_id' => $m->university_id,
                'university' => $m->university?->only(['id', 'code', 'slug', 'name', 'short_name', 'default_timezone']),
                'role' => $m->primaryRole?->slug,
                'additional_roles' => $m->roles->pluck('slug')->values()->all(),
                'status' => $m->status->value,
                'student_profile' => $m->studentProfile?->only(['student_id', 'department_id', 'program_id', 'batch_code', 'section_code']),
                'teacher_profile' => $m->teacherProfile?->only(['employee_id', 'department_id', 'designation', 'office_room']),
                'latest_verification_request' => $m->verificationRequests->sortByDesc('created_at')->first()?->only(['id', 'status', 'requested_role_slug', 'review_notes', 'reviewed_at']),
            ])->values(),
        ], 'Authenticated profile retrieved successfully.');
    }
}
