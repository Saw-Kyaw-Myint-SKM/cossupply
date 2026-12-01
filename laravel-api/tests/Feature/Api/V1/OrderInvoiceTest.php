<?php

namespace Tests\Feature\Api\V1;

use App\Enums\OrderStatus;
use App\Models\Admin;
use App\Models\CashPayment;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\Order;
use App\Models\OrderInvoice;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Setting;
use App\Models\Supplier;
use Database\Seeders\SettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OrderInvoiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
    }

    /**
     * @return array{0: Admin, 1: string}
     */
    private function authenticateAdmin(): array
    {
        $admin = Admin::factory()->create();
        $token = $admin->createToken('admin-token', ['admin'])->plainTextToken;

        return [$admin, $token];
    }

    /**
     * An order with one item, delivery and COD payment.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function orderScenario(array $attributes = []): Order
    {
        $supplier = Supplier::factory()->create();
        $product = Product::factory()->for($supplier)->create();

        $order = Order::factory()
            ->priced(20000, 0, 500, 5)
            ->create($attributes);

        OrderItem::factory()
            ->forOrder($order)
            ->create([
                'product_id' => $product->id,
                'supplier_id' => $supplier->id,
                'product_name_snapshot' => 'Plastic Chair',
                'quantity' => 2,
                'unit_price' => 10000,
                'discount' => 0,
                'line_total' => 20000,
            ]);

        $delivery = Delivery::factory()->forOrder($order)->create([
            'supplier_id' => $supplier->id,
            'delivery_fee' => 500,
        ]);

        CashPayment::factory()
            ->forOrder($order)
            ->forDelivery($delivery)
            ->create();

        return $order;
    }

    public function test_supplier_confirmation_issues_one_invoice_and_emails_it(): void
    {
        [, $token] = $this->authenticateAdmin();
        $order = $this->orderScenario();

        $expectedNumber = sprintf('INV-%s-%s', now()->year, str_pad((string) $order->id, 6, '0', STR_PAD_LEFT));

        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/supplier-confirmation", [
                'result' => 'CONFIRMED',
            ])
            ->assertOk()
            ->assertJsonPath('data.order.invoice.invoice_number', $expectedNumber)
            ->assertJsonPath('data.order.invoice.status', 'ISSUED')
            ->assertJsonPath('data.order.invoice.total_amount', 21500);

        $this->assertDatabaseCount('order_invoices', 1);

        $invoice = OrderInvoice::query()->where('order_id', $order->id)->firstOrFail();
        $this->assertNotNull($invoice->file_path);
        Storage::disk('local')->assertExists($invoice->file_path);

        $this->assertDatabaseHas('email_logs', [
            'email_type' => 'ORDER_CONFIRMED',
            'related_id' => $order->id,
            'status' => 'SENT',
        ]);

        // A second confirmation is rejected and does not issue another invoice.
        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/supplier-confirmation", [
                'result' => 'CONFIRMED',
            ])
            ->assertStatus(422);

        $this->assertDatabaseCount('order_invoices', 1);
    }

    public function test_invoice_is_not_available_before_supplier_confirmation(): void
    {
        [, $token] = $this->authenticateAdmin();
        $order = $this->orderScenario();

        $this->withToken($token)
            ->getJson("/api/v1/admin/orders/{$order->id}/invoice/download")
            ->assertNotFound();
    }

    public function test_cancelling_an_order_voids_the_invoice_but_keeps_it_downloadable(): void
    {
        [, $token] = $this->authenticateAdmin();
        $order = $this->orderScenario();

        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/supplier-confirmation", [
                'result' => 'CONFIRMED',
            ])
            ->assertOk();

        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/cancel", [
                'note' => 'Customer requested cancellation.',
            ])
            ->assertOk()
            ->assertJsonPath('data.order.order_status', 'CANCELLED')
            ->assertJsonPath('data.order.invoice.status', 'VOID');

        $invoice = OrderInvoice::query()->where('order_id', $order->id)->firstOrFail();
        $this->assertSame('VOID', $invoice->status->value);
        $this->assertNotNull($invoice->voided_at);
        $this->assertNotNull($invoice->file_path);

        $this->withToken($token)
            ->get("/api/v1/admin/orders/{$order->id}/invoice/download")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');
    }

    public function test_customer_can_only_download_their_own_invoice(): void
    {
        [, $token] = $this->authenticateAdmin();
        $order = $this->orderScenario();

        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/supplier-confirmation", [
                'result' => 'CONFIRMED',
            ])
            ->assertOk();

        $owner = Customer::query()->findOrFail($order->customer_id);
        $ownerToken = $owner->createToken('customer-token', ['customer'])->plainTextToken;

        $this->withToken($ownerToken)
            ->get("/api/v1/customer/orders/{$order->id}/invoice/download")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');

        $other = Customer::factory()->create();
        $otherToken = $other->createToken('customer-token', ['customer'])->plainTextToken;

        $this->withToken($otherToken)
            ->getJson("/api/v1/customer/orders/{$order->id}/invoice/download")
            ->assertNotFound();
    }

    public function test_admin_can_generate_an_invoice_for_an_already_confirmed_order(): void
    {
        [, $token] = $this->authenticateAdmin();
        $order = $this->orderScenario([
            'order_status' => OrderStatus::PREPARING->value,
        ]);

        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/invoice")
            ->assertOk()
            ->assertJsonPath('data.order.invoice.status', 'ISSUED');

        $this->assertDatabaseCount('order_invoices', 1);
    }

    public function test_backfill_issues_invoices_for_confirmed_orders_only(): void
    {
        $confirmed = $this->orderScenario([
            'order_status' => OrderStatus::PREPARING->value,
        ]);
        $waiting = $this->orderScenario();

        $this->artisan('invoices:backfill')->assertSuccessful();

        $this->assertDatabaseHas('order_invoices', ['order_id' => $confirmed->id]);
        $this->assertDatabaseMissing('order_invoices', ['order_id' => $waiting->id]);
    }

    public function test_invoice_number_uses_the_configured_prefix(): void
    {
        [, $token] = $this->authenticateAdmin();
        $order = $this->orderScenario([
            'order_status' => OrderStatus::PREPARING->value,
        ]);

        $this->seed(SettingSeeder::class);

        Setting::query()->where('key', 'invoice_number_prefix')->update(['value' => 'BILL']);

        $this->withToken($token)
            ->postJson("/api/v1/admin/orders/{$order->id}/invoice")
            ->assertOk();

        $invoice = OrderInvoice::query()->where('order_id', $order->id)->firstOrFail();
        $this->assertStringStartsWith('BILL-', $invoice->invoice_number);
    }
}
