<?php

namespace App\Http\Resources;

use App\Models\QuotationRequestImportRow;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin QuotationRequestImportRow
 */
class QuotationRequestImportRowResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'row_number' => $this->row_number,
            'product_name' => $this->product_name,
            'sku' => $this->sku,
            'quantity' => $this->quantity,
            'unit' => $this->unit,
            'status' => $this->status->value,
            'match_status' => $this->match_status->value,
            'matched_product_id' => $this->matched_product_id,
            'matched_product_name' => $this->matched_product_name,
            'suggested_products' => $this->suggested_products ?? [],
            'error_message' => $this->error_message,
        ];
    }
}
