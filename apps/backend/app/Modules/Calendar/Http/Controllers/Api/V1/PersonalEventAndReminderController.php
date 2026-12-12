<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Models\CalendarReminderPreference;
use App\Modules\Calendar\Models\PersonalEvent;
use App\Modules\Calendar\Models\Reminder;
use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Services\NoticeReminderScheduler;
use App\Shared\Context\UniversityContext;
use App\Shared\Http\Responses\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class PersonalEventAndReminderController extends Controller
{
    public function indexPersonalEvents(Request $request, UniversityContext $context): JsonResponse
    {
        $userId = (string) $request->user()?->id;
        $universityId = $context->universityId();

        $events = PersonalEvent::query()
            ->where('user_id', $userId)
            ->where(static function ($q) use ($universityId): void {
                $q->whereNull('university_id')->orWhere('university_id', $universityId);
            })
            ->orderBy('starts_at')
            ->get();

        return ApiResponse::success($events, 'Personal events retrieved successfully.');
    }

    public function storePersonalEvent(Request $request, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'min:2', 'max:240'],
            'description' => ['nullable', 'string', 'max:5000'],
            'category' => ['nullable', 'string', 'in:study,personal,deadline,meeting'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'is_all_day' => ['nullable', 'boolean'],
            'color_hex' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'is_saved' => ['nullable', 'boolean'],
            'reminder_offset_minutes' => ['nullable', 'integer', 'min:0', 'max:43200'],
            'reminder_channel' => ['nullable', 'string', 'in:push,in_app,email'],
        ]);

        $userId = (string) $request->user()?->id;
        $universityId = $context->universityId();

        $result = DB::transaction(function () use ($validated, $userId, $universityId): array {
            $startsUtc = Carbon::parse((string) $validated['starts_at'])->utc();
            $endsUtc = isset($validated['ends_at']) ? Carbon::parse((string) $validated['ends_at'])->utc() : null;

            $event = PersonalEvent::create([
                'user_id' => $userId,
                'university_id' => $universityId,
                'title' => trim((string) $validated['title']),
                'description' => $validated['description'] ?? null,
                'category' => (string) ($validated['category'] ?? 'personal'),
                'starts_at' => $startsUtc,
                'ends_at' => $endsUtc,
                'is_all_day' => (bool) ($validated['is_all_day'] ?? false),
                'color_hex' => $validated['color_hex'] ?? '#1D4ED8',
                'is_saved' => (bool) ($validated['is_saved'] ?? false),
                'saved_at' => ($validated['is_saved'] ?? false) ? now()->utc() : null,
            ]);

            $reminder = null;
            if (array_key_exists('reminder_offset_minutes', $validated) && $validated['reminder_offset_minutes'] !== null) {
                $offset = (int) $validated['reminder_offset_minutes'];
                $remindAt = $startsUtc->copy()->subMinutes($offset);
                $reminder = Reminder::create([
                    'user_id' => $userId,
                    'university_id' => $universityId,
                    'remindable_type' => 'personal_event',
                    'remindable_id' => $event->id,
                    'remind_at' => $remindAt,
                    'offset_minutes' => $offset,
                    'channel' => (string) ($validated['reminder_channel'] ?? 'push'),
                    'status' => 'pending',
                    'dedupe_key' => "personal:{$event->id}:user:{$userId}:offset:{$offset}:".Str::random(6),
                ]);
            }

            return ['event' => $event, 'reminder' => $reminder];
        });

        return ApiResponse::created($result, 'Personal event created successfully.');
    }

    public function updatePersonalEvent(Request $request, string $eventId): JsonResponse
    {
        $event = PersonalEvent::query()
            ->where('user_id', (string) $request->user()?->id)
            ->find($eventId);

        if ($event === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Personal event not found.', 404);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'min:2', 'max:240'],
            'description' => ['nullable', 'string', 'max:5000'],
            'category' => ['sometimes', 'string', 'in:study,personal,deadline,meeting'],
            'starts_at' => ['sometimes', 'date'],
            'ends_at' => ['nullable', 'date'],
            'is_all_day' => ['sometimes', 'boolean'],
            'color_hex' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'is_completed' => ['sometimes', 'boolean'],
            'is_saved' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('starts_at', $validated)) {
            $validated['starts_at'] = Carbon::parse((string) $validated['starts_at'])->utc();
        }
        if (array_key_exists('ends_at', $validated) && $validated['ends_at'] !== null) {
            $validated['ends_at'] = Carbon::parse((string) $validated['ends_at'])->utc();
        }
        if (array_key_exists('is_completed', $validated)) {
            $validated['completed_at'] = $validated['is_completed'] ? now()->utc() : null;
        }
        if (array_key_exists('is_saved', $validated)) {
            $validated['saved_at'] = $validated['is_saved'] ? now()->utc() : null;
        }

        $event->update($validated);

        return ApiResponse::success($event->fresh(), 'Personal event updated successfully.');
    }

    public function destroyPersonalEvent(Request $request, string $eventId): JsonResponse
    {
        $event = PersonalEvent::query()
            ->where('user_id', (string) $request->user()?->id)
            ->find($eventId);

        if ($event === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Personal event not found.', 404);
        }

        DB::transaction(function () use ($event): void {
            $event->delete();

            Reminder::query()
                ->where('remindable_type', 'personal_event')
                ->where('remindable_id', $event->id)
                ->where('status', 'pending')
                ->update(['status' => 'cancelled']);
        });

        return ApiResponse::success(null, 'Personal event deleted successfully.');
    }

    public function indexReminders(Request $request, UniversityContext $context): JsonResponse
    {
        $query = Reminder::query()
            ->where('user_id', (string) $request->user()?->id)
            ->orderBy('remind_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        if ($context->hasUniversity()) {
            $univId = $context->universityId();
            $query->where(static fn ($q) => $q->whereNull('university_id')->orWhere('university_id', $univId));
        }

        return ApiResponse::success($query->get(), 'Reminders retrieved successfully.');
    }

    public function storeReminder(Request $request, UniversityContext $context): JsonResponse
    {
        $validated = $request->validate([
            'remindable_type' => ['required', 'string', 'in:academic_calendar_event,personal_event,academic_notice'],
            'remindable_id' => ['required', 'string'],
            'remind_at' => ['nullable', 'date'],
            'offset_minutes' => ['nullable', 'integer', 'min:0', 'max:43200'],
            'channel' => ['nullable', 'string', 'in:push,in_app,email'],
        ]);

        $userId = (string) $request->user()?->id;
        $universityId = $context->requireUniversityId();
        $type = (string) $validated['remindable_type'];
        $id = (string) $validated['remindable_id'];

        $targetTime = $this->resolveRemindableTime($type, $id, $userId, $universityId);
        if ($targetTime === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Target event or notice not found.', 404);
        }

        $offset = isset($validated['offset_minutes']) ? (int) $validated['offset_minutes'] : null;
        $remindAtUtc = ! empty($validated['remind_at'])
            ? Carbon::parse((string) $validated['remind_at'])->utc()
            : $targetTime->copy()->subMinutes($offset ?? 30);

        $dedupeKey = sprintf('custom:%s:%s:user:%s:ts:%d', $type, $id, $userId, $remindAtUtc->timestamp);

        $reminder = Reminder::query()->firstOrCreate(
            ['dedupe_key' => $dedupeKey],
            [
                'user_id' => $userId,
                'university_id' => $universityId,
                'remindable_type' => $type,
                'remindable_id' => $id,
                'remind_at' => $remindAtUtc,
                'offset_minutes' => $offset,
                'channel' => (string) ($validated['channel'] ?? 'push'),
                'status' => 'pending',
            ],
        );

        return ApiResponse::created($reminder, 'Custom reminder scheduled successfully.');
    }

    public function updateReminder(Request $request, string $reminderId): JsonResponse
    {
        $reminder = Reminder::query()
            ->where('user_id', (string) $request->user()?->id)
            ->find($reminderId);

        if ($reminder === null) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Reminder not found.', 404);
        }

        $validated = $request->validate([
            'remind_at' => ['sometimes', 'date'],
            'channel' => ['sometimes', 'string', 'in:push,in_app,email'],
            'status' => ['sometimes', 'string', 'in:pending,cancelled'],
        ]);

        if (array_key_exists('remind_at', $validated)) {
            $validated['remind_at'] = Carbon::parse((string) $validated['remind_at'])->utc();
        }

        $reminder->update($validated);

        return ApiResponse::success($reminder->fresh(), 'Reminder updated successfully.');
    }

    public function destroyReminder(Request $request, string $reminderId): JsonResponse
    {
        $deleted = Reminder::query()
            ->where('user_id', (string) $request->user()?->id)
            ->where('id', $reminderId)
            ->delete();

        if ($deleted === 0) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'Reminder not found.', 404);
        }

        return ApiResponse::success(null, 'Reminder deleted successfully.');
    }

    public function getReminderPreferences(Request $request): JsonResponse
    {
        $pref = CalendarReminderPreference::query()
            ->where('user_id', (string) $request->user()?->id)
            ->first();

        return ApiResponse::success([
            'default_offsets_minutes' => $pref?->default_offsets_minutes ?? NoticeReminderScheduler::REMINDER_OFFSETS_MINUTES,
            'default_channel' => $pref?->default_channel ?? 'push',
            'reminders_enabled' => $pref?->reminders_enabled ?? true,
        ], 'Reminder preferences retrieved successfully.');
    }

    public function updateReminderPreferences(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'default_offsets_minutes' => ['required', 'array', 'min:1', 'max:6'],
            'default_offsets_minutes.*' => ['required', 'integer', 'min:0', 'max:43200'],
            'default_channel' => ['required', 'string', 'in:push,in_app,email'],
            'reminders_enabled' => ['required', 'boolean'],
        ]);

        $offsets = array_values(array_unique(array_map('intval', $validated['default_offsets_minutes'])));
        rsort($offsets);

        $pref = CalendarReminderPreference::query()->updateOrCreate(
            ['user_id' => (string) $request->user()?->id],
            [
                'default_offsets_minutes' => $offsets,
                'default_channel' => (string) $validated['default_channel'],
                'reminders_enabled' => (bool) $validated['reminders_enabled'],
            ],
        );

        return ApiResponse::success([
            'default_offsets_minutes' => $pref->default_offsets_minutes,
            'default_channel' => $pref->default_channel,
            'reminders_enabled' => $pref->reminders_enabled,
        ], 'Reminder preferences updated successfully.');
    }

    private function resolveRemindableTime(string $type, string $id, string $userId, string $universityId): ?Carbon
    {
        if ($type === 'personal_event') {
            $event = PersonalEvent::query()->where('user_id', $userId)->find($id);

            return $event?->starts_at->copy()->utc();
        }

        if ($type === 'academic_calendar_event') {
            $event = AcademicCalendarEvent::query()->where('university_id', $universityId)->find($id);

            return $event?->starts_at->copy()->utc();
        }

        if ($type === 'academic_notice') {
            $notice = AcademicNotice::query()->where('university_id', $universityId)->find($id);

            return ($notice?->deadline_at ?? $notice?->published_at)?->copy()->utc();
        }

        return null;
    }
}
