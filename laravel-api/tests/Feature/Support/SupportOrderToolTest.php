<?php

namespace Tests\Feature\Support;

use App\Ai\Tools\GetMyOrder;
use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Ai\Tools\Request;
use Tests\TestCase;

class SupportOrderToolTest extends TestCase
{
    use RefreshDatabase;

    public function test_order_tool_requires_an_authenticated_customer(): void
    {
        $payload = json_decode(
            (new GetMyOrder(null))->handle(new Request([])),
            true,
        );

        $this->assertSame('unauthenticated', $payload['error']);
    }

    public function test_order_tool_returns_the_owning_customers_order_without_pii(): void
    {
        $customer = Customer::factory()->create();

        $order = Order::factory()->for($customer)->priced(2000)->create([
            'order_number' => 'ORD-2026-000055',
            'customer_name' => 'Private Customer',
            'phone' => '09999999999',
            'delivery_address' => 'Private address',
        ]);

        OrderItem::factory()->forOrder($order)->create([
            'product_name_snapshot' => 'A4 copy paper',
            'quantity' => 2,
            'unit_price' => 1000,
            'line_total' => 2000,
        ]);

        $payload = json_decode(
            (new GetMyOrder($customer))->handle(new Request([
                'order_number' => 'ORD-2026-000055',
            ])),
            true,
        );

        $this->assertSame('ORD-2026-000055', $payload['order_number']);
        $this->assertSame('SUPPLIER_CONFIRMATION_REQUIRED', $payload['order_status']);
        $this->assertSame(2000, $payload['total_amount']);
        $this->assertSame('A4 copy paper', $payload['items'][0]['name']);
        $this->assertArrayNotHasKey('customer_name', $payload);
        $this->assertArrayNotHasKey('phone', $payload);
        $this->assertArrayNotHasKey('delivery_address', $payload);
        $this->assertArrayNotHasKey('email', $payload);
    }

    public function test_order_tool_returns_not_found_for_another_customers_order(): void
    {
        $owner = Customer::factory()->create();
        $other = Customer::factory()->create();

        Order::factory()->for($owner)->create([
            'order_number' => 'ORD-2026-000055',
        ]);

        $payload = json_decode(
            (new GetMyOrder($other))->handle(new Request([
                'order_number' => 'ORD-2026-000055',
            ])),
            true,
        );

        $this->assertSame('not_found', $payload['error']);
    }

    public function test_order_tool_defaults_to_the_latest_order(): void
    {
        $customer = Customer::factory()->create();

        Order::factory()->for($customer)->create(['order_number' => 'ORD-2026-000001']);
        $latest = Order::factory()->for($customer)->create(['order_number' => 'ORD-2026-000002']);

        $payload = json_decode(
            (new GetMyOrder($customer))->handle(new Request([])),
            true,
        );

        $this->assertSame($latest->order_number, $payload['order_number']);
    }
}
