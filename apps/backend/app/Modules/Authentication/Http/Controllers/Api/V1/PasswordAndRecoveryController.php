<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Authentication\Actions\IssueEmailOtpAction;
use App\Modules\Authentication\Actions\VerifyEmailOtpAction;
use App\Modules\Authentication\Exceptions\OtpCooldownException;
use App\Modules\Authentication\Http\Requests\ResetPasswordRequest;
use App\Modules\Authentication\Models\SecurityLoginLog;
use App\Modules\Messaging\Models\PresenceConnection;
use App\Modules\Notifications\Models\PushDevice;
use App\Shared\Enums\AccountStatus;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

final class PasswordAndRecoveryController extends Controller
{
    public function forgotPassword(Request $request, IssueEmailOtpAction $issueOtp): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email:rfc'],
        ]);

        return $this->issueSensitiveOtp(
            email: strtolower(trim((string) $validated['email'])),
            purpose: 'password_reset',
            eventType: 'password_reset_requested',
            request: $request,
            issueOtp: $issueOtp,
            successMessage: 'If an eligible account matches that email, a password reset code has been sent.',
        );
    }

    public function resetPassword(ResetPasswordRequest $request, VerifyEmailOtpAction $verifyOtp): JsonResponse
    {
        return $this->completePasswordResetOrRecovery(
            request: $request,
            verifyOtp: $verifyOtp,
            purpose: 'password_reset',
            auditAction: 'auth.password.reset',
            successMessage: 'Password reset successfully. All previous sessions have been revoked.',
        );
    }

    public function requestAccountRecovery(Request $request, IssueEmailOtpAction $issueOtp): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email:rfc'],
        ]);

        return $this->issueSensitiveOtp(
            email: strtolower(trim((string) $validated['email'])),
            purpose: 'account_recovery',
            eventType: 'account_recovery_requested',
            request: $request,
            issueOtp: $issueOtp,
            successMessage: 'If an eligible account matches that email, an account recovery code has been sent.',
        );
    }

    public function confirmAccountRecovery(ResetPasswordRequest $request, VerifyEmailOtpAction $verifyOtp): JsonResponse
    {
        return $this->completePasswordResetOrRecovery(
            request: $request,
            verifyOtp: $verifyOtp,
            purpose: 'account_recovery',
            auditAction: 'auth.account.recovered',
            successMessage: 'Account recovery completed. Your password has been updated and all prior sessions were revoked.',
        );
    }

    /**
     * Self-service account deletion workflow (App Store / Play Store & GDPR compliance):
     * verifies password, revokes all tokens/push devices/presence connections, anonymizes PII,
     * soft-deletes the user record, and writes an immutable audit log.
     */
    public function deleteAccount(Request $request): JsonResponse
    {
        /** @var User|null $user */
        $user = $request->user();
        if ($user === null) {
            return ApiResponse::error('UNAUTHENTICATED', 'Authentication required.', 401);
        }

        if ($user->is_super_admin) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Super Administrator accounts cannot self-delete; transfer platform ownership first.',
                403,
            );
        }

        $validated = $request->validate([
            'password' => ['required', 'string'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        if (! Hash::check((string) $validated['password'], (string) $user->password)) {
            return ApiResponse::error('INVALID_CREDENTIALS', 'Password confirmation failed.', 422);
        }

        DB::transaction(function () use ($user, $validated, $request): void {
            $now = now()->utc();
            $originalEmail = $user->email;

            $user->tokens()->delete();

            PushDevice::query()
                ->where('user_id', $user->id)
                ->update(['is_active' => false, 'revoked_at' => $now]);

            PresenceConnection::query()
                ->where('user_id', $user->id)
                ->delete();

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'auth.account.deleted',
                'auditable_type' => User::class,
                'auditable_id' => $user->id,
                'metadata_json' => [
                    'reason' => $validated['reason'] ?? null,
                    'email_sha256' => hash('sha256', strtolower($originalEmail)),
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => $now,
            ]);

            $user->forceFill([
                'name' => 'Deleted User',
                'email' => sprintf('deleted+%s@redacted.unichat.invalid', $user->id),
                'phone' => null,
                'avatar_file_id' => null,
                'status' => AccountStatus::Suspended->value,
            ])->save();

            $user->delete();
        });

        return ApiResponse::success(null, 'Your account has been scheduled for deletion and all sessions were revoked.');
    }

    private function issueSensitiveOtp(
        string $email,
        string $purpose,
        string $eventType,
        Request $request,
        IssueEmailOtpAction $issueOtp,
        string $successMessage,
    ): JsonResponse {
        $user = User::query()->where('email', $email)->first();

        // Prevent account enumeration and prevent suspended accounts from self-recovering past admin suspension
        if ($user === null || $user->status === AccountStatus::Suspended->value) {
            return ApiResponse::success(null, $successMessage);
        }

        try {
            $issueOtp->execute(
                user: $user,
                email: $email,
                purpose: $purpose,
                ipAddress: $request->ip(),
                bypassCooldown: false,
            );
        } catch (OtpCooldownException $e) {
            return ApiResponse::error(
                code: 'OTP_COOLDOWN_ACTIVE',
                message: "Please wait {$e->retryAfterSeconds} seconds before requesting another code.",
                status: 429,
            )->header('Retry-After', (string) $e->retryAfterSeconds);
        }

        SecurityLoginLog::create([
            'user_id' => $user->id,
            'identifier_attempted' => $email,
            'event_type' => $eventType,
            'succeeded' => true,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
            'created_at' => now()->utc(),
        ]);

        return ApiResponse::success(null, $successMessage);
    }

    private function completePasswordResetOrRecovery(
        ResetPasswordRequest $request,
        VerifyEmailOtpAction $verifyOtp,
        string $purpose,
        string $auditAction,
        string $successMessage,
    ): JsonResponse {
        $email = strtolower(trim((string) $request->validated('email')));
        $otp = $verifyOtp->execute($email, $purpose, (string) $request->validated('otp'));

        if ($otp === null) {
            return ApiResponse::error(
                code: 'INVALID_OTP',
                message: 'Invalid or expired verification code.',
                status: 422,
            );
        }

        $user = User::query()->findOrFail($otp->user_id);

        if ($user->status === AccountStatus::Suspended->value) {
            return ApiResponse::error(
                code: 'ACCOUNT_SUSPENDED',
                message: 'Suspended accounts cannot self-recover. Please contact your university administrator.',
                status: 403,
            );
        }

        DB::transaction(function () use ($user, $request, $auditAction): void {
            $user->password = (string) $request->validated('password');
            $user->save();

            // Revoke all tokens & push devices on password reset / account recovery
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
                'event_type' => 'password_changed',
                'succeeded' => true,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => $auditAction,
                'auditable_type' => User::class,
                'auditable_id' => $user->id,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'request_id' => is_string($request->attributes->get('request_id')) ? $request->attributes->get('request_id') : null,
                'created_at' => now()->utc(),
            ]);
        });

        // Clear any brute-force lockout for this email + IP
        RateLimiter::clear('login:'.hash('sha256', $email.'|'.($request->ip() ?? 'unknown')));

        return ApiResponse::success(null, $successMessage);
    }
}
