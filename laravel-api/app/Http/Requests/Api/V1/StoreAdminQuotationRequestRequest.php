<?php

namespace App\Http\Requests\Api\V1;

use App\Rules\PhoneNumber;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Admin compiles a quotation request for a registered customer from a list
 * the customer supplied outside the cart.
 *
 * Only the customer id and contact snapshot are accepted; every item is
 * either a catalog product or a free-text manual line whose snapshot is
 * derived server-side.
 */
class StoreAdminQuotationRequestRequest extends FormRequest
{
    /**
     * Route access is enforced by auth:sanctum + admin.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'customer_id' => [
                'required',
                'integer',
                Rule::exists('customers', 'id')->where('status', 'active'),
            ],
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
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.kind' => ['nullable', Rule::in(['catalog', 'manual'])],
            'items.*.product_id' => ['nullable', 'integer', Rule::exists('products', 'id')],
            'items.*.product_name' => ['nullable', 'string', 'max:255'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.unit' => ['nullable', 'string', 'max:50'],
            'items.*.sku' => ['nullable', 'string', 'max:100'],
            'items.*.specification' => ['nullable', 'string', 'max:2000'],
            'items.*.supplier_id' => ['nullable', 'integer', Rule::exists('suppliers', 'id')],
            'items.*.display_price' => ['nullable', 'integer', 'min:0'],
        ];
    }

    /**
     * Each line needs either a catalog product or a manual name, and a
     * catalog product may not appear twice.
     *
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $items = $this->input('items');

                if (! is_array($items)) {
                    return;
                }

                $seenProducts = [];

                foreach ($items as $index => $item) {
                    if (! is_array($item)) {
                        continue;
                    }

                    $productKey = "items.{$index}.product_id";
                    $nameKey = "items.{$index}.product_name";

                    if ($validator->errors()->has($productKey) || $validator->errors()->has($nameKey)) {
                        continue;
                    }

                    $productId = isset($item['product_id']) && $item['product_id'] !== null
                        ? (int) $item['product_id']
                        : null;
                    $name = trim((string) ($item['product_name'] ?? ''));

                    if ($productId === null && $name === '') {
                        $validator->errors()->add(
                            $productKey,
                            'Choose a catalog product or enter a manual product name.',
                        );

                        continue;
                    }

                    if ($productId !== null) {
                        if (in_array($productId, $seenProducts, true)) {
                            $validator->errors()->add(
                                $productKey,
                                'The same product appears more than once in the list.',
                            );

                            continue;
                        }

                        $seenProducts[] = $productId;
                    }
                }
            },
        ];
    }
}
