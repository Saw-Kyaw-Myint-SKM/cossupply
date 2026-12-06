<?php

namespace App\Services\Support;

use App\Models\Product;
use App\Services\Setting\SettingService;

/**
 * Builds the public, model-safe product payload used by the support tools.
 * Wholesale price, supplier notes and exact stock quantities are never
 * included.
 */
class SupportProductPresenter
{
    public function __construct(
        private readonly SettingService $settings,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function summary(Product $product): array
    {
        $price = $product->prices->first();

        return [
            'id' => $product->id,
            'name_mm' => $product->name_mm,
            'name_en' => $product->name_en,
            'brand' => $product->brand,
            'model' => $product->model,
            'size' => $product->size,
            'unit' => $product->unit,
            'package_size' => $product->package_size,
            'retail_price' => $price?->retail_price,
            'discount_price' => $price?->discount_price,
            'minimum_order_quantity' => $price?->minimum_order_quantity,
            'stock_status' => $product->stock?->stock_status?->value,
            'supplier_shop_name' => $this->supplierName($product),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function detail(Product $product): array
    {
        $price = $product->prices->first();

        return [
            'id' => $product->id,
            'name_mm' => $product->name_mm,
            'name_en' => $product->name_en,
            'sku' => $product->sku,
            'brand' => $product->brand,
            'model' => $product->model,
            'description' => SupportToolResult::clip($product->description),
            'specification' => SupportToolResult::clip($product->specification),
            'size' => $product->size,
            'colour' => $product->color,
            'unit' => $product->unit,
            'package_size' => $product->package_size,
            'retail_price' => $price?->retail_price,
            'discount_price' => $price?->discount_price,
            'minimum_order_quantity' => $price?->minimum_order_quantity,
            'price_valid_until' => $price?->price_valid_until?->toDateString(),
            'stock_status' => $product->stock?->stock_status?->value,
            'supplier_shop_name' => $this->supplierName($product),
        ];
    }

    private function supplierName(Product $product): ?string
    {
        if ($this->settings->supplierDisplay() === SettingService::SUPPLIER_DISPLAY_HIDDEN) {
            return null;
        }

        return $product->supplier?->shop_name;
    }
}
