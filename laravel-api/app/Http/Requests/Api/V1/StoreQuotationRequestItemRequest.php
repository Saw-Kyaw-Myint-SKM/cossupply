<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Append one line to an Admin-authored quotation request.
 */
class StoreQuotationRequestItemRequest extends FormRequest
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
            'kind' => ['nullable', Rule::in(['catalog', 'manual'])],
            'product_id' => ['nullable', 'integer', Rule::exists('products', 'id')],
            'product_name' => ['nullable', 'string', 'max:255'],
            'quantity' => ['required', 'integer', 'min:1'],
            'unit' => ['nullable', 'string', 'max:50'],
            'sku' => ['nullable', 'string', 'max:100'],
            'specification' => ['nullable', 'string', 'max:2000'],
            'supplier_id' => ['nullable', 'integer', Rule::exists('suppliers', 'id')],
            'display_price' => ['nullable', 'integer', 'min:0'],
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

                $productId = $this->input('product_id');
                $name = trim((string) $this->input('product_name', ''));

                if ($productId === null && $name === '') {
                    $validator->errors()->add(
                        'product_id',
                        'Choose a catalog product or enter a manual product name.',
                    );
                }
            },
        ];
    }
}
