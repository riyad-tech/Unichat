<?php

declare(strict_types=1);

namespace App\Modules\Administration\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Administration\Models\GlobalSetting;
use App\Modules\Administration\Services\PlatformAnalyticsService;
use App\Shared\Http\Responses\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class SuperAdminPlatformController extends Controller
{
    public function analytics(PlatformAnalyticsService $service): JsonResponse
    {
        return ApiResponse::success(
            $service->getOverview(),
            'Platform-wide analytics retrieved successfully.',
        );
    }

    public function listSettings(): JsonResponse
    {
        $settings = GlobalSetting::query()
            ->orderBy('group')
            ->orderBy('key')
            ->get()
            ->map(static fn (GlobalSetting $s): array => [
                'key' => $s->key,
                'group' => $s->group,
                'value' => $s->value_json['value'] ?? null,
                'description' => $s->description,
                'updated_at' => $s->updated_at?->utc()->toIso8601ZuluString(),
            ])
            ->values();

        return ApiResponse::success($settings, 'Global platform settings retrieved successfully.');
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => ['required', 'array', 'min:1'],
            'settings.*.key' => ['required', 'string', 'max:100', 'regex:/^[a-z0-9_.-]+$/'],
            'settings.*.group' => ['nullable', 'string', 'max:60'],
            'settings.*.value' => ['present'],
            'settings.*.description' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $updated = DB::transaction(function () use ($validated, $actor, $request): array {
            $before = [];
            $after = [];

            foreach ($validated['settings'] as $item) {
                $existing = GlobalSetting::query()->where('key', $item['key'])->first();
                $before[$item['key']] = $existing?->value_json['value'] ?? null;

                $setting = GlobalSetting::query()->updateOrCreate(
                    ['key' => $item['key']],
                    [
                        'group' => $item['group'] ?? ($existing?->group ?? 'general'),
                        'value_json' => ['value' => $item['value']],
                        'description' => $item['description'] ?? $existing?->description,
                        'updated_by_user_id' => $actor->id,
                    ],
                );

                $after[$setting->key] = $setting->value_json['value'] ?? null;
            }

            AuditLog::create([
                'actor_user_id' => $actor->id,
                'action' => 'platform.settings.updated',
                'auditable_type' => GlobalSetting::class,
                'before_json' => $before,
                'after_json' => $after,
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'created_at' => now()->utc(),
            ]);

            return $after;
        });

        return ApiResponse::success($updated, 'Global platform settings updated successfully.');
    }
}
