<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Actions;

use App\Models\User;
use App\Modules\Authentication\Exceptions\OtpCooldownException;
use App\Modules\Authentication\Mail\OtpCodeMail;
use App\Modules\Authentication\Models\EmailOtp;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;

final class IssueEmailOtpAction
{
    public function execute(
        User $user,
        string $email,
        string $purpose,
        ?string $universityId = null,
        ?string $ipAddress = null,
        bool $bypassCooldown = false,
    ): EmailOtp {
        $normalizedEmail = strtolower(trim($email));
        $now = now()->utc();

        if (! $bypassCooldown) {
            $recentOtp = EmailOtp::query()
                ->where('email', $normalizedEmail)
                ->where('purpose', $purpose)
                ->latest('created_at')
                ->first();

            if ($recentOtp !== null && $recentOtp->resend_available_at->isFuture()) {
                $retryAfter = max(1, (int) $now->diffInSeconds($recentOtp->resend_available_at, false));
                throw new OtpCooldownException($retryAfter);
            }
        }

        // Invalidate previous unconsumed OTPs for this email & purpose
        EmailOtp::query()
            ->where('email', $normalizedEmail)
            ->where('purpose', $purpose)
            ->whereNull('consumed_at')
            ->update(['consumed_at' => $now]);

        $length = (int) config('unichat.auth.otp_length', 6);
        $maxVal = (10 ** $length) - 1;
        $plainOtp = str_pad((string) random_int(0, $maxVal), $length, '0', STR_PAD_LEFT);

        $expiryMinutes = (int) config('unichat.auth.otp_expiry_minutes', 10);
        $cooldownSeconds = (int) config('unichat.auth.otp_resend_cooldown_seconds', 60);
        $maxAttempts = (int) config('unichat.auth.otp_max_attempts', 5);

        $otp = EmailOtp::create([
            'user_id' => $user->id,
            'university_id' => $universityId,
            'email' => $normalizedEmail,
            'purpose' => $purpose,
            'otp_hash' => Hash::make($plainOtp),
            'attempts' => 0,
            'max_attempts' => $maxAttempts,
            'expires_at' => $now->copy()->addMinutes($expiryMinutes),
            'resend_available_at' => $now->copy()->addSeconds($cooldownSeconds),
            'ip_address' => $ipAddress,
        ]);

        Mail::to($normalizedEmail)->send(new OtpCodeMail(
            otpCode: $plainOtp,
            purpose: $purpose,
            expiryMinutes: $expiryMinutes,
            recipientName: $user->name,
        ));

        return $otp;
    }
}
