<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Edit one line of an Admin-authored quotation request.
 *
 * Every field is optional so the client can send only what changed. When
 * `product_id` is sent it may be null to convert the line to a manual line
 * (a `product_name` must then be present or already stored).
 */
class UpdateQuotationRequestItemRequest extends FormRequest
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
            'product_id' => ['sometimes', 'nullable', 'integer', Rule::exists('products', 'id')],
            'product_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'quantity' => ['sometimes', 'integer', 'min:1'],
            'unit' => ['sometimes', 'nullable', 'string', 'max:50'],
            'sku' => ['sometimes', 'nullable', 'string', 'max:100'],
            'specification' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'supplier_id' => ['sometimes', 'nullable', 'integer', Rule::exists('suppliers', 'id')],
            'display_price' => ['sometimes', 'nullable', 'integer', 'min:0'],
        ];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                if (! $this->has('product_id') && ! $this->has('product_name')) {
                    return;
                }

                $productId = $this->input('product_id');
                $name = trim((string) $this->input('product_name', ''));

                if ($productId === null && $this->has('product_name') && $name === '') {
                    $validator->errors()->add(
                        'product_name',
                        'Enter a product name for a manual line.',
                    );
                }
            },
        ];
    }
}
