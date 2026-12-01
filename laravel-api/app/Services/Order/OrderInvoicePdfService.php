<?php

namespace App\Services\Order;

use App\Enums\InvoiceStatus;
use App\Models\Order;
use App\Models\OrderInvoice;
use App\Services\Pdf\PdfRenderer;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * Renders the private order invoice into local (non-public) storage.
 *
 * The file path is stored on `order_invoices.file_path` and is never exposed
 * to clients; downloads go through authorization-protected routes.
 */
class OrderInvoicePdfService
{
    /**
     * Marker written into the PDF metadata. Bumping it makes previously
     * rendered invoices regenerate so they pick up the current layout.
     */
    private const TEMPLATE_VERSION = 'cosupply-invoice-v2';

    public function __construct(
        private readonly OrderInvoicePdfTemplate $template,
        private readonly PdfRenderer $renderer,
    ) {}

    /**
     * The download file name shown to the customer/admin.
     */
    public function fileName(OrderInvoice $invoice): string
    {
        return sprintf('%s.pdf', $this->safeSegment($invoice->invoice_number, 'invoice'));
    }

    /**
     * Whether a rendered file already exists for this invoice.
     */
    public function exists(OrderInvoice $invoice): bool
    {
        $path = $invoice->file_path;

        return $path !== null && $path !== '' && Storage::disk('local')->exists($path);
    }

    /**
     * Regenerate the invoice when it is missing or was written by an older
     * engine that could not draw Burmese text.
     */
    public function ensureGenerated(OrderInvoice $invoice): string
    {
        $existing = $invoice->file_path;

        if ($existing !== null && $existing !== '' && $this->isCurrentFormat($existing)) {
            return $existing;
        }

        return $this->generate($invoice);
    }

    /**
     * Whether the stored file is a PDF rendered by the current engine.
     */
    private function isCurrentFormat(string $path): bool
    {
        $disk = Storage::disk('local');

        if (! $disk->exists($path)) {
            return false;
        }

        $contents = $disk->get($path);

        if (! is_string($contents)) {
            return false;
        }

        // mPDF writes the subject as UTF-16BE, so look for both encodings.
        $marker = self::TEMPLATE_VERSION;
        $encodedMarker = mb_convert_encoding($marker, 'UTF-16BE', 'UTF-8');

        return str_starts_with($contents, '%PDF-')
            && str_contains($contents, '/Contents')
            && str_contains($contents, '/FontFile2')
            && (str_contains($contents, $marker) || str_contains($contents, $encodedMarker));
    }

    /**
     * Render and store the invoice, updating the invoice file path.
     */
    public function generate(OrderInvoice $invoice): string
    {
        $invoice->loadMissing('order');

        $order = $invoice->order;

        if (! $order instanceof Order) {
            throw new RuntimeException('The invoice has no order to render.');
        }

        $generatedAt = now();
        $watermark = $invoice->status === InvoiceStatus::VOID ? 'VOID' : null;

        $pdf = $this->renderer->render(
            $this->template->html($invoice, $generatedAt),
            $this->template->footer($generatedAt),
            $watermark,
            self::TEMPLATE_VERSION,
        );

        $path = sprintf(
            'invoices/%s/%s.pdf',
            $this->safeSegment($order->order_number, 'order'),
            $this->safeSegment($invoice->invoice_number, 'invoice'),
        );

        if (! Storage::disk('local')->put($path, $pdf)) {
            throw new RuntimeException('The invoice could not be written to private storage.');
        }

        $invoice->forceFill(['file_path' => $path])->save();

        return $path;
    }

    /**
     * Keep stored paths predictable and free of traversal characters.
     */
    private function safeSegment(?string $value, string $fallback): string
    {
        $safe = preg_replace('/[^A-Za-z0-9_-]/', '_', (string) $value) ?? '';

        return $safe !== '' ? $safe : $fallback;
    }
}
