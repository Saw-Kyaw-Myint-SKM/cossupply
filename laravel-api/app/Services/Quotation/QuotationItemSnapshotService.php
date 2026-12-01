<?php

namespace App\Services\Quotation;

use App\Enums\ProductStatus;
use App\Enums\StockStatus;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\QuotationItem;
use App\Models\QuotationRequest;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Writes immutable item snapshots onto a quotation request.
 *
 * The same rules apply when the customer first submits the request and when
 * they add lines while asking for a revision: catalogue data is read and
 * frozen server-side so the request never trusts client prices or names.
 */
class QuotationItemSnapshotService
{
    /**
     * Append the given lines to the request.
     *
     * When `$increaseExisting` is true, a product already present on the
     * request has its quantity increased instead of creating a second line.
     * That is the customer "add item" behaviour on an existing request; the
     * original snapshot fields (name, specification, display price) stay
     * untouched so the request keeps its historical price basis.
     *
     * @param  array<int, array{product_id?: mixed, variant_id?: mixed, quantity?: mixed}>  $items
     * @return list<string> human-readable summaries of the written lines
     */
    public function append(
        QuotationRequest $request,
        array $items,
        bool $increaseExisting = false,
    ): array {
        $items = $this->mergeDuplicateLines($items);

        if ($items === []) {
            return [];
        }

        $products = Product::query()
            ->with(['prices', 'stock', 'variants'])
            ->whereIn('id', collect($items)->pluck('product_id')->filter())
            ->get()
            ->keyBy('id');

        /** @var Collection<int, QuotationItem> $existing */
        $existing = $increaseExisting
            ? $request->items()->get()->keyBy('product_id')
            : collect();

        $summaries = [];

        foreach ($items as $index => $item) {
            $product = $products->get($item['product_id'] ?? null);

            if ($product === null) {
                throw ValidationException::withMessages([
                    "items.{$index}.product_id" => 'The selected product is no longer available.',
                ]);
            }

            $variantId = isset($item['variant_id']) ? (int) $item['variant_id'] : null;
            $variant = $variantId !== null
                ? $product->variants->firstWhere('id', $variantId)
                : null;

            // The request already validated this, but re-check inside the
            // transaction so a concurrent variant removal cannot silently
            // fall back to the parent product.
            if ($variantId !== null && $variant === null) {
                throw ValidationException::withMessages([
                    "items.{$index}.variant_id" => 'The selected variant is no longer available.',
                ]);
            }

            if ($variant !== null && $variant->stock_status === StockStatus::OUT_OF_STOCK) {
                throw ValidationException::withMessages([
                    "items.{$index}.variant_id" => 'The selected variant is out of stock.',
                ]);
            }

            if ($product->status !== ProductStatus::PUBLISHED) {
                throw ValidationException::withMessages([
                    "items.{$index}.product_id" => 'The selected product is no longer available.',
                ]);
            }

            if ($variant === null && $product->stock?->stock_status === StockStatus::OUT_OF_STOCK) {
                throw ValidationException::withMessages([
                    "items.{$index}.product_id" => 'The selected product is out of stock.',
                ]);
            }

            $existingItem = $existing->get($product->id);
            $requestedQuantity = (int) ($item['quantity'] ?? 0);
            $resultingQuantity = ($existingItem?->quantity ?? 0) + $requestedQuantity;
            $minimum = $variant !== null
                ? (int) ($variant->minimum_order_quantity ?? 1)
                : (int) ($product->prices->first()?->minimum_order_quantity ?? 1);

            if ($resultingQuantity < $minimum) {
                throw ValidationException::withMessages([
                    "items.{$index}.quantity" => "The quantity must be at least {$minimum} for the selected product.",
                ]);
            }

            if ($existingItem !== null) {
                $existingItem->update(['quantity' => $resultingQuantity]);
                $summaries[] = "{$existingItem->product_name_snapshot} × {$resultingQuantity}";

                continue;
            }

            $line = QuotationItem::create([
                'quotation_request_id' => $request->id,
                'product_id' => $product->id,
                'supplier_id' => $product->supplier_id,
                'product_name_snapshot' => $product->name_en ?? $product->name_mm,
                'specification_snapshot' => $this->specificationSnapshot($product, $variant),
                'quantity' => $requestedQuantity,
                'display_price' => $variant !== null
                    ? $this->variantDisplayPrice($variant)
                    : $this->displayPrice($product),
                'stock_status' => $variant !== null
                    ? $variant->stock_status
                    : $product->stock?->stock_status,
            ]);

            $summaries[] = "{$line->product_name_snapshot} × {$line->quantity}";
        }

        return $summaries;
    }

    /**
     * Append Admin-compiled lines. A line is either a catalog product
     * (`product_id`) or a free-text manual line (`product_name`). The Admin
     * may quote catalog products regardless of their current publish/stock
     * state because a supplier still has to confirm availability.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return list<string>
     */
    public function appendForAdmin(QuotationRequest $request, array $items): array
    {
        $summaries = [];

        foreach ($items as $index => $item) {
            $attributes = $this->adminLineAttributes($item, $index);

            $line = QuotationItem::create([
                ...$attributes,
                'quotation_request_id' => $request->id,
            ]);

            $summaries[] = "{$line->product_name_snapshot} × {$line->quantity}";
        }

        return $summaries;
    }

