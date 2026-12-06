<?php

namespace App\Http\Resources;

use App\Models\QuotationRequestImport;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Reference metadata for one Excel/CSV upload. Rows are only included when
 * the relation has been loaded (the detail page fetches them lazily).
 *
 * @mixin QuotationRequestImport
 */
class QuotationRequestImportResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'quotation_request_id' => $this->quotation_request_id,
            'file_name' => $this->file_name,
            'file_type' => $this->file_type,
            'parsed_row_count' => $this->parsed_row_count,
            'accepted_row_count' => $this->accepted_row_count,
            'skipped_row_count' => $this->skipped_row_count,
            'created_at' => $this->created_at?->toIso8601String(),
            'rows' => QuotationRequestImportRowResource::collection($this->whenLoaded('rows')),
        ];
    }
}
