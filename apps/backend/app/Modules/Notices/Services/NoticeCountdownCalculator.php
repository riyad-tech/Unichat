<?php

declare(strict_types=1);

namespace App\Modules\Notices\Services;

use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Models\NoticeUserState;
use Carbon\CarbonInterface;

/**
 * Computes canonical UTC countdown metadata so Web and Mobile clients can tick locally
 * without polling the database every second.
 */
final class NoticeCountdownCalculator
{
    /**
     * @return array{
     *     status: string,
     *     remaining_seconds: int|null,
     *     server_now_utc: string,
     *     deadline_at_utc: string|null,
     *     display_timezone: string,
     *     deadline_display: string|null
     * }
     */
    public function calculate(
        AcademicNotice $notice,
        ?NoticeUserState $userState = null,
        ?string $displayTimezone = null,
        ?CarbonInterface $nowUtc = null,
    ): array {
        $now = ($nowUtc ?? now())->copy()->utc();
        $timezone = $displayTimezone ?: (string) config('unichat.default_display_timezone', 'Asia/Dhaka');
        $deadline = $notice->deadline_at?->copy()->utc();

        $remainingSeconds = $deadline !== null
            ? (int) $now->diffInSeconds($deadline, false)
            : null;

        $status = $this->resolveStatus($notice, $userState, $remainingSeconds);

        return [
            'status' => $status,
            'remaining_seconds' => $remainingSeconds,
            'server_now_utc' => $now->toIso8601ZuluString(),
            'deadline_at_utc' => $deadline?->toIso8601ZuluString(),
            'display_timezone' => $timezone,
            'deadline_display' => $deadline?->copy()->setTimezone($timezone)->format('Y-m-d h:i A T'),
        ];
    }

    private function resolveStatus(
        AcademicNotice $notice,
        ?NoticeUserState $userState,
        ?int $remainingSeconds,
    ): string {
        if ($notice->status === 'cancelled') {
            return 'cancelled';
        }

        if ($userState?->is_completed === true) {
            return 'completed';
        }

        if ($remainingSeconds === null) {
            return 'upcoming';
        }

        if ($remainingSeconds <= 0) {
            return 'overdue';
        }

        if ($remainingSeconds <= 3 * 3600) {
            return 'urgent';
        }

        if ($remainingSeconds <= 24 * 3600) {
            return 'due_soon';
        }

        return 'upcoming';
    }
}
