<?php

namespace Tests\Feature\Api\V1;

use App\Models\Admin;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\CustomerAddress;
use App\Models\Order;
use App\Models\Product;
use App\Models\QuotationItem;
use App\Models\QuotationRequest;
use App\Models\Supplier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminQuotationRequestCreationTest extends TestCase
{
    use RefreshDatabase;

    private function actingAsAdmin(): Admin
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        return $admin;
    }

    private function activeCustomer(array $attributes = []): Customer
    {
        return Customer::factory()->create(array_merge(['status' => 'active'], $attributes));
    }

    /**
     * @param  list<array<string, mixed>>  $items
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(Customer $customer, array $items, array $overrides = []): array
    {
        return array_merge([
            'customer_id' => $customer->id,
            'name' => $customer->name,
            'phone' => '09123456789',
            'company_name' => 'Aung Trading Co., Ltd.',
            'email' => 'aung@example.com',
            'city' => 'Yangon',
            'township' => 'Hlaing',
            'delivery_address' => 'No. 123, Main Road, Hlaing Township',
            'landmark' => 'Near Thingaha Hotel',
            'required_delivery_date' => now()->addDays(5)->toDateString(),
            'customer_note' => 'Compiled from the customer Viber list.',
            'items' => $items,
        ], $overrides);
    }

    public function test_guest_and_customer_cannot_create_a_request_for_a_customer(): void
    {
        $this->postJson('/api/v1/admin/quotation-requests', [])->assertUnauthorized();

        $customer = $this->activeCustomer();
        $token = $customer->createToken('customer-token', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/v1/admin/quotation-requests', $this->payload($customer, [
                ['kind' => 'manual', 'product_name' => 'Custom item', 'quantity' => 1],
            ]))
            ->assertForbidden();
    }

    public function test_admin_compiles_a_request_with_catalog_and_manual_lines(): void
    {
        $admin = $this->actingAsAdmin();
        $customer = $this->activeCustomer();
        $supplier = Supplier::factory()->create();
        $product = Product::factory()->for($supplier)->create([
            'name_en' => 'Plastic Chair',
            'name_mm' => 'ပလတ်စတစ် ကုလားထိုင်',
            'sku' => 'CHAIR-001',
            'unit' => 'pcs',
        ]);

        $response = $this->postJson('/api/v1/admin/quotation-requests', $this->payload($customer, [
            ['kind' => 'catalog', 'product_id' => $product->id, 'quantity' => 4],
            [
                'kind' => 'manual',
                'product_name' => 'Custom steel bracket',
                'quantity' => 2,
                'unit' => 'pcs',
                'sku' => 'CUSTOM-BRK',
                'display_price' => 5000,
            ],
        ]));

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.quotation_request.customer_id', $customer->id)
            ->assertJsonPath('data.quotation_request.status', 'NEW')
            ->assertJsonPath('data.quotation_request.source', 'admin')
            ->assertJsonPath('data.quotation_request.can_edit_items', true)
            ->assertJsonPath('data.quotation_request.created_by_admin.id', $admin->id)
            ->assertJsonPath('data.quotation_request.items.0.product_id', $product->id)
            ->assertJsonPath('data.quotation_request.items.0.product_name_snapshot', 'Plastic Chair')
            ->assertJsonPath('data.quotation_request.items.0.sku', 'CHAIR-001')
            ->assertJsonPath('data.quotation_request.items.1.product_id', null)
            ->assertJsonPath('data.quotation_request.items.1.is_manual', true)
            ->assertJsonPath('data.quotation_request.items.1.sku', 'CUSTOM-BRK')
            ->assertJsonPath('data.quotation_request.items.1.unit', 'pcs');

        $request = QuotationRequest::query()->firstOrFail();
        $this->assertSame('admin', $request->source);
        $this->assertSame($admin->id, $request->created_by_admin_id);
        $this->assertSame(2, $request->items()->count());
        $this->assertSame(1, $request->items()->where('is_manual', true)->count());
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'quotation_request.created_for_customer',
            'entity_type' => 'quotation_request',
            'entity_id' => (string) $request->id,
            'admin_id' => $admin->id,
        ]);
    }

    public function test_request_creation_rejects_inactive_customers_and_incomplete_lines(): void
    {
        $this->actingAsAdmin();
        $inactive = Customer::factory()->create(['status' => 'inactive']);

        $this->postJson('/api/v1/admin/quotation-requests', $this->payload($inactive, [
            ['kind' => 'manual', 'product_name' => 'Custom item', 'quantity' => 1],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('customer_id');

        $active = $this->activeCustomer();

        $this->postJson('/api/v1/admin/quotation-requests', $this->payload($active, [
            ['kind' => 'manual', 'quantity' => 1],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.product_id');
    }

    public function test_request_creation_rejects_the_same_catalog_product_twice(): void
    {
        $this->actingAsAdmin();
        $customer = $this->activeCustomer();
        $product = Product::factory()->create();

        $this->postJson('/api/v1/admin/quotation-requests', $this->payload($customer, [
            ['kind' => 'catalog', 'product_id' => $product->id, 'quantity' => 1],
            ['kind' => 'catalog', 'product_id' => $product->id, 'quantity' => 2],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.1.product_id');
    }

    public function test_admin_can_add_edit_and_remove_items_on_an_admin_authored_request(): void
    {
        $admin = $this->actingAsAdmin();
        $customer = $this->activeCustomer();

        $create = $this->postJson('/api/v1/admin/quotation-requests', $this->payload($customer, [
            ['kind' => 'manual', 'product_name' => 'Original line', 'quantity' => 1],
        ]));

        $create->assertCreated();
        $requestId = $create->json('data.quotation_request.id');

        $add = $this->postJson("/api/v1/admin/quotation-requests/{$requestId}/items", [
            'kind' => 'manual',
            'product_name' => 'Extra line',
            'quantity' => 3,
            'unit' => 'box',
            'display_price' => 2500,
        ]);

        $add->assertCreated()
            ->assertJsonPath('data.item.product_name_snapshot', 'Extra line')
            ->assertJsonPath('data.item.quantity', 3)
            ->assertJsonPath('data.item.unit', 'box');

        $itemId = $add->json('data.item.id');

        $this->patchJson("/api/v1/admin/quotation-requests/{$requestId}/items/{$itemId}", [
            'quantity' => 7,
            'product_name' => 'Extra line (updated)',
        ])
            ->assertOk()
            ->assertJsonPath('data.item.quantity', 7)
            ->assertJsonPath('data.item.product_name_snapshot', 'Extra line (updated)');

        $this->deleteJson("/api/v1/admin/quotation-requests/{$requestId}/items/{$itemId}")
            ->assertOk();

        $this->assertDatabaseMissing('quotation_items', ['id' => $itemId]);
        $this->assertSame(1, QuotationItem::query()->where('quotation_request_id', $requestId)->count());

        foreach ([
            'quotation_request.item_added',
            'quotation_request.item_updated',
            'quotation_request.item_removed',
        ] as $action) {
            $this->assertTrue(
                AuditLog::query()
                    ->where('action', $action)
                    ->where('entity_id', (string) $requestId)
                    ->where('admin_id', $admin->id)
                    ->exists(),
                "Expected audit action {$action}",
            );
        }
    }

    public function test_customer_submitted_requests_cannot_have_their_items_edited(): void
    {
        $this->actingAsAdmin();
        $request = QuotationRequest::factory()->create(['source' => 'customer']);

        $this->postJson("/api/v1/admin/quotation-requests/{$request->id}/items", [
            'kind' => 'manual',
            'product_name' => 'Sneaky line',
            'quantity' => 1,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quotation_request');
    }

    public function test_manual_lines_can_be_priced_in_a_version_and_become_order_items(): void
    {
        $this->actingAsAdmin();
        $customer = $this->activeCustomer();

        $create = $this->postJson('/api/v1/admin/quotation-requests', $this->payload($customer, [
            [
                'kind' => 'manual',
                'product_name' => 'Custom steel bracket',
                'quantity' => 3,
                'unit' => 'pcs',
            ],
        ]));

        $create->assertCreated();
        $requestId = $create->json('data.quotation_request.id');

        $version = $this->postJson("/api/v1/admin/quotation-requests/{$requestId}/quotations", [
            'items' => [
                [
                    'product_id' => null,
                    'product_name' => 'Custom steel bracket',
                    'unit' => 'pcs',
                    'quantity' => 3,
                    'unit_price' => 10000,
                    'discount' => 0,
                ],
            ],
            'discount' => 0,
            'delivery_fee' => 500,
            'service_fee_percentage' => 10,
            'payment_terms' => 'Full payment on delivery (COD).',
            'valid_until' => now()->addDays(7)->toDateString(),
        ]);

        $version->assertCreated()
            ->assertJsonPath('data.quotation.subtotal', 30000)
            ->assertJsonPath('data.quotation.service_fee', 3000)
            ->assertJsonPath('data.quotation.total_amount', 33500)
            ->assertJsonPath('data.quotation.items.0.product_id', null)
            ->assertJsonPath('data.quotation.items.0.product_name_snapshot', 'Custom steel bracket')
            ->assertJsonPath('data.quotation.items.0.unit_snapshot', 'pcs');

        $quotationId = $version->json('data.quotation.id');

        $this->postJson("/api/v1/admin/quotations/{$quotationId}/send")->assertOk();

        $token = $customer->createToken('customer-token', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->postJson("/api/v1/customer/quotations/{$quotationId}/accept")
            ->assertOk()
            ->assertJsonPath('data.quotation_request.status', 'ACCEPTED');

        $orderItem = Order::query()->firstOrFail()->items()->firstOrFail();

        $this->assertNull($orderItem->product_id);
        $this->assertSame('Custom steel bracket', $orderItem->product_name_snapshot);
        $this->assertSame('pcs', $orderItem->unit_snapshot);
        $this->assertSame(3, $orderItem->quantity);
    }

    public function test_admin_can_read_a_customer_profile_with_addresses_for_prefill(): void
    {
        $this->actingAsAdmin();
        $customer = $this->activeCustomer();

        CustomerAddress::factory()->create([
            'customer_id' => $customer->id,
            'city' => 'Yangon',
            'township' => 'Hlaing',
            'full_address' => 'No. 5, Main Road',
            'is_default' => true,
        ]);

        $this->getJson("/api/v1/admin/customers/{$customer->id}")
            ->assertOk()
            ->assertJsonPath('data.customer.id', $customer->id)
            ->assertJsonPath('data.customer.addresses.0.city', 'Yangon');
    }
}
