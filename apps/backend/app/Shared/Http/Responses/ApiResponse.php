<?php

declare(strict_types=1);

namespace App\Shared\Http\Responses;

use App\Shared\Context\UniversityContext;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

final class ApiResponse
{
    /**
     * @param  array<string, mixed>  $extraMeta
     */
    public static function success(
        mixed $data = null,
        string $message = 'Request completed successfully.',
        int $status = 200,
        array $extraMeta = [],
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
            'meta' => self::meta($extraMeta),
        ], $status);
    }

    public static function created(mixed $data = null, string $message = 'Resource created successfully.'): JsonResponse
    {
        return self::success($data, $message, 201);
    }

    /**
     * @param  LengthAwarePaginator<int, mixed>  $paginator
     * @param  array<int, mixed>|null  $items
     */
    public static function paginatedOffset(
        LengthAwarePaginator $paginator,
        ?array $items = null,
        string $message = 'Resources retrieved successfully.',
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $items ?? $paginator->items(),
            'pagination' => [
                'type' => 'offset',
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'has_more' => $paginator->hasMorePages(),
            ],
            'meta' => self::meta(),
        ], 200);
    }

    /**
     * @param  CursorPaginator<int, mixed>  $paginator
     * @param  array<int, mixed>|null  $items
     */
    public static function paginatedCursor(
        CursorPaginator $paginator,
        ?array $items = null,
        string $message = 'Resources retrieved successfully.',
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $items ?? $paginator->items(),
            'pagination' => [
                'type' => 'cursor',
                'per_page' => $paginator->perPage(),
                'next_cursor' => $paginator->nextCursor()?->encode(),
                'prev_cursor' => $paginator->previousCursor()?->encode(),
                'has_more' => $paginator->hasMorePages(),
            ],
            'meta' => self::meta(),
        ], 200);
    }

    /**
     * @param  array<string, array<int, string>>|null  $fields
     */
    public static function error(
        string $code,
        string $message,
        int $status = 400,
        ?array $fields = null,
    ): JsonResponse {
        $error = [
            'code' => $code,
            'message' => $message,
        ];

        if ($fields !== null) {
            $error['fields'] = $fields;
        }

        return response()->json([
            'success' => false,
            'error' => $error,
            'meta' => self::meta(),
        ], $status);
    }

    /**
     * @param  array<string, mixed>  $extraMeta
     * @return array<string, mixed>
     */
    private static function meta(array $extraMeta = []): array
    {
        $request = request();
        $requestId = $request?->attributes->get('request_id');
        if (! is_string($requestId) || $requestId === '') {
            $requestId = (string) Str::uuid();
        }

        /** @var UniversityContext $context */
        $context = app(UniversityContext::class);

        return array_merge([
            'request_id' => $requestId,
            'timestamp_utc' => now()->utc()->toIso8601ZuluString(),
            'api_version' => (string) config('unichat.api_version', 'v1'),
            'university_id' => $context->universityId(),
        ], $extraMeta);
    }
}
