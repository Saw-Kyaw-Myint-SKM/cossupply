<?php

namespace Tests\Feature\Api\V1;

use App\Models\Admin;
use App\Models\Customer;
use App\Models\Product;
use App\Models\QuotationRequest;
use App\Models\QuotationRequestImport;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class QuotationRequestImportTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: Customer, 1: string}
     */
    private function authenticateCustomer(): array
    {
        $customer = Customer::factory()->create();
        $token = $customer->createToken('customer-token', ['customer'])->plainTextToken;

        return [$customer, $token];
    }

    /**
     * @param  list<array<string, mixed>>  $items
     * @param  array<string, mixed>  $import
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $items, array $import, array $overrides = []): array
    {
        return array_merge([
            'items' => $items,
            'import' => $import,
            'name' => 'Aung Aung',
            'phone' => '09123456789',
            'city' => 'Yangon',
            'delivery_address' => 'No. 123, Main Road, Hlaing Township',
        ], $overrides);
    }

    private function importRecord(QuotationRequest $request, array $overrides = []): QuotationRequestImport
    {
        $import = QuotationRequestImport::create(array_merge([
            'quotation_request_id' => $request->id,
            'file_name' => 'requirements.xlsx',
            'file_type' => 'xlsx',
            'parsed_row_count' => 2,
            'accepted_row_count' => 1,
            'skipped_row_count' => 1,
        ], $overrides));

        $import->rows()->createMany([
            [
                'row_number' => 2,
                'product_name' => 'Cement',
                'quantity' => 20,
                'unit' => 'bag',
                'status' => 'accepted',
                'error_message' => null,
            ],
            [
                'row_number' => 3,
                'product_name' => null,
                'quantity' => null,
                'unit' => null,
                'status' => 'skipped',
                'error_message' => 'Item name is required.',
            ],
        ]);

        return $import;
    }

    public function test_customer_can_submit_an_excel_import_with_accepted_and_skipped_rows(): void
    {
        [$customer, $token] = $this->authenticateCustomer();

        $response = $this->withToken($token)->postJson('/api/v1/customer/quotation-requests', $this->payload(
            [
                ['product_name' => 'Cement', 'quantity' => 50, 'unit' => 'bag'],
            ],
            [
                'file_name' => 'requirements.xlsx',
                'file_type' => 'xlsx',
                'rows' => [
                    ['row_number' => 2, 'product_name' => 'Cement', 'quantity' => 50, 'unit' => 'bag'],
                    ['row_number' => 3, 'product_name' => null, 'quantity' => null, 'unit' => null],
                    ['row_number' => 4, 'product_name' => 'Steel', 'quantity' => 0, 'unit' => 'pcs'],
                ],
            ],
        ));

        $response->assertCreated()
            ->assertJsonPath('data.quotation_request.items.0.product_name_snapshot', 'Cement')
            ->assertJsonPath('data.quotation_request.items.0.is_manual', true);

        $request = QuotationRequest::query()->sole();

        $this->assertSame($customer->id, $request->customer_id);
        $this->assertSame('customer', $request->source);
        $this->assertSame('excel', $request->intake_channel->value);
        $this->assertSame('requirements.xlsx', $request->source_file_name);
        $this->assertSame(3, $request->import_row_count);
        $this->assertSame(1, $request->unmatched_item_count);
        $this->assertSame(1, $request->items()->count());

        $import = QuotationRequestImport::query()->where('quotation_request_id', $request->id)->sole();
        $this->assertSame('requirements.xlsx', $import->file_name);
        $this->assertSame(3, $import->parsed_row_count);
        $this->assertSame(1, $import->accepted_row_count);
        $this->assertSame(2, $import->skipped_row_count);
        $this->assertSame(3, $import->rows()->count());
        $this->assertSame(1, $import->rows()->where('status', 'accepted')->count());
        $this->assertSame(2, $import->rows()->where('status', 'skipped')->count());
        $this->assertSame('unmatched', $import->rows()->where('row_number', 2)->sole()->match_status->value);
    }

    public function test_excel_import_stores_exact_catalog_matches_and_unmatched_count(): void
    {
        [, $token] = $this->authenticateCustomer();
        $product = Product::factory()->published()->create([
            'name_en' => 'Cement',
            'name_mm' => 'ဘိလပ်မြေ',
            'sku' => 'CEM-001',
            'unit' => 'bag',
        ]);

        $this->withToken($token)->postJson('/api/v1/customer/quotation-requests', $this->payload(
            [
                ['product_name' => 'Cement', 'quantity' => 50, 'unit' => 'bag'],
                ['product_name' => 'Steel bar', 'quantity' => 2, 'unit' => 'pcs'],
            ],
            [
                'file_name' => 'requirements.xlsx',
                'file_type' => 'xlsx',
                'rows' => [
                    [
                        'row_number' => 2,
                        'product_name' => 'Cement',
                        'sku' => 'cem-001',
                        'quantity' => 50,
                        'unit' => 'bag',
                    ],
                    [
                        'row_number' => 3,
                        'product_name' => 'Steel bar',
                        'sku' => null,
                        'quantity' => 2,
                        'unit' => 'pcs',
                    ],
                ],
            ],
        ))->assertCreated();

        $request = QuotationRequest::query()->sole();
        $import = QuotationRequestImport::query()->where('quotation_request_id', $request->id)->sole();

        $this->assertSame(1, $request->unmatched_item_count);

        $matched = $import->rows()->where('row_number', 2)->sole();
        $this->assertSame('matched', $matched->match_status->value);
        $this->assertSame($product->id, $matched->matched_product_id);
        $this->assertSame('Cement', $matched->matched_product_name);
        $this->assertSame('cem-001', $matched->sku);

        $unmatched = $import->rows()->where('row_number', 3)->sole();
        $this->assertSame('unmatched', $unmatched->match_status->value);
        $this->assertNull($unmatched->matched_product_id);
    }

    public function test_customer_can_preflight_catalog_matches_without_creating_a_request(): void
    {
        [, $token] = $this->authenticateCustomer();
        $product = Product::factory()->published()->create([
            'name_en' => 'Cement',
            'sku' => 'CEM-001',
            'unit' => 'bag',
        ]);

        $this->withToken($token)->postJson('/api/v1/customer/quotation-requests/import/matches', [
            'rows' => [
                ['row_number' => 2, 'product_name' => 'Cement', 'sku' => null],
                ['row_number' => 3, 'product_name' => 'Unknown item', 'sku' => null],
            ],
        ])->assertOk()
            ->assertJsonPath('data.matches.0.match_status', 'matched')
            ->assertJsonPath('data.matches.0.matched_product_id', $product->id)
            ->assertJsonPath('data.matches.1.match_status', 'unmatched');

        $this->assertDatabaseCount('quotation_requests', 0);
        $this->assertDatabaseCount('quotation_request_imports', 0);
    }

    public function test_excel_import_can_include_catalog_products(): void
    {
        [$customer, $token] = $this->authenticateCustomer();
        $product = Product::factory()
            ->published()
            ->withPrice(['retail_price' => 10000, 'minimum_order_quantity' => 1])
            ->withStock(['stock_status' => 'IN_STOCK'])
            ->create();

        $response = $this->withToken($token)->postJson('/api/v1/customer/quotation-requests', $this->payload(
            [
                ['product_id' => $product->id, 'quantity' => 2],
                ['product_name' => 'Cement', 'quantity' => 1, 'unit' => 'bag'],
            ],
            [
                'file_name' => 'requirements.xlsx',
                'file_type' => 'xlsx',
                'rows' => [
                    ['row_number' => 2, 'product_name' => 'Cement', 'quantity' => 1, 'unit' => 'bag'],
                ],
            ],
        ));

        $response->assertCreated()
            ->assertJsonPath('data.quotation_request.items.0.product_id', $product->id)
            ->assertJsonPath('data.quotation_request.items.0.is_manual', false)
            ->assertJsonPath('data.quotation_request.items.1.product_name_snapshot', 'Cement')
            ->assertJsonPath('data.quotation_request.items.1.is_manual', true);

        $request = QuotationRequest::query()->sole();

        $this->assertSame($customer->id, $request->customer_id);
        $this->assertSame('excel', $request->intake_channel->value);
        $this->assertSame(2, $request->items()->count());
        $this->assertSame(1, $request->items()->where('product_id', $product->id)->count());
        $this->assertSame(1, $request->items()->where('is_manual', true)->count());
        $this->assertDatabaseHas('quotation_request_imports', [
            'quotation_request_id' => $request->id,
            'file_name' => 'requirements.xlsx',
        ]);
    }

    public function test_excel_import_without_a_valid_row_is_rejected(): void
    {
        [, $token] = $this->authenticateCustomer();

        $response = $this->withToken($token)->postJson('/api/v1/customer/quotation-requests', $this->payload(
            [['product_name' => 'Cement', 'quantity' => 1, 'unit' => 'bag']],
            [
                'file_name' => 'requirements.xlsx',
                'file_type' => 'xlsx',
                'rows' => [
                    ['row_number' => 2, 'product_name' => null, 'quantity' => null, 'unit' => null],
                    ['row_number' => 3, 'product_name' => 'Steel', 'quantity' => 0, 'unit' => 'pcs'],
                ],
            ],
        ));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['import.rows']);

        $this->assertDatabaseCount('quotation_requests', 0);
    }

    public function test_excel_import_with_more_than_100_valid_rows_is_rejected(): void
    {
        [, $token] = $this->authenticateCustomer();

        $rows = [];
        for ($index = 1; $index <= 101; $index++) {
            $rows[] = [
                'row_number' => $index + 1,
                'product_name' => "Item {$index}",
                'quantity' => 1,
                'unit' => 'pcs',
            ];
        }

        $response = $this->withToken($token)->postJson('/api/v1/customer/quotation-requests', $this->payload(
            [['product_name' => 'Item 1', 'quantity' => 1, 'unit' => 'pcs']],
            [
                'file_name' => 'requirements.xlsx',
                'file_type' => 'xlsx',
                'rows' => $rows,
            ],
        ));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['import.rows']);

        $this->assertDatabaseCount('quotation_requests', 0);
    }

    public function test_admin_excel_queue_filter_and_import_detail_are_available(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $excel = QuotationRequest::factory()->create([
            'intake_channel' => 'excel',
            'source_file_name' => 'requirements.xlsx',
            'import_row_count' => 2,
        ]);
        $this->importRecord($excel);

        QuotationRequest::factory()->create([
            'intake_channel' => 'cart',
        ]);

        $this->getJson('/api/v1/admin/quotation-requests?intake=excel')
            ->assertOk()
            ->assertJsonCount(1, 'data.quotation_requests')
            ->assertJsonPath('data.quotation_requests.0.id', $excel->id)
            ->assertJsonPath('data.quotation_requests.0.source_file_name', 'requirements.xlsx')
            ->assertJsonPath('data.quotation_requests.0.has_import_data', true);

        $this->getJson('/api/v1/admin/quotation-requests?intake=excel&search=requirements.xlsx')
            ->assertOk()
            ->assertJsonCount(1, 'data.quotation_requests');

        $this->getJson("/api/v1/admin/quotation-requests/{$excel->id}/import")
            ->assertOk()
            ->assertJsonPath('data.import.file_name', 'requirements.xlsx')
            ->assertJsonPath('data.import.rows.0.status', 'accepted')
            ->assertJsonPath('data.import.rows.1.status', 'skipped')
            ->assertJsonPath('data.import_data_deleted', false);
    }

    public function test_admin_can_filter_excel_requests_that_need_catalog_review(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        QuotationRequest::factory()->create([
            'intake_channel' => 'excel',
            'unmatched_item_count' => 2,
        ]);
        QuotationRequest::factory()->create([
            'intake_channel' => 'excel',
            'unmatched_item_count' => 0,
        ]);

        $this->getJson('/api/v1/admin/quotation-requests?intake=excel&needs_review=1')
            ->assertOk()
            ->assertJsonCount(1, 'data.quotation_requests')
            ->assertJsonPath('data.quotation_requests.0.unmatched_item_count', 2);
    }

    public function test_regular_admin_cannot_delete_import_data(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $request = QuotationRequest::factory()->accepted()->create([
            'intake_channel' => 'excel',
            'source_file_name' => 'requirements.xlsx',
        ]);
        $this->importRecord($request);

        $this->deleteJson("/api/v1/admin/quotation-requests/{$request->id}/import")
            ->assertForbidden();

        $this->assertDatabaseCount('quotation_request_imports', 1);
    }

    public function test_super_admin_can_delete_import_rows_after_acceptance_without_deleting_the_request(): void
    {
        $admin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($admin, ['admin']);

        $request = QuotationRequest::factory()->accepted()->create([
            'intake_channel' => 'excel',
            'source_file_name' => 'requirements.xlsx',
            'import_row_count' => 2,
        ]);
        $this->importRecord($request);

        $this->deleteJson("/api/v1/admin/quotation-requests/{$request->id}/import")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('quotation_request_imports', ['quotation_request_id' => $request->id]);
        $this->assertDatabaseCount('quotation_request_import_rows', 0);
        $this->assertDatabaseHas('quotation_requests', [
            'id' => $request->id,
            'intake_channel' => 'excel',
            'source_file_name' => 'requirements.xlsx',
            'import_row_count' => 2,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'quotation_request.import_deleted',
            'entity_type' => 'quotation_request',
            'entity_id' => (string) $request->id,
            'admin_id' => $admin->id,
        ]);

        $this->getJson("/api/v1/admin/quotation-requests/{$request->id}/import")
            ->assertOk()
            ->assertJsonPath('data.import', null)
            ->assertJsonPath('data.import_data_deleted', true);

        $this->getJson("/api/v1/admin/quotation-requests/{$request->id}")
            ->assertOk()
            ->assertJsonPath('data.quotation_request.import_data_deleted', true)
            ->assertJsonPath('data.quotation_request.source_file_name', 'requirements.xlsx');
    }

    public function test_import_data_cannot_be_deleted_before_acceptance(): void
    {
        $admin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($admin, ['admin']);

        $request = QuotationRequest::factory()->create([
            'intake_channel' => 'excel',
            'source_file_name' => 'requirements.xlsx',
        ]);
        $this->importRecord($request);

        $this->deleteJson("/api/v1/admin/quotation-requests/{$request->id}/import")
            ->assertStatus(409);

        $this->assertDatabaseCount('quotation_request_imports', 1);
    }
}