    /**
     * Append free-text lines to a customer request.
     *
     * Catalog ids are never read here: a customer describes the item in
     * free text and the Admin confirms the catalog mapping (if any) later.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return list<string>
     */
    public function appendManual(QuotationRequest $request, array $items): array
    {
        $summaries = [];

        foreach ($items as $index => $item) {
            $attributes = $this->adminLineAttributes([
                'product_id' => null,
                'product_name' => $item['product_name'] ?? null,
                'unit' => $item['unit'] ?? null,
                'sku' => $item['sku'] ?? null,
                'specification' => $item['specification'] ?? null,
                'quantity' => $item['quantity'] ?? null,
                'display_price' => null,
                'supplier_id' => null,
            ], $index);

            $line = QuotationItem::create([
                ...$attributes,
                'quotation_request_id' => $request->id,
            ]);

            $summaries[] = "{$line->product_name_snapshot} × {$line->quantity}";
        }

        return $summaries;
    }

    /**
     * Build the immutable request-item attributes for one Admin line.
     *
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    public function adminLineAttributes(array $item, int $index = 0): array
    {
        $quantity = (int) ($item['quantity'] ?? 0);

        if ($quantity < 1) {
            throw ValidationException::withMessages([
                "items.{$index}.quantity" => 'The quantity must be at least 1.',
            ]);
        }

        $productId = isset($item['product_id']) && $item['product_id'] !== null
            ? (int) $item['product_id']
            : null;

        if ($productId !== null) {
            $product = Product::query()
                ->with(['prices', 'stock'])
                ->whereKey($productId)
                ->first();

            if ($product === null) {
                throw ValidationException::withMessages([
                    "items.{$index}.product_id" => 'The selected product no longer exists.',
                ]);
            }

            $displayPrice = array_key_exists('display_price', $item) && $item['display_price'] !== null
                ? (int) $item['display_price']
                : $this->displayPrice($product);

            return [
                'product_id' => $product->id,
                'supplier_id' => $product->supplier_id,
                'product_name_snapshot' => $product->name_en ?? $product->name_mm,
                'sku_snapshot' => $product->sku,
                'unit_snapshot' => $product->unit,
                'specification_snapshot' => $product->specification,
                'quantity' => $quantity,
                'display_price' => $displayPrice,
                'stock_status' => $product->stock?->stock_status,
                'is_manual' => false,
            ];
        }

        $name = trim((string) ($item['product_name'] ?? ''));

        if ($name === '') {
            throw ValidationException::withMessages([
                "items.{$index}.product_name" => 'Enter a product name for a manual line.',
            ]);
        }

        $displayPrice = $item['display_price'] ?? null;

        return [
            'product_id' => null,
            'supplier_id' => isset($item['supplier_id']) && $item['supplier_id'] !== null
                ? (int) $item['supplier_id']
                : null,
            'product_name_snapshot' => $name,
            'sku_snapshot' => isset($item['sku']) && trim((string) $item['sku']) !== ''
                ? trim((string) $item['sku'])
                : null,
            'unit_snapshot' => isset($item['unit']) && trim((string) $item['unit']) !== ''
                ? trim((string) $item['unit'])
                : null,
            'specification_snapshot' => isset($item['specification']) && trim((string) $item['specification']) !== ''
                ? trim((string) $item['specification'])
                : null,
            'quantity' => $quantity,
            'display_price' => $displayPrice !== null ? (int) $displayPrice : null,
            'stock_status' => null,
            'is_manual' => true,
        ];
    }

    /**
     * Collapse repeated product/variant lines in one payload so the request
     * never stores two identical lines. The first line keeps its position.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return list<array<string, mixed>>
     */
    private function mergeDuplicateLines(array $items): array
    {
        $merged = [];

        foreach ($items as $item) {
            if (! isset($item['product_id'])) {
                continue;
            }

            $key = (int) $item['product_id'].':'.(isset($item['variant_id']) ? (int) $item['variant_id'] : 0);

            if (isset($merged[$key])) {
                $merged[$key]['quantity'] = (int) $merged[$key]['quantity'] + (int) ($item['quantity'] ?? 0);

                continue;
            }

            $merged[$key] = $item;
        }

        return array_values($merged);
    }

    /**
     * The single unit price used for catalog display, from the product's
     * price row: the discount when it is a real discount (positive and
     * smaller than the retail price), otherwise the retail price. When the
     * product has no price row at all it stays null so the quotation
     * version pipeline prices it later.
     */
    private function displayPrice(Product $product): ?int
    {
        $price = $product->prices->first();

        if ($price === null) {
            return null;
        }

        $retail = (int) $price->retail_price;
        $discount = $price->discount_price !== null ? (int) $price->discount_price : null;

        if ($discount !== null && $discount > 0 && $discount < $retail) {
            return $discount;
        }

        return $retail;
    }

    /**
     * The display price for one variant, using the same discount rule.
     */
    private function variantDisplayPrice(ProductVariant $variant): ?int
    {
        if ($variant->retail_price === null) {
            return null;
        }

        $retail = (int) $variant->retail_price;
        $discount = $variant->discount_price !== null ? (int) $variant->discount_price : null;

        if ($discount !== null && $discount > 0 && $discount < $retail) {
            return $discount;
        }

        return $retail;
    }

    /**
     * Keep the chosen variant visible to admins by appending its attribute
     * label to the product specification snapshot.
     */
    private function specificationSnapshot(Product $product, ?ProductVariant $variant): ?string
    {
        $specification = trim((string) $product->specification);

        if ($variant === null) {
            return $specification !== '' ? $specification : null;
        }

        $label = trim((string) $variant->name);

        if ($label === '') {
            $label = collect($variant->variant_attributes ?? [])
                ->map(fn ($value, $name): string => "{$name}: {$value}")
                ->implode(', ');
        }

        if ($label === '') {
            return $specification !== '' ? $specification : null;
        }

        return $specification !== ''
            ? $specification."\nVariant: ".$label
            : 'Variant: '.$label;
    }
}
