<?php

namespace App\Http\Resources;

use App\Enums\IntakeChannel;
use App\Models\QuotationRequest;
use App\Models\SupplierCommunication;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Admin view of a customer quotation request.
 *
 * Detail responses additionally expose supplier groups, the append-only
 * communication log, and every quotation version (list responses load none
 * of those relations).
 *
 * @mixin QuotationRequest
 */
class AdminQuotationRequestResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'quotation_number' => $this->quotation_number,
            'customer_id' => $this->customer_id,
            'customer_name' => $this->customer_name,
            'company_name' => $this->company_name,
            'phone' => $this->phone,
            'email' => $this->email,
            'delivery_address' => $this->delivery_address,
            'city' => $this->city,
            'township' => $this->township,
            'landmark' => $this->landmark,
            'required_delivery_date' => $this->required_delivery_date?->toDateString(),
            'customer_note' => $this->customer_note,
            'status' => $this->status->value,
            'source' => $this->source ?? 'customer',
            'intake_channel' => $this->intake_channel?->value,
            'source_file_name' => $this->source_file_name,
            'import_row_count' => $this->import_row_count,
            'unmatched_item_count' => $this->unmatched_item_count,
            'has_import_data' => $this->relationLoaded('import') && $this->import !== null,
            'import_data_deleted' => $this->intake_channel === IntakeChannel::EXCEL
                && $this->relationLoaded('import')
                && $this->import === null,
            'can_delete_import' => $this->relationLoaded('import')
                && $this->import !== null
                && $this->status->value === 'ACCEPTED'
                && (bool) $request->user()?->isSuperAdmin(),
            'can_edit_items' => $this->isAdminAuthored()
                && ! in_array($this->status->value, ['ACCEPTED', 'REJECTED', 'CANCELLED'], true),
            'created_by_admin' => $this->relationLoaded('createdByAdmin') && $this->createdByAdmin !== null
                ? ['id' => $this->createdByAdmin->id, 'name' => $this->createdByAdmin->name]
                : null,
            'item_count' => $this->whenCounted('items'),
            'assigned_admin' => $this->whenLoaded('assignedAdmin', fn (): ?array => $this->assignedAdmin !== null ? [
                'id' => $this->assignedAdmin->id,
                'name' => $this->assignedAdmin->name,
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'import' => $this->whenLoaded(
                'import',
                fn (): ?QuotationRequestImportResource => $this->import !== null
                    ? new QuotationRequestImportResource($this->import)
                    : null,
            ),
            'items' => QuotationItemResource::collection($this->whenLoaded('items')),
            'suppliers' => $this->whenLoaded('items', fn (): array => $this->supplierGroups($request)),
            'communications' => SupplierCommunicationResource::collection($this->whenLoaded('communications')),
            'quotations' => QuotationVersionResource::collection($this->whenLoaded('quotations')),
            'current_quotation' => $this->whenLoaded('quotations', function () use ($request): ?array {
                $current = $this->quotations->firstWhere('is_current', true);

                return $current !== null
                    ? (new QuotationVersionResource($current))->resolve($request)
                    : null;
            }),
        ];
    }

    /**
     * Group the original request items by supplier, together with that
     * supplier's communication log entries.
     *
     * @return list<array<string, mixed>>
     */
    private function supplierGroups(Request $request): array
    {
        $communications = $this->relationLoaded('communications') ? $this->communications : collect();

        return $this->items
            ->groupBy(fn ($item) => $item->supplier_id === null ? 'none' : (string) $item->supplier_id)
            ->map(function ($items, $supplierKey) use ($communications, $request): array {
                $first = $items->first();
                $supplier = $first?->relationLoaded('supplier') ? $first->supplier : null;
                $supplierId = $supplierKey === 'none' ? null : (int) $supplierKey;

                return [
                    'supplier' => [
                        'id' => $supplierId,
                        'shop_name' => $supplier?->shop_name
                            ?? ($supplierId === null ? 'No supplier (manual items)' : null),
                        'contact_person' => $supplier?->contact_person,
                        'phone' => $supplier?->phone,
                        'viber_phone' => $supplier?->viber_phone,
                        'email' => $supplier?->email,
                        'delivery_time' => $supplier?->delivery_time,
                        'warranty_policy' => $supplier?->warranty_policy,
                    ],
                    'items' => $items
                        ->map(fn ($item): array => (new QuotationItemResource($item))->resolve($request))
                        ->values()
                        ->all(),
                    'communications' => $supplierId === null
                        ? []
                        : $communications
                            ->where('supplier_id', $supplierId)
                            ->map(fn (SupplierCommunication $communication): array => (new SupplierCommunicationResource($communication))->resolve($request))
                            ->values()
                            ->all(),
                ];
            })
            // Manual lines without a supplier cannot be contacted; they stay
            // visible in the editable item list but do not form a supplier
            // group.
            ->filter(fn (array $group): bool => $group['supplier']['id'] !== null)
            ->values()
            ->all();
    }
}
