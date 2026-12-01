<?php

namespace App\Services\Quotation;

use App\Enums\QuotationRequestStatus;
use App\Models\Admin;
use App\Models\QuotationItem;
use App\Models\QuotationRequest;
use App\Services\Audit\AuditLogService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Admin editing of the original item list on a request the Admin authored.
 *
 * Customer-submitted requests stay immutable (their cart snapshot is the
 * evidence of what was asked). Only `source = admin` requests may be edited,
 * and never after the request reaches a terminal status.
 */
class AdminQuotationRequestItemService
{
    public function __construct(
        private readonly QuotationItemSnapshotService $itemSnapshots,
        private readonly AuditLogService $auditLogs,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function add(
        QuotationRequest $quotationRequest,
        array $data,
        Admin $admin,
        ?string $ip = null,
    ): QuotationItem {
        $this->assertEditable($quotationRequest);

        $item = DB::transaction(function () use ($quotationRequest, $data): QuotationItem {
            $request = QuotationRequest::query()
                ->whereKey($quotationRequest->id)
                ->lockForUpdate()
                ->firstOrFail();

            $attributes = $this->itemSnapshots->adminLineAttributes($data);

            return QuotationItem::create([
                ...$attributes,
                'quotation_request_id' => $request->id,
            ]);
        });

        $this->auditLogs->log(
            $admin,
            'quotation_request.item_added',
            'quotation_request',
            (string) $quotationRequest->id,
            [],
            $this->snapshot($item),
            $ip,
        );

        return $item->fresh(['product', 'supplier']);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(
        QuotationRequest $quotationRequest,
        QuotationItem $item,
        array $data,
        Admin $admin,
        ?string $ip = null,
    ): QuotationItem {
        $this->assertEditable($quotationRequest);
        $this->assertBelongsTo($quotationRequest, $item);

        $old = $this->snapshot($item);

        $item = DB::transaction(function () use ($item, $data): QuotationItem {
            $locked = QuotationItem::query()
                ->whereKey($item->id)
                ->lockForUpdate()
                ->firstOrFail();

            $merged = [
                'product_id' => array_key_exists('product_id', $data)
                    ? $data['product_id']
                    : $locked->product_id,
                'product_name' => $data['product_name']
                    ?? ($locked->product_id === null ? $locked->product_name_snapshot : null),
                'quantity' => $data['quantity'] ?? $locked->quantity,
                'unit' => array_key_exists('unit', $data) ? $data['unit'] : $locked->unit_snapshot,
                'sku' => array_key_exists('sku', $data) ? $data['sku'] : $locked->sku_snapshot,
                'supplier_id' => array_key_exists('supplier_id', $data)
                    ? $data['supplier_id']
                    : $locked->supplier_id,
                'display_price' => array_key_exists('display_price', $data)
                    ? $data['display_price']
                    : $locked->display_price,
                'specification' => $locked->specification_snapshot,
            ];

            $attributes = $this->itemSnapshots->adminLineAttributes($merged);

            $locked->update([
                'product_id' => $attributes['product_id'],
                'supplier_id' => $attributes['supplier_id'],
                'product_name_snapshot' => $attributes['product_name_snapshot'],
                'sku_snapshot' => $attributes['sku_snapshot'],
                'unit_snapshot' => $attributes['unit_snapshot'],
                'specification_snapshot' => $attributes['specification_snapshot'],
                'quantity' => $attributes['quantity'],
                'display_price' => $attributes['display_price'],
                'stock_status' => $attributes['stock_status'],
                'is_manual' => $attributes['is_manual'],
            ]);

            return $locked;
        });

        $this->auditLogs->log(
            $admin,
            'quotation_request.item_updated',
            'quotation_request',
            (string) $quotationRequest->id,
            $old,
            $this->snapshot($item->refresh()),
            $ip,
        );

        return $item->fresh(['product', 'supplier']);
    }

    /**
     * Attach or clear the supplier routing on a manual request line.
     *
     * This is allowed on any request (including customer-submitted special
     * requests) because it never changes the customer's snapshot — only which
     * supplier group the Admin contacts.
     */
    public function assignSupplier(
        QuotationRequest $quotationRequest,
        QuotationItem $item,
        ?int $supplierId,
        Admin $admin,
        ?string $ip = null,
    ): QuotationItem {
        $this->assertOpen($quotationRequest);
        $this->assertBelongsTo($quotationRequest, $item);

        if ($item->product_id !== null) {
            throw ValidationException::withMessages([
                'item' => ['Catalog lines take their supplier from the product.'],
            ]);
        }

        $old = ['supplier_id' => $item->supplier_id];

        $item->update(['supplier_id' => $supplierId]);

        $this->auditLogs->log(
            $admin,
            'quotation_request.item_supplier_updated',
            'quotation_request',
            (string) $quotationRequest->id,
            $old,
            ['supplier_id' => $supplierId, 'item_id' => $item->id],
            $ip,
        );

        return $item->fresh(['product', 'supplier']);
    }

    public function remove(
        QuotationRequest $quotationRequest,
        QuotationItem $item,
        Admin $admin,
        ?string $ip = null,
    ): void {
        $this->assertEditable($quotationRequest);
        $this->assertBelongsTo($quotationRequest, $item);

        $old = $this->snapshot($item);

        DB::transaction(function () use ($item): void {
            $item->delete();
        });

        $this->auditLogs->log(
            $admin,
            'quotation_request.item_removed',
            'quotation_request',
            (string) $quotationRequest->id,
            $old,
            [],
            $ip,
        );
    }

    private function assertEditable(QuotationRequest $request): void
    {
        if (! $request->isAdminAuthored()) {
            throw ValidationException::withMessages([
                'quotation_request' => [
                    'Only a request created by an admin can have its original items edited. Create a new request instead.',
                ],
            ]);
        }

        $this->assertOpen($request);
    }

    private function assertOpen(QuotationRequest $request): void
    {
        if (in_array($request->status, [
            QuotationRequestStatus::ACCEPTED,
            QuotationRequestStatus::REJECTED,
            QuotationRequestStatus::CANCELLED,
        ], true)) {
            throw ValidationException::withMessages([
                'quotation_request' => ['A closed request cannot be edited.'],
            ]);
        }
    }

    private function assertBelongsTo(QuotationRequest $request, QuotationItem $item): void
    {
        if ((int) $item->quotation_request_id !== (int) $request->id) {
            throw ValidationException::withMessages([
                'item' => ['That item does not belong to this quotation request.'],
            ]);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshot(QuotationItem $item): array
    {
        return [
            'id' => $item->id,
            'product_id' => $item->product_id,
            'supplier_id' => $item->supplier_id,
            'product_name_snapshot' => $item->product_name_snapshot,
            'sku_snapshot' => $item->sku_snapshot,
            'unit_snapshot' => $item->unit_snapshot,
            'specification_snapshot' => $item->specification_snapshot,
            'quantity' => $item->quantity,
            'display_price' => $item->display_price,
            'is_manual' => $item->is_manual,
        ];
    }
}
