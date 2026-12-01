<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RequestQuotationChangeRequest extends FormRequest
{
    /**
     * Route access is enforced by auth:sanctum + customer middleware.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * A change request needs either a note or at least one added catalogue
     * line. Item snapshots, availability, stock and minimum quantities are
     * re-validated server-side inside the transaction (LogicFlow §8).
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'customer_note' => ['nullable', 'string', 'min:5', 'max:2000', 'required_without:items'],
            'items' => ['nullable', 'array', 'max:50'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ];
    }
}
