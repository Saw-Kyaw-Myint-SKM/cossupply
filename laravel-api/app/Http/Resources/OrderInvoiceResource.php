<?php

namespace App\Http\Resources;

use App\Models\OrderInvoice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The invoice issued when the supplier confirmed the order.
 *
 * Only the document header is exposed; the private PDF is fetched through an
 * authorization-protected download route.
 *
 * @mixin OrderInvoice
 */
class OrderInvoiceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'invoice_number' => $this->invoice_number,
            'status' => $this->status->value,
            'issued_at' => $this->issued_at?->toIso8601String(),
            'voided_at' => $this->voided_at?->toIso8601String(),
            'total_amount' => $this->total_amount,
            'currency' => $this->currency,
            'download_available' => $this->isDownloadable(),
        ];
    }
}
