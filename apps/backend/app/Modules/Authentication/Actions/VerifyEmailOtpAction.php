<?php

declare(strict_types=1);

namespace App\Modules\Authentication\Actions;

use App\Modules\Authentication\Models\EmailOtp;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

final class VerifyEmailOtpAction
{
    private static ?string $dummyHash = null;

    /**
     * Verifies a hashed OTP atomically inside a row-locked transaction, preventing
     * concurrent TOCTOU brute-force races and double-consumption of a single code.
     */
    public function execute(string $email, string $purpose, string $plainOtp): ?EmailOtp
    {
        $normalizedEmail = strtolower(trim($email));

        return DB::transaction(static function () use ($normalizedEmail, $purpose, $plainOtp): ?EmailOtp {
            $otp = EmailOtp::query()
                ->where('email', $normalizedEmail)
                ->where('purpose', $purpose)
                ->whereNull('consumed_at')
                ->latest('created_at')
                ->lockForUpdate()
                ->first();

            if ($otp === null || $otp->isExpired() || $otp->hasExceededAttempts()) {
                self::$dummyHash ??= Hash::make('unichat-otp-timing-normalization');
                Hash::check($plainOtp, self::$dummyHash);

                return null;
            }

            if (! Hash::check($plainOtp, $otp->otp_hash)) {
                $otp->attempts = $otp->attempts + 1;
                if ($otp->attempts >= $otp->max_attempts) {
                    $otp->consumed_at = now()->utc();
                }
                $otp->save();

                return null;
            }

            $otp->consumed_at = now()->utc();
            $otp->save();

            return $otp;
        });
    }
}
