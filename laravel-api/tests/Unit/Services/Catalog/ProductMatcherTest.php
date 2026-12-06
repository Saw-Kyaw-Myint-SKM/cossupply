<?php

namespace Tests\Unit\Services\Catalog;

use App\Models\Product;
use App\Services\Catalog\ProductMatcher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductMatcherTest extends TestCase
{
    use RefreshDatabase;

    private function match(array $rows): array
    {
        return app(ProductMatcher::class)->matchRows($rows);
    }

    public function test_sku_match_wins_and_is_case_insensitive(): void
    {
        $product = Product::factory()->published()->create([
            'name_en' => 'Cement',
            'name_mm' => 'ဘိလပ်မြေ',
            'sku' => 'CEM-001',
            'unit' => 'bag',
        ]);

        $result = $this->match([[
            'row_number' => 2,
            'sku' => 'cem-001',
            'product_name' => 'Different name',
        ]])[0];

        $this->assertSame('matched', $result['match_status']);
        $this->assertSame($product->id, $result['matched_product_id']);
        $this->assertSame('Cement', $result['matched_product_name']);
    }

    public function test_normalized_name_match_works_without_a_sku(): void
    {
        $product = Product::factory()->published()->create([
            'name_en' => 'Steel Bar 12mm',
            'name_mm' => 'သံချောင်း 12mm',
            'sku' => 'STL-12',
        ]);

        $result = $this->match([[
            'row_number' => 2,
            'sku' => null,
            'product_name' => '  steel bar 12 mm ',
        ]])[0];

        $this->assertSame('matched', $result['match_status']);
        $this->assertSame($product->id, $result['matched_product_id']);
    }

    public function test_myanmar_name_match_preserves_combining_marks(): void
    {
        $product = Product::factory()->published()->create([
            'name_en' => 'Cement',
            'name_mm' => 'ဘိလပ်မြေ',
        ]);

        $result = $this->match([[
            'row_number' => 2,
            'product_name' => 'ဘိလပ်မြေ',
        ]])[0];

        $this->assertSame('matched', $result['match_status']);
        $this->assertSame($product->id, $result['matched_product_id']);
    }

    public function test_duplicate_exact_names_are_ambiguous(): void
    {
        Product::factory()->published()->create(['name_en' => 'Office Chair']);
        Product::factory()->published()->create(['name_en' => 'office chair']);

        $result = $this->match([[
            'row_number' => 2,
            'product_name' => 'Office Chair',
        ]])[0];

        $this->assertSame('ambiguous', $result['match_status']);
        $this->assertNull($result['matched_product_id']);
        $this->assertCount(2, $result['suggested_products']);
    }

    public function test_no_exact_match_returns_up_to_three_possible_products(): void
    {
        Product::factory()->published()->create(['name_en' => 'Cement Bag 50kg']);
        Product::factory()->published()->create(['name_en' => 'Cement Bag 25kg']);
        Product::factory()->published()->create(['name_en' => 'Cement Bucket']);
        Product::factory()->published()->create(['name_en' => 'Cement Trowel']);

        $result = $this->match([[
            'row_number' => 2,
            'product_name' => 'Cement 50kg bag',
        ]])[0];

        $this->assertSame('possible', $result['match_status']);
        $this->assertNull($result['matched_product_id']);
        $this->assertLessThanOrEqual(3, count($result['suggested_products']));
        $this->assertNotEmpty($result['suggested_products']);
    }

    public function test_unpublished_products_are_ignored(): void
    {
        Product::factory()->create([
            'name_en' => 'Draft Chair',
            'status' => 'DRAFT',
        ]);

        $result = $this->match([[
            'row_number' => 2,
            'product_name' => 'Draft Chair',
        ]])[0];

        $this->assertSame('unmatched', $result['match_status']);
    }

    public function test_conflicting_sku_and_name_are_ambiguous(): void
    {
        $skuProduct = Product::factory()->published()->create([
            'name_en' => 'Cement',
            'sku' => 'CEM-001',
        ]);
        $nameProduct = Product::factory()->published()->create([
            'name_en' => 'Steel',
            'sku' => 'STL-001',
        ]);

        $result = $this->match([[
            'row_number' => 2,
            'sku' => 'CEM-001',
            'product_name' => 'Steel',
        ]])[0];

        $this->assertSame('ambiguous', $result['match_status']);
        $ids = array_column($result['suggested_products'], 'id');
        $this->assertContains($skuProduct->id, $ids);
        $this->assertContains($nameProduct->id, $ids);
    }

    public function test_empty_name_and_sku_is_unmatched(): void
    {
        $result = $this->match([[
            'row_number' => 2,
            'product_name' => '',
            'sku' => '',
        ]])[0];

        $this->assertSame('unmatched', $result['match_status']);
        $this->assertSame([], $result['suggested_products']);
    }
}
