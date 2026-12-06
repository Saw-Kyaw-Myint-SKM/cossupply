<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\ProductStatus;
use App\Enums\StockStatus;
use App\Models\Product;
use App\Rules\PhoneNumber;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreQuotationRequestRequest extends FormRequest
{
    /**
     * Route access is enforced by the auth:sanctum + customer middleware.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * Only `product_id` and `quantity` are accepted per item; every other
     * snapshot field is derived server-side. A body `customer_id` is never
     * read: identity is taken from the authenticated customer.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['nullable', 'integer', Rule::exists('products', 'id')],
            'items.*.variant_id' => ['nullable', 'integer', Rule::exists('product_variants', 'id')],
            'items.*.product_name' => ['nullable', 'string', 'max:255'],
            'items.*.unit' => ['nullable', 'string', 'max:50'],
            'items.*.sku' => ['nullable', 'string', 'max:100'],
            'items.*.specification' => ['nullable', 'string', 'max:2000'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],

            // Optional reference data from a customer's Excel/CSV upload.
            // The file itself never reaches the server; the browser parses it.
            'import' => ['nullable', 'array'],
            'import.file_name' => ['required_with:import', 'string', 'max:255'],
            'import.file_type' => ['required_with:import', 'string', Rule::in(['xlsx', 'csv'])],
            'import.rows' => ['required_with:import', 'array', 'min:1', 'max:500'],
            'import.rows.*.row_number' => ['required', 'integer', 'min:1', 'max:1000000'],
            'import.rows.*.product_name' => ['nullable', 'string', 'max:255'],
            'import.rows.*.sku' => ['nullable', 'string', 'max:100'],
            'import.rows.*.quantity' => ['nullable', 'integer'],
            'import.rows.*.unit' => ['nullable', 'string', 'max:50'],

            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:50', new PhoneNumber],
            'company_name' => ['nullable', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'city' => ['required', 'string', 'max:100'],
            'township' => ['nullable', 'string', 'max:100'],
            'delivery_address' => ['required', 'string', 'max:2000'],
            'landmark' => ['nullable', 'string', 'max:255'],
            'required_delivery_date' => ['nullable', 'date', 'after_or_equal:today'],
            'customer_note' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * Per-item business rules (MoneyAndValidationRules §5), keyed under
     * `items.{index}.*` so the client can locate the offending cart item:
     *
     * - the product must be PUBLISHED and not OUT_OF_STOCK (same rule as
     *   `Product::availableForCart()` / the public catalog);
     * - the quantity must be at least the product's minimum order
     *   quantity (default 1);
     * - a product may appear only once in the request: a duplicate is
     *   rejected with 422 (contract decision, see api_doc.md).
     *
     * The whole request is rejected: nothing is persisted.
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $items = $this->input('items');

                if (! is_array($items)) {
                    return;
                }

                $seenLines = [];

                foreach ($items as $index => $item) {
                    if (! is_array($item)) {
                        continue;
                    }

                    $productKey = "items.{$index}.product_id";
                    $nameKey = "items.{$index}.product_name";
                    $variantKey = "items.{$index}.variant_id";
                    $quantityKey = "items.{$index}.quantity";

                    // Structural validation already failed for this item.
                    if ($validator->errors()->has($productKey)
                        || $validator->errors()->has($nameKey)
                        || $validator->errors()->has($variantKey)
                        || $validator->errors()->has($quantityKey)) {
                        continue;
                    }

                    $productId = isset($item['product_id']) && $item['product_id'] !== null
                        ? (int) $item['product_id']
                        : null;
                    $name = trim((string) ($item['product_name'] ?? ''));

                    // A line is either a catalog product or a free-text item
                    // the customer could not find in the catalog.
                    if ($productId === null) {
                        if ($name === '') {
                            $validator->errors()->add(
                                $productKey,
                                'Choose a catalog product or enter a manual product name.',
                            );
                        }

                        // Manual lines have no catalog/stock/MOQ rules.
                        continue;
                    }

                    $variantId = isset($item['variant_id']) && $item['variant_id'] !== null
                        ? (int) $item['variant_id']
                        : null;
                    $lineKey = $productId.':'.($variantId ?? 0);

                    // The same product may appear again only when it is a
                    // different variant; the exact line must stay unique.
                    if (in_array($lineKey, $seenLines, true)) {
                        $validator->errors()->add(
                            $productKey,
                            'The product and variant appear more than once in the request.',
                        );

                        continue;
                    }

                    $seenLines[] = $lineKey;

                    $product = Product::query()
                        ->with(['prices', 'stock', 'variants'])
                        ->whereKey($productId)
                        ->first();

                    if ($product === null || $product->status !== ProductStatus::PUBLISHED) {
                        $validator->errors()->add(
                            $productKey,
                            'The selected product is not available for quotation requests.',
                        );
                        $validator->errors()->add(
                            "items.{$index}",
                            'The product is currently unavailable: it is not published or out of stock.',
                        );

                        continue;
                    }

                    $variant = $variantId !== null
                        ? $product->variants->firstWhere('id', $variantId)
                        : null;

                    if ($variantId !== null && $variant === null) {
                        $validator->errors()->add(
                            $variantKey,
                            'The selected variant does not belong to the product.',
                        );

                        continue;
                    }

                    if ($variant !== null) {
                        if ($variant->stock_status === StockStatus::OUT_OF_STOCK) {
                            $validator->errors()->add(
                                $variantKey,
                                'The selected variant is out of stock.',
                            );
                            $validator->errors()->add(
                                "items.{$index}",
                                'The selected variant is currently unavailable.',
                            );

                            continue;
                        }

                        $minimum = (int) ($variant->minimum_order_quantity ?? 1);
                    } else {
                        if ($product->stock !== null && $product->stock->stock_status === StockStatus::OUT_OF_STOCK) {
                            $validator->errors()->add(
                                $productKey,
                                'The selected product is not available for quotation requests.',
                            );
                            $validator->errors()->add(
                                "items.{$index}",
                                'The product is currently unavailable: it is not published or out of stock.',
                            );

                            continue;
                        }

                        $minimum = (int) ($product->prices->first()?->minimum_order_quantity ?? 1);
                    }

                    if ((int) $item['quantity'] < $minimum) {
                        $validator->errors()->add(
                            $quantityKey,
                            "The quantity must be at least {$minimum} for the selected product.",
                        );
                    }
                }

                // Cart/order-list products may be included alongside file
                // rows: catalog lines stay catalog lines, while the parsed
                // file rows remain reference data (manual lines).
                if (! $this->has('import')) {
                    return;
                }

                $acceptedRows = 0;
                $rows = $this->input('import.rows');

                if (is_array($rows)) {
                    foreach ($rows as $row) {
                        if (! is_array($row)) {
                            continue;
                        }

                        $name = trim((string) ($row['product_name'] ?? ''));
                        $quantity = $row['quantity'] ?? null;
                        $unit = trim((string) ($row['unit'] ?? ''));

                        if ($name === '' || mb_strlen($name) > 255 || mb_strlen($unit) > 50) {
                            continue;
                        }

                        if (! is_numeric($quantity) || (int) $quantity < 1) {
                            continue;
                        }

                        $acceptedRows++;
                    }
                }

                if ($acceptedRows === 0) {
                    $validator->errors()->add(
                        'import.rows',
                        'The file does not contain any valid item rows.',
                    );
                }

                if ($acceptedRows > 100) {
                    $validator->errors()->add(
                        'import.rows',
                        'The file contains more than 100 valid item rows.',
                    );
                }
            },
        ];
    }
}
