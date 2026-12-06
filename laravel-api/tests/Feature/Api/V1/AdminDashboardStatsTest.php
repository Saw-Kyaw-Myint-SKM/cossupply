<?php

namespace Tests\Feature\Api\V1;

use App\Models\Admin;
use App\Models\Customer;
use App\Models\Order;
use App\Models\QuotationRequest;
use App\Models\Setting;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminDashboardStatsTest extends TestCase
{
    use RefreshDatabase;

    private function actingAsAdmin(): Admin
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        return $admin;
    }

    private function configureTimezone(string $timezone): void
    {
        Setting::factory()->create([
            'key' => 'timezone',
            'value' => $timezone,
            'value_type' => 'string',
            'group_name' => 'localization',
        ]);
    }

    public function test_guest_and_customer_cannot_view_dashboard_stats(): void
    {
        $this->getJson('/api/v1/admin/dashboard/stats')->assertUnauthorized();
        $this->getJson('/api/v1/admin/dashboard/counters')->assertUnauthorized();

        $customer = Customer::factory()->create(['status' => 'active']);
        $token = $customer->createToken('customer-token', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/admin/dashboard/stats')
            ->assertForbidden();

        $this->withToken($token)
            ->getJson('/api/v1/admin/dashboard/counters')
            ->assertForbidden();
    }

    public function test_today_counters_count_new_orders_in_the_configured_timezone(): void
    {
        $this->actingAsAdmin();
        $this->configureTimezone('Asia/Yangon');
        $this->travelTo(CarbonImmutable::parse('2026-12-06 10:00:00', 'Asia/Yangon'));

        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 18:30:00', 'UTC'),
        ]);
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 17:00:00', 'UTC'),
        ]);

        $this->getJson('/api/v1/admin/dashboard/counters')
            ->assertOk()
            ->assertJsonPath('data.date', '2026-12-06')
            ->assertJsonPath('data.timezone', 'Asia/Yangon')
            ->assertJsonPath('data.orders', 1);
    }

    public function test_today_counters_count_new_quotation_requests(): void
    {
        $this->actingAsAdmin();
        $this->configureTimezone('Asia/Yangon');
        $this->travelTo(CarbonImmutable::parse('2026-12-06 10:00:00', 'Asia/Yangon'));

        // 01:00 on 6 Dec and 23:30 on 5 Dec in Yangon, stored as UTC.
        QuotationRequest::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 18:30:00', 'UTC'),
        ]);
        QuotationRequest::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 17:00:00', 'UTC'),
        ]);

        $this->getJson('/api/v1/admin/dashboard/counters')
            ->assertOk()
            ->assertJsonPath('data.date', '2026-12-06')
            ->assertJsonPath('data.quotation_requests', 1);
    }

    public function test_defaults_to_today_in_the_configured_timezone_with_hourly_buckets(): void
    {
        $this->actingAsAdmin();
        $this->configureTimezone('Asia/Yangon');
        $this->travelTo(CarbonImmutable::parse('2026-12-06 10:00:00', 'Asia/Yangon'));

        // 01:00 on 6 Dec in Yangon, even though the stored UTC date is 5 Dec.
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 18:30:00', 'UTC'),
        ]);

        // 23:30 on 5 Dec in Yangon, outside today's range.
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 17:00:00', 'UTC'),
        ]);

        $response = $this->getJson('/api/v1/admin/dashboard/stats');

        $response->assertOk()
            ->assertJsonPath('data.range.from', '2026-12-06')
            ->assertJsonPath('data.range.to', '2026-12-06')
            ->assertJsonPath('data.range.timezone', 'Asia/Yangon')
            ->assertJsonPath('data.range.granularity', 'hour')
            ->assertJsonPath('data.range.bucket_count', 24)
            ->assertJsonPath('data.totals.orders', 1)
            ->assertJsonCount(24, 'data.series')
            ->assertJsonPath('data.series.0.hour', 0)
            ->assertJsonPath('data.series.1.hour', 1)
            ->assertJsonPath('data.series.1.orders', 1)
            ->assertJsonPath('data.series.23.hour', 23)
            ->assertJsonPath('data.series.23.orders', 0);
    }

    public function test_configured_timezone_controls_day_boundaries(): void
    {
        $this->actingAsAdmin();
        $this->configureTimezone('UTC');
        $this->travelTo(CarbonImmutable::parse('2026-12-06 10:00:00', 'UTC'));

        // 18:30 UTC is still 5 Dec in the configured UTC timezone.
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-05 18:30:00', 'UTC'),
        ]);

        $this->getJson('/api/v1/admin/dashboard/stats?from=2026-12-05&to=2026-12-05')
            ->assertOk()
            ->assertJsonPath('data.totals.orders', 1)
            ->assertJsonPath('data.series.18.hour', 18)
            ->assertJsonPath('data.series.18.orders', 1);

        $this->getJson('/api/v1/admin/dashboard/stats?from=2026-12-06&to=2026-12-06')
            ->assertOk()
            ->assertJsonPath('data.totals.orders', 0);
    }

    public function test_daily_range_counts_orders_by_creation_day(): void
    {
        $this->actingAsAdmin();
        $this->configureTimezone('Asia/Yangon');
        $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00:00', 'Asia/Yangon'));

        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-01 10:00:00', 'Asia/Yangon'),
        ]);
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-02 10:00:00', 'Asia/Yangon'),
        ]);
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-02 16:00:00', 'Asia/Yangon'),
        ]);
        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-04 10:00:00', 'Asia/Yangon'),
        ]);

        $response = $this->getJson(
            '/api/v1/admin/dashboard/stats?from=2026-12-01&to=2026-12-03',
        );

        $response->assertOk()
            ->assertJsonPath('data.range.granularity', 'day')
            ->assertJsonPath('data.range.bucket_count', 3)
            ->assertJsonPath('data.totals.orders', 3)
            ->assertJsonCount(3, 'data.series')
            ->assertJsonPath('data.series.0.date', '2026-12-01')
            ->assertJsonPath('data.series.0.orders', 1)
            ->assertJsonPath('data.series.1.date', '2026-12-02')
            ->assertJsonPath('data.series.1.orders', 2)
            ->assertJsonPath('data.series.2.date', '2026-12-03')
            ->assertJsonPath('data.series.2.orders', 0);
    }

    public function test_daily_range_counts_requests_and_distinct_customers(): void
    {
        $this->actingAsAdmin();
        $this->configureTimezone('Asia/Yangon');
        $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00:00', 'Asia/Yangon'));

        $customerA = Customer::factory()->create();
        $customerB = Customer::factory()->create();

        QuotationRequest::factory()->create([
            'customer_id' => $customerA->id,
            'created_at' => CarbonImmutable::parse('2026-12-01 10:00:00', 'Asia/Yangon'),
        ]);
        QuotationRequest::factory()->create([
            'customer_id' => $customerA->id,
            'created_at' => CarbonImmutable::parse('2026-12-02 10:00:00', 'Asia/Yangon'),
        ]);
        QuotationRequest::factory()->create([
            'customer_id' => $customerB->id,
            'created_at' => CarbonImmutable::parse('2026-12-02 15:00:00', 'Asia/Yangon'),
        ]);
        QuotationRequest::factory()->create([
            'customer_id' => $customerB->id,
            'created_at' => CarbonImmutable::parse('2026-12-05 10:00:00', 'Asia/Yangon'),
        ]);

        $response = $this->getJson(
            '/api/v1/admin/dashboard/stats?from=2026-12-01&to=2026-12-03',
        );

        $response->assertOk()
            ->assertJsonPath('data.totals.quotation_requests', 3)
            ->assertJsonPath('data.totals.requesting_customers', 2)
            ->assertJsonPath('data.series.0.requesting_customers', 1)
            ->assertJsonPath('data.series.1.requesting_customers', 2)
            ->assertJsonPath('data.series.2.requesting_customers', 0);

        // The distinct range total is smaller than the sum of daily distinct
        // counts because customer A requested on two different days.
        $dailyCustomers = array_sum(array_column($response->json('data.series'), 'requesting_customers'));
        $this->assertSame(3, $dailyCustomers);
    }

    public function test_partial_range_uses_the_supplied_date_for_both_ends(): void
    {
        $this->actingAsAdmin();
        $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00:00', 'Asia/Yangon'));

        Order::factory()->create([
            'created_at' => CarbonImmutable::parse('2026-12-06 10:00:00', 'Asia/Yangon'),
        ]);

        $this->getJson('/api/v1/admin/dashboard/stats?from=2026-12-06')
            ->assertOk()
            ->assertJsonPath('data.range.from', '2026-12-06')
            ->assertJsonPath('data.range.to', '2026-12-06')
            ->assertJsonPath('data.totals.orders', 1);

        $this->getJson('/api/v1/admin/dashboard/stats?to=2026-12-06')
            ->assertOk()
            ->assertJsonPath('data.range.from', '2026-12-06')
            ->assertJsonPath('data.range.to', '2026-12-06')
            ->assertJsonPath('data.totals.orders', 1);
    }

    public function test_invalid_or_too_large_ranges_are_rejected(): void
    {
        $this->actingAsAdmin();

        $this->getJson('/api/v1/admin/dashboard/stats?from=2026-12-10&to=2026-12-01')
            ->assertStatus(422);

        $this->getJson('/api/v1/admin/dashboard/stats?from=2026-13-01')
            ->assertStatus(422);

        $response = $this->getJson(
            '/api/v1/admin/dashboard/stats?from=2025-01-01&to=2026-12-31',
        );

        $response->assertStatus(422)
            ->assertJsonPath('message', 'The date range cannot exceed 366 days.');
    }
}
