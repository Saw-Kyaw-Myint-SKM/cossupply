<?php

namespace App\Services\Order;

use App\Enums\InvoiceStatus;
use App\Models\OrderInvoice;
use App\Services\Pdf\PdfBrand;
use App\Services\Setting\SettingService;
use DateTimeInterface;

/**
 * Builds the HTML body of an order invoice.
 *
 * The invoice bills the order before payment: it reads only the snapshot
 * stored on the invoice row, never the live order, so an issued document is
 * immutable. The layout follows the quotation PDF so every CoSupply document
 * shares the same typography and cyan accent. mPDF owns wrapping, page breaks
 * and Burmese shaping.
 */
class OrderInvoicePdfTemplate
{
    private const CYAN = '#008ecc';

    private const INK = '#1a1a1a';

    private const MUTED = '#5c5c5c';

    private const SUBTLE = '#8c8c8c';

    private const LINE = '#d4d4d4';

    private const RULE = '#ebebeb';

    private const DANGER = '#b91c1c';

    public function __construct(
        private readonly SettingService $settings,
        private readonly PdfBrand $brand,
    ) {}

    public function html(OrderInvoice $invoice, DateTimeInterface $generatedAt): string
    {
        $companyName = (string) $this->settings->get('company_name', 'CoSupply');
        $companyPhone = (string) $this->settings->get('company_phone', '');
        $companyEmail = (string) $this->settings->get('company_email', '');
        $companyAddress = (string) $this->settings->get('company_address', '');

        $customerRows = [];

        foreach ([
            'Name' => $invoice->customer_name,
            'Company' => $invoice->company_name,
            'Phone' => $invoice->phone,
            'Email' => $invoice->email,
        ] as $label => $value) {
            $value = trim((string) $value);

            if ($value !== '') {
                $customerRows[] = [$label, $value];
            }
        }

        $customerLabelWidth = '60px';

        $customerBlock = '';
        foreach ($customerRows as [$label, $value]) {
            $customerBlock .= sprintf(
                '<tr><td class="kv-label" style="width:%s;">%s&nbsp;:&nbsp;&nbsp;</td><td class="kv-value">%s</td></tr>',
                $customerLabelWidth,
                $this->e($label),
                $this->e($value),
            );
        }

        $deliveryLines = array_values(array_filter([
            $invoice->delivery_address,
            $invoice->landmark,
            $invoice->township !== null ? $invoice->township.', '.$invoice->city : $invoice->city,
            'Payment: Cash on Delivery',
        ]));

        $deliveryBlock = '';
        foreach ($deliveryLines as $index => $line) {
            $deliveryBlock .= sprintf(
                '<div class="%s">%s</div>',
                $index === 0 ? 'delivery-primary' : 'delivery-line',
                $this->e((string) $line),
            );
        }

        $itemRows = '';
        foreach (array_values((array) $invoice->items) as $index => $item) {
            $item = is_array($item) ? $item : [];

            $details = array_values(array_filter([
                isset($item['sku']) && $item['sku'] !== null ? 'SKU '.$item['sku'] : null,
                $item['specification'] ?? null,
                isset($item['discount']) && (int) $item['discount'] > 0
                    ? 'Line discount '.$this->money((int) $item['discount'])
                    : null,
            ]));

            $detailHtml = '';
            foreach ($details as $detail) {
                $detailHtml .= '<div class="item-detail">'.$this->e((string) $detail).'</div>';
            }

            $unit = trim((string) ($item['unit'] ?? ''));

            $itemRows .= '<tr>'
                .'<td class="num">'.($index + 1).'</td>'
                .'<td><span class="item-name">'.$this->e((string) ($item['product_name'] ?? '')).'</span>'
                .$detailHtml.'</td>'
                .'<td class="right muted">'.$this->e((string) ($item['quantity'] ?? '')).'</td>'
                .'<td class="uom muted">'.$this->e($unit !== '' ? $unit : '—').'</td>'
                .'<td class="right muted">'.$this->e($this->money((int) ($item['unit_price'] ?? 0))).'</td>'
                .'<td class="right amount">'.$this->e($this->money((int) ($item['line_total'] ?? 0))).'</td>'
                .'</tr>';
        }

        $totalsRows = '';
        foreach ([
            ['Subtotal', (int) $invoice->subtotal, false],
            ['Discount', (int) $invoice->discount, false],
            ['Delivery fee', (int) $invoice->delivery_fee, false],
            [sprintf('Service fee (%d%%)', $invoice->service_fee_percentage), (int) $invoice->service_fee, false],
            ['TOTAL (COD)', (int) $invoice->total_amount, true],
        ] as [$label, $amount, $grand]) {
            $totalsRows .= '<tr'.($grand ? ' class="t-grand"' : '').'>'
                .'<td class="t-label">'.$this->e($label).'</td>'
                .'<td class="t-value">'.$this->e($this->money($amount)).'</td>'
                .'</tr>';
        }

        $totals = '<table class="totals-wrap"><tr>'
            .'<td class="totals-spacer"><span class="amounts-note">All amounts in MMK</span></td>'
            .'<td class="totals-cell"><table class="totals">'.$totalsRows.'</table></td>'
            .'</tr></table>';

        $termsRows = '';
        foreach ([
            ['Payment method', 'Cash on Delivery'],
            ['Amount due', $this->money((int) $invoice->total_amount)],
            ['Order number', (string) $invoice->order?->order_number ?? '—'],
            ['Invoice status', $invoice->status->value],
            ['Issued at', $invoice->issued_at->format('d M Y H:i')],
        ] as [$label, $value]) {
            $termsRows .= '<tr>'
                .'<td class="p-label">'.$this->e($label).'</td>'
                .'<td class="p-value'.($label === 'Amount due' ? ' p-strong' : '').'">'
                .$this->e($value).'</td>'
                .'</tr>';
        }

        $noteBlock = '';
        if ($invoice->note !== null && $invoice->note !== '') {
            $noteBlock = '<div class="section">'
                .'<div class="section-rule"></div>'
                .'<div class="section-title">NOTE</div>'
                .'<p class="section-paragraph">'.$this->e($invoice->note).'</p>'
                .'</div>';
        }

        $voidBanner = $invoice->status === InvoiceStatus::VOID
            ? '<div class="void-banner">VOID — this order was cancelled</div>'
            : '';

        $generatedLine = sprintf(
            'Generated by %s on %s.',
            $companyName,
            $generatedAt->format('d M Y, H:i'),
        );

        return '<!DOCTYPE html>'
            .'<html lang="en"><head><meta charset="utf-8">'
            .'<style>'.$this->styles().'</style>'
            .'</head><body>'

            // Header
            .'<table class="head"><tr>'
            .'<td class="head-left">'
            .$this->brand->header($companyName)
            .($companyAddress !== '' ? '<div class="small">'.$this->e($companyAddress).'</div>' : '')
            .'<div class="small">'.$this->e(trim($companyPhone.'  '.$companyEmail)).'</div>'
            .'</td>'
            .'<td class="head-right">'
            .'<div class="doc-type">INVOICE</div>'
            .'<div class="doc-number">'.$this->e((string) $invoice->invoice_number).'</div>'
            .'<div class="small">Order '.$this->e((string) $invoice->order?->order_number).'</div>'
            .'<div class="small">Issued '.$this->e($invoice->issued_at->format('d M Y H:i')).'</div>'
            .'</td>'
            .'</tr></table>'
            .'<div class="rule-cyan"></div>'
            .$voidBanner

            // Parties
            .'<table class="parties"><tr>'
            .'<td class="party-left">'
            .'<div class="section-label">BILL TO</div>'
            .($customerBlock !== '' ? '<table class="kv">'.$customerBlock.'</table>' : '')
            .'</td>'
            .'<td class="party-right">'
            .'<div class="section-label">DELIVERY DETAILS</div>'
            .$deliveryBlock
            .'</td>'
            .'</tr></table>'
            .'<div class="rule-line"></div>'

            // Items
            .'<table class="items">'
            .'<thead><tr>'
            .'<th class="col-num">#</th>'
            .'<th class="col-item">ITEM</th>'
            .'<th class="col-qty" style="text-align:right;">QTY</th>'
            .'<th class="col-uom" style="text-align:center;">UNIT</th>'
            .'<th class="col-unit" style="text-align:right;">UNIT PRICE</th>'
            .'<th class="col-amount" style="text-align:right;">LINE TOTAL</th>'
            .'</tr></thead>'
            .'<tbody>'.$itemRows.'</tbody>'
            .'</table>'
            .'<div class="rule-cyan-thin"></div>'

            // Totals
            .$totals

            // Payment terms
            .'<div class="section">'
            .'<div class="section-rule"></div>'
            .'<div class="section-title">PAYMENT TERMS</div>'
            .'<table class="payment">'.$termsRows.'</table>'
            .'</div>'

            .$noteBlock

            .'<div class="disclaimer">This invoice bills the order total and is payable in full by cash on delivery. '
            .'The cash receipt is issued separately once payment is collected.</div>'

            .'<div class="generated">'.$this->e($generatedLine).'</div>'
            .'</body></html>';
    }

