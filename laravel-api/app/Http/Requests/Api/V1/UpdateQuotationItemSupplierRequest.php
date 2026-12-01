<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Admin routing metadata for a manual request item.
 *
 * This never edits the customer's snapshot (name, quantity or price); it only
 * attaches the supplier the Admin will contact, so supplier communication
 * groups work for free-text lines too.
 */
class UpdateQuotationItemSupplierRequest extends FormRequest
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
            'supplier_id' => ['present', 'nullable', 'integer', Rule::exists('suppliers', 'id')],
        ];
    }
}
