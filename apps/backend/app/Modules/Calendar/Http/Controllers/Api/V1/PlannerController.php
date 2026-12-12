<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Services\AcademicPlannerService;
use App\Modules\Calendar\Services\ScheduleConflictDetector;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class PlannerController extends Controller
{
    public function __construct(
        private readonly AcademicPlannerService $planner,
        private readonly ScheduleConflictDetector $conflictDetector,
    ) {}

    public function view(Request $request, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $validated = $request->validate([
            'view' => ['nullable', 'string', 'in:monthly,weekly,daily,agenda'],
            'date' => ['nullable', 'date'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'timezone' => ['nullable', 'timezone'],
            'event_type' => ['nullable', 'string', Rule::in(AcademicCalendarEvent::EVENT_TYPES)],
            'saved_only' => ['nullable', 'boolean'],
            'include_personal' => ['nullable', 'boolean'],
        ]);

        $view = (string) ($validated['view'] ?? 'monthly');
        $timezone = (string) ($validated['timezone'] ?? $request->user()?->preferred_timezone ?? config('unichat.default_display_timezone', 'Asia/Dhaka'));

        $payload = $this->planner->buildPlannerView($membership, $view, $timezone, $validated);

        return ApiResponse::success($payload, 'Academic calendar view retrieved successfully.');
    }

    public function tasks(Request $request, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $validated = $request->validate([
            'status' => ['nullable', 'string', 'in:all,upcoming,overdue,completed,saved'],
            'timezone' => ['nullable', 'timezone'],
            'days_ahead' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);

        $timezone = (string) ($validated['timezone'] ?? $request->user()?->preferred_timezone ?? config('unichat.default_display_timezone', 'Asia/Dhaka'));
        $daysAhead = (int) ($validated['days_ahead'] ?? 60);

        $items = $this->planner->collectPlannerItems(
            membership: $membership,
            fromUtc: now()->utc()->subDays(30),
            toUtc: now()->utc()->addDays($daysAhead),
            timezone: $timezone,
            includePersonal: true,
        );

        $statusFilter = (string) ($validated['status'] ?? 'all');
        $filtered = array_values(array_filter($items, static fn (array $item): bool => match ($statusFilter) {
            'upcoming' => ! $item['is_completed'] && ! $item['is_overdue'],
            'overdue' => $item['is_overdue'] === true,
            'completed' => $item['is_completed'] === true,
            'saved' => $item['is_saved'] === true,
            default => true,
        }));

        usort($filtered, static fn (array $a, array $b): int => strcmp((string) $a['starts_at_utc'], (string) $b['starts_at_utc']));

        return ApiResponse::success([
            'display_timezone' => $timezone,
            'status_filter' => $statusFilter,
            'count' => count($filtered),
            'tasks' => $filtered,
        ], 'Academic planner tasks retrieved successfully.');
    }

    public function conflicts(Request $request, UniversityContext $context): JsonResponse
    {
        $membership = $context->membership();
        if ($membership === null) {
            return ApiResponse::error('FORBIDDEN', 'An approved university membership is required.', 403);
        }

        $validated = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'timezone' => ['nullable', 'timezone'],
            'include_personal' => ['nullable', 'boolean'],
        ]);

        $timezone = (string) ($validated['timezone'] ?? $request->user()?->preferred_timezone ?? config('unichat.default_display_timezone', 'Asia/Dhaka'));
        $fromUtc = isset($validated['from']) ? Carbon::parse((string) $validated['from'], $timezone)->startOfDay()->utc() : now()->utc()->startOfDay();
        $toUtc = isset($validated['to']) ? Carbon::parse((string) $validated['to'], $timezone)->endOfDay()->utc() : now()->utc()->addDays(30)->endOfDay();

        $items = $this->planner->collectPlannerItems(
            membership: $membership,
            fromUtc: $fromUtc,
            toUtc: $toUtc,
            timezone: $timezone,
            includePersonal: (bool) ($validated['include_personal'] ?? true),
        );

        $result = $this->conflictDetector->detect($items);

        return ApiResponse::success([
            'range' => [
                'from_utc' => $fromUtc->toIso8601ZuluString(),
                'to_utc' => $toUtc->toIso8601ZuluString(),
            ],
            'conflict_count' => count($result['conflicts']),
            'conflicts' => $result['conflicts'],
        ], 'Schedule conflict analysis completed.');
    }
}
