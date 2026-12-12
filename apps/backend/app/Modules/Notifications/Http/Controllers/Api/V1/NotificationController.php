<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Models\NotificationDeliveryLog;
use App\Modules\Notifications\Models\NotificationPreference;
use App\Modules\Notifications\Models\UserNotification;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $userId = (string) $request->user()?->id;
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);

        $query = UserNotification::query()
            ->where('user_id', $userId)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $universityId = $request->input('university_id') ?? $request->header((string) config('unichat.headers.university_context', 'X-University-ID'));
        if (is_string($universityId) && trim($universityId) !== '') {
            $trimmed = trim($universityId);
            $query->where(static fn ($q) => $q->whereNull('university_id')->orWhere('university_id', $trimmed));
        }

        if ($request->filled('category')) {
            $query->where('category', (string) $request->input('category'));
        }

        if ($request->filled('type')) {
            $query->where('notification_type', (string) $request->input('type'));
        }

        if ($request->boolean('unread_only', false)) {
            $query->whereNull('read_at');
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Notifications retrieved successfully.');
    }

    public function unreadCount(Request $request): JsonResponse
    {
        $userId = (string) $request->user()?->id;

        $baseQuery = UserNotification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at');

        $universityId = $request->input('university_id') ?? $request->header((string) config('unichat.headers.university_context', 'X-University-ID'));
        if (is_string($universityId) && trim($universityId) !== '') {
            $trimmed = trim($universityId);
            $baseQuery->where(static fn ($q) => $q->whereNull('university_id')->orWhere('university_id', $trimmed));
        }

        $byCategory = (clone $baseQuery)
            ->selectRaw('category, COUNT(*) as cnt')
            ->groupBy('category')
            ->pluck('cnt', 'category')
            ->map(static fn ($v): int => (int) $v)
            ->all();

        return ApiResponse::success([
            'total_unread' => array_sum($byCategory),
            'by_category' => $byCategory,
        ], 'Unread notification count retrieved successfully.');
    }

    public function markRead(Request $request, string $notificationId): JsonResponse
    {
        $notification = UserNotification::query()
            ->where('user_id', (string) $request->user()?->id)
            ->find($notificationId);

        if ($notification === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Notification not found.', 404);
        }

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()->utc()]);
        }

        return ApiResponse::success([
            'id' => $notification->id,
            'read_at' => $notification->read_at?->utc()->toIso8601ZuluString(),
        ], 'Notification marked as read.');
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'category' => ['nullable', 'string', Rule::in(NotificationType::categories())],
            'university_id' => ['nullable', 'string'],
        ]);

        $query = UserNotification::query()
            ->where('user_id', (string) $request->user()?->id)
            ->whereNull('read_at');

        if (! empty($validated['category'])) {
            $query->where('category', (string) $validated['category']);
        }

        if (! empty($validated['university_id'])) {
            $query->where('university_id', (string) $validated['university_id']);
        }

        $updatedCount = $query->update(['read_at' => now()->utc()]);

        return ApiResponse::success([
            'marked_read_count' => $updatedCount,
        ], 'Notifications marked as read.');
    }

    public function getPreferences(Request $request): JsonResponse
    {
        $userId = (string) $request->user()?->id;
        $universityHeader = $request->header((string) config('unichat.headers.university_context', 'X-University-ID'));
        $scopeKey = is_string($universityHeader) && trim($universityHeader) !== '' ? trim($universityHeader) : 'global';

        $stored = NotificationPreference::query()
            ->where('user_id', $userId)
            ->where('scope_key', $scopeKey)
            ->get()
            ->keyBy('category');

        $preferences = array_map(static function (string $category) use ($stored, $scopeKey): array {
            $pref = $stored->get($category);

            return [
                'scope_key' => $scopeKey,
                'category' => $category,
                'in_app_enabled' => $pref?->in_app_enabled ?? true,
                'push_enabled' => $pref?->push_enabled ?? true,
                'email_enabled' => $pref?->email_enabled ?? false,
                'quiet_hours_start' => $pref?->quiet_hours_start,
                'quiet_hours_end' => $pref?->quiet_hours_end,
            ];
        }, NotificationType::categories());

        return ApiResponse::success($preferences, 'Notification preferences retrieved successfully.');
    }

    public function updatePreferences(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'university_id' => ['nullable', 'string', 'exists:universities,id'],
            'preferences' => ['required', 'array', 'min:1'],
            'preferences.*.category' => ['required', 'string', Rule::in(NotificationType::categories())],
            'preferences.*.in_app_enabled' => ['required', 'boolean'],
            'preferences.*.push_enabled' => ['required', 'boolean'],
            'preferences.*.email_enabled' => ['required', 'boolean'],
            'preferences.*.quiet_hours_start' => ['nullable', 'date_format:H:i'],
            'preferences.*.quiet_hours_end' => ['nullable', 'date_format:H:i'],
        ]);

        $userId = (string) $request->user()?->id;
        $universityId = $validated['university_id']
            ?? (is_string($request->header('X-University-ID')) && trim((string) $request->header('X-University-ID')) !== ''
                ? trim((string) $request->header('X-University-ID'))
                : null);
        $scopeKey = $universityId ?? 'global';

        $saved = DB::transaction(function () use ($validated, $userId, $universityId, $scopeKey): array {
            $results = [];

            foreach ($validated['preferences'] as $item) {
                $pref = NotificationPreference::query()->updateOrCreate(
                    [
                        'user_id' => $userId,
                        'scope_key' => $scopeKey,
                        'category' => $item['category'],
                    ],
                    [
                        'university_id' => $universityId,
                        'in_app_enabled' => (bool) $item['in_app_enabled'],
                        'push_enabled' => (bool) $item['push_enabled'],
                        'email_enabled' => (bool) $item['email_enabled'],
                        'quiet_hours_start' => $item['quiet_hours_start'] ?? null,
                        'quiet_hours_end' => $item['quiet_hours_end'] ?? null,
                    ],
                );

                $results[] = $pref;
            }

            return $results;
        });

        return ApiResponse::success($saved, 'Notification preferences updated successfully.');
    }

    public function deliveryHistory(Request $request): JsonResponse
    {
        $perPage = min(max(1, (int) $request->integer('per_page', 25)), 100);
        $query = NotificationDeliveryLog::query()
            ->where('user_id', (string) $request->user()?->id)
            ->latest('created_at');

        if ($request->filled('channel')) {
            $query->where('channel', (string) $request->input('channel'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        return ApiResponse::paginatedOffset($query->paginate($perPage), null, 'Notification delivery history retrieved successfully.');
    }
}
