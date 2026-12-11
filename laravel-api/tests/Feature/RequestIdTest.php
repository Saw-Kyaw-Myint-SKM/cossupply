<?php

namespace Tests\Feature;

use Tests\TestCase;

class RequestIdTest extends TestCase
{
    private const UUID_PATTERN = '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/';

    public function test_successful_response_carries_a_generated_request_id(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertOk();
        $this->assertMatchesRegularExpression(
            self::UUID_PATTERN,
            (string) $response->headers->get('X-Request-ID'),
        );
    }

    public function test_safe_client_supplied_request_id_is_reused(): void
    {
        $response = $this->withHeader('X-Request-ID', 'report-12345678')
            ->getJson('/api/v1/health');

        $response->assertHeader('X-Request-ID', 'report-12345678');
    }

    public function test_unsafe_client_supplied_request_id_is_replaced(): void
    {
        $response = $this->withHeader('X-Request-ID', 'bad id with spaces')
            ->getJson('/api/v1/health');

        $this->assertMatchesRegularExpression(
            self::UUID_PATTERN,
            (string) $response->headers->get('X-Request-ID'),
        );
    }

    public function test_error_response_includes_request_id_in_header_and_body(): void
    {
        $response = $this->getJson('/api/v1/does-not-exist');

        $response->assertNotFound();

        $requestId = (string) $response->headers->get('X-Request-ID');

        $this->assertMatchesRegularExpression(self::UUID_PATTERN, $requestId);
        $response->assertJsonPath('request_id', $requestId);
    }
}
