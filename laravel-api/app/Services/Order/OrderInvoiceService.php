<?php

namespace App\Services\Order;

use App\Enums\InvoiceStatus;
use App\Enums\OrderStatus;
use App\Models\Admin;
use App\Models\Order;
use App\Models\OrderInvoice;
use App\Services\Audit\AuditLogService;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Issues, voids and resolves order invoices.
 *
 * An invoice is created once per order when the supplier confirms it. The
 * row snapshots the customer, delivery address, items and totals so the
 * document stays immutable; voiding a cancelled order keeps the document
 * downloadable for audit but marks it VOID.
 */
class OrderInvoiceService
{
    /**
     * Statuses where an invoice may still be issued (order was confirmed).
     *
     * @var list<OrderStatus>
     */
    private const ISSUABLE_STATUSES = [
        OrderStatus::ORDER_CONFIRMED,
        OrderStatus::PREPARING,
        OrderStatus::READY_TO_SHIP,
        OrderStatus::OUT_FOR_DELIVERY,
        OrderStatus::DELIVERED,
        OrderStatus::COMPLETED,
        OrderStatus::DELIVERY_FAILED,
        OrderStatus::RETURNED,
    ];

    public function __construct(
        private readonly OrderNumberGenerator $numbers,
        private readonly OrderInvoicePdfService $pdf,
        private readonly AuditLogService $auditLogs,
    ) {}

    /**
     * Issue (or return the existing) invoice for a confirmed order.
     *
     * Rendering failures are reported but never bubble up: the order
     * confirmation must not be rolled back because a PDF could not be
     * written. The admin can retry through the generate endpoint.
     */
    public function issueFor(Order $order, ?Admin $admin = null, ?string $ip = null): OrderInvoice
    {
        $order->loadMissing(['items.product']);

        $invoice = OrderInvoice::query()->where('order_id', $order->id)->first();

        if ($invoice === null) {
            if (! in_array($order->order_status, self::ISSUABLE_STATUSES, true)) {
                throw ValidationException::withMessages([
                    'order' => ['An invoice can only be issued for a confirmed order.'],
                ]);
            }

            $invoice = OrderInvoice::create($this->snapshot($order, $admin));
            $created = true;
        } else {
            $created = false;
        }

        if (! $this->pdf->exists($invoice)) {
            try {
                $this->pdf->generate($invoice);
            } catch (Throwable $exception) {
                report($exception);
            }
        }

        $invoice->refresh();

        if ($created && $admin !== null) {
            $this->auditLogs->log(
                $admin,
                'INVOICE_ISSUED',
                'order',
                (string) $order->id,
                [],
                [
                    'invoice_number' => $invoice->invoice_number,
                    'total_amount' => $invoice->total_amount,
                ],
                $ip,
            );
        }

        return $invoice;
    }

    /**
     * Mark the order's invoice VOID and re-render it with a void watermark.
     */
    public function voidFor(Order $order, ?Admin $admin = null, ?string $ip = null): ?OrderInvoice
    {
        $invoice = OrderInvoice::query()->where('order_id', $order->id)->first();

        if ($invoice === null) {
            return null;
        }

        if ($invoice->status === InvoiceStatus::VOID) {
            return $invoice;
        }

        $invoice->forceFill([
            'status' => InvoiceStatus::VOID->value,
            'voided_at' => now(),
        ])->save();

        try {
            $this->pdf->generate($invoice);
        } catch (Throwable $exception) {
            report($exception);
        }

        if ($admin !== null) {
            $this->auditLogs->log(
                $admin,
                'INVOICE_VOIDED',
                'order',
                (string) $order->id,
                ['invoice_status' => InvoiceStatus::ISSUED->value],
                [
                    'invoice_status' => InvoiceStatus::VOID->value,
                    'invoice_number' => $invoice->invoice_number,
                ],
                $ip,
            );
        }

        return $invoice->refresh();
    }

    /**
     * Resolve the private invoice path and download name for an authorized
     * admin or owning customer. Regenerates a missing file on demand.
     *
     * @return array{path: string, file_name: string}|null
     */
    public function download(Order $order): ?array
    {
        $invoice = OrderInvoice::query()->where('order_id', $order->id)->first();

        if ($invoice === null || ! $invoice->isDownloadable()) {
            return null;
        }

        return [
            'path' => $this->pdf->ensureGenerated($invoice),
            'file_name' => $this->pdf->fileName($invoice),
        ];
    }

    /**
     * Snapshot the order into a new invoice row.
     *
     * @return array<string, mixed>
     */
    private function snapshot(Order $order, ?Admin $admin): array
    {
        return [
            'order_id' => $order->id,
            'invoice_number' => $this->numbers->invoiceNumber($order),
            'status' => InvoiceStatus::ISSUED->value,
            'issued_at' => now(),
            'customer_name' => $order->customer_name,
            'company_name' => $order->company_name,
            'phone' => $order->phone,
            'email' => $order->email,
            'delivery_address' => $order->delivery_address,
            'city' => $order->city,
            'township' => $order->township,
            'landmark' => $order->landmark,
            'subtotal' => $order->subtotal,
            'discount' => $order->discount,
            'delivery_fee' => $order->delivery_fee,
            'service_fee_percentage' => $order->service_fee_percentage,
            'service_fee' => $order->service_fee,
            'total_amount' => $order->total_amount,
            'currency' => 'MMK',
            'items' => $order->items->map(static fn ($item): array => [
                'product_name' => $item->product_name_snapshot,
                'sku' => $item->sku_snapshot,
                'unit' => $item->unit_snapshot ?? $item->product?->unit,
                'specification' => $item->specification_snapshot,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'discount' => $item->discount,
                'line_total' => $item->line_total,
            ])->values()->all(),
            'generated_by' => $admin?->id,
            'note' => null,
        ];
    }
}
