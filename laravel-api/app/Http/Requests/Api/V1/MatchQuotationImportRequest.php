<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Preflight catalog suggestions for rows parsed in the customer's browser.
 * This does not create a quotation request or an import record.
 */
class MatchQuotationImportRequest extends FormRequest
{
    /**
     * Route access is enforced by auth:sanctum + customer middleware.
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
            'rows' => ['required', 'array', 'min:1', 'max:500'],
            'rows.*.row_number' => ['required', 'integer', 'min:1', 'max:1000000'],
            'rows.*.product_name' => ['nullable', 'string', 'max:255'],
            'rows.*.sku' => ['nullable', 'string', 'max:100'],
        ];
    }
}
