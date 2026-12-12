<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1;

use Tests\TestCase;

final class HealthEndpointTest extends TestCase
{
    public function test_health_endpoint_returns_standard_v1_envelope(): void
    {
        $response = $this->withHeaders([
            'X-Request-ID' => 'req-phase1-check',
        ])->getJson('/api/v1/health');

        $response
            ->assertOk()
            ->assertHeader('X-Request-ID', 'req-phase1-check')
            ->assertJson([
                'success' => true,
                'message' => 'UniChat API v1 is healthy.',
                'data' => [
                    'service' => 'unichat-backend',
                    'status' => 'ok',
                    'api_version' => 'v1',
                    'storage_timezone' => 'UTC',
                    'default_display_timezone' => 'Asia/Dhaka',
                    'modules_registered' => 14,
                ],
                'meta' => [
                    'request_id' => 'req-phase1-check',
                    'api_version' => 'v1',
                    'university_id' => null,
                ],
            ]);

        $timestamp = $response->json('meta.timestamp_utc');
        $this->assertIsString($timestamp);
        $this->assertStringEndsWith('Z', $timestamp);
    }

    public function test_unknown_api_v1_route_returns_standard_error_envelope(): void
    {
        $response = $this->getJson('/api/v1/non-existent-endpoint');

        $response
            ->assertNotFound()
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'RESOURCE_NOT_FOUND',
                ],
                'meta' => [
                    'api_version' => 'v1',
                ],
            ]);
    }
}
