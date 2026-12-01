<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesPublicMedia;
use App\Models\OrderItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Immutable order item snapshot copied from the accepted quotation version.
 *
 * The image is read from the linked product because images are not stored in
 * the line snapshot; `photo` / `photo_url` are omitted unless the product
 * relation was eager-loaded. The photo is presentation only — it never
 * changes the locked snapshot values.
 *
 * @mixin OrderItem
 */
class OrderItemResource extends JsonResource
{
    use ExposesPublicMedia;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'supplier_id' => $this->supplier_id,
            'product_name_snapshot' => $this->product_name_snapshot,
            'sku_snapshot' => $this->sku_snapshot,
            'unit_snapshot' => $this->unit_snapshot,
            'specification_snapshot' => $this->specification_snapshot,
            'photo' => $this->whenLoaded('product', fn (): ?string => $this->product?->photo),
            'photo_url' => $this->whenLoaded(
                'product',
                fn (): ?string => $this->publicMediaUrl($this->product?->photo),
            ),
            'quantity' => $this->quantity,
            'unit_price' => $this->unit_price,
            'discount' => $this->discount,
            'line_total' => $this->line_total,
            'supplier' => $this->whenLoaded('supplier', fn (): ?array => $this->supplier !== null ? [
                'id' => $this->supplier->id,
                'shop_name' => $this->supplier->shop_name,
            ] : null),
        ];
    }
}