    /**
     * Footer HTML injected by the renderer so page numbers stay native.
     */
    public function footer(DateTimeInterface $generatedAt): string
    {
        return '<div class="page-footer">Page {PAGENO} of {nbpg}  |  Generated '
            .$this->e($generatedAt->format('d M Y H:i')).'</div>';
    }

    private function styles(): string
    {
        $cyan = self::CYAN;
        $ink = self::INK;
        $muted = self::MUTED;
        $subtle = self::SUBTLE;
        $line = self::LINE;
        $rule = self::RULE;
        $danger = self::DANGER;

        return <<<CSS
body { font-family: dejavusans; color: {$ink}; font-size: 9pt; line-height: 1.35; }
table { border-collapse: collapse; width: 100%; }
.head td { vertical-align: top; padding: 0; }
.head-left { width: 55%; }
.head-right { width: 45%; text-align: right; }
.brand { font-size: 20pt; font-weight: bold; color: {$cyan}; line-height: 1.1; }
.brand-logo-wrap { line-height: 0; margin-bottom: 4px; }
.doc-type { font-size: 16pt; font-weight: bold; color: {$muted}; line-height: 1.1; }
.doc-number { font-size: 9.5pt; font-weight: bold; color: {$cyan}; margin-top: 2px; }
.small { font-size: 8.5pt; color: {$muted}; }
.rule-cyan { border-top: 1.5px solid {$cyan}; margin: 8px 0 14px 0; }
.rule-cyan-thin { border-top: 0.75px solid {$cyan}; margin: 6px 0 0 0; }
.rule-line { border-top: 0.5px solid {$line}; margin: 12px 0 14px 0; }
.void-banner { margin: 0 0 12px 0; padding: 6px 8px; border: 0.75px solid {$danger}; background-color: #fef2f2; color: {$danger}; font-weight: bold; text-align: center; letter-spacing: 1px; }
.parties td { vertical-align: top; padding: 0; }
.party-left { width: 48%; padding-right: 10px; }
.party-right { width: 52%; }
.section-label { font-size: 8pt; font-weight: bold; color: {$cyan}; margin-bottom: 6px; }
.kv { width: 100%; }
.kv td { padding: 0 0 3px 0; vertical-align: top; }
.kv-label { font-size: 8.5pt; color: {$muted}; white-space: nowrap; padding-right: 6px; text-align: right; }
.kv-value { font-size: 9.5pt; color: {$ink}; }
.delivery-primary { font-size: 9.5pt; font-weight: bold; color: {$ink}; margin-bottom: 3px; }
.delivery-line { font-size: 8.5pt; color: {$muted}; margin-bottom: 3px; }
.items { width: 100%; }
.items th { font-size: 8pt; font-weight: bold; color: {$cyan}; padding: 0 4px 5px 4px; border-bottom: 0.5px solid {$line}; text-align: left; }
.items td { font-size: 9.5pt; padding: 6px 4px; vertical-align: top; border-bottom: 0.25px solid {$rule}; }
.items tr { page-break-inside: avoid; }
.col-num { width: 5%; }
.col-item { width: 38%; }
.col-qty { width: 7%; text-align: right; }
.col-uom { width: 9%; }
.col-unit { width: 19%; text-align: right; }
.col-amount { width: 22%; text-align: right; }
.num { color: {$muted}; }
.right { text-align: right; }
.muted { color: {$muted}; }
.items td.uom { padding-left: 4px; text-align: center; }
.amount { color: {$ink}; font-weight: bold; }
.item-name { font-size: 9.5pt; color: {$ink}; }
.item-detail { font-size: 7.5pt; color: {$subtle}; margin-top: 2px; }
.totals-wrap { margin-top: 8px; }
.totals-wrap td { vertical-align: top; padding: 0; }
.totals-spacer { width: 55%; }
.amounts-note { font-size: 8pt; font-style: italic; color: {$subtle}; }
.totals-cell { width: 45%; }
.totals { width: 100%; border: 0.75px solid {$line}; }
.totals td { font-size: 9pt; padding: 4px 6px; }
.t-label { color: {$muted}; }
.t-value { text-align: right; color: {$ink}; }
.t-grand td { color: {$cyan}; font-weight: bold; font-size: 11pt; border-top: 0.5px solid {$cyan}; padding-top: 6px; }
.section { margin-top: 16px; page-break-inside: avoid; }
.section-rule { border-top: 0.75px solid {$subtle}; margin-bottom: 8px; }
.section-title { font-size: 12pt; font-weight: bold; color: {$cyan}; margin-bottom: 4px; }
.section-paragraph { font-size: 9pt; color: {$ink}; margin: 0 0 4px 0; }
.payment { width: 100%; }
.payment td { font-size: 9pt; padding: 2px 0; vertical-align: top; }
.p-label { width: 30%; color: {$muted}; }
.p-value { color: {$ink}; }
.p-strong { font-weight: bold; }
.disclaimer { margin-top: 16px; font-size: 8pt; color: {$muted}; }
.generated { margin-top: 18px; padding-top: 8px; border-top: 0.5px solid {$rule}; text-align: center; font-size: 7.5pt; color: {$subtle}; }
.page-footer { border-top: 0.5px solid {$rule}; padding-top: 4px; text-align: center; font-size: 7.5pt; color: {$subtle}; }
CSS;
    }

    private function money(int $amount): string
    {
        return number_format($amount).' MMK';
    }

    /**
     * Escape text for HTML while keeping UTF-8 (Myanmar) characters intact.
     */
    private function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
