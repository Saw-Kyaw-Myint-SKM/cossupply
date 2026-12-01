<?php

namespace App\Services\Order;

use App\Models\CashPayment;
use App\Models\Order;
use App\Services\Pdf\PdfBrand;
use App\Services\Setting\SettingService;
use DateTimeInterface;

/**
 * Builds the HTML body of the COD cash receipt.
 *
 * Split from {@see CashReceiptPdfService} so content can be asserted without
 * parsing the binary PDF. The layout follows the quotation and invoice PDFs —
 * same header, cyan section labels, cyan rule under the masthead, bordered
 * totals and a generated footer — so the three documents read as one family.
 * The receipt adds its own focal point: a full-width "paid" panel that states
 * the collected amount and stamps the document PAID IN FULL.
 *
 * mPDF owns wrapping, page breaks and Burmese shaping.
 */
class CashReceiptPdfTemplate
{
    private const CYAN = '#008ecc';

    private const CYAN_SOFT = '#f2fafd';

    private const INK = '#1a1a1a';

    private const MUTED = '#5c5c5c';

    private const SUBTLE = '#8c8c8c';

    private const LINE = '#d4d4d4';

    private const RULE = '#ebebeb';

    public function __construct(
        private readonly SettingService $settings,
        private readonly PdfBrand $brand,
    ) {}

    public function html(CashPayment $payment, Order $order, DateTimeInterface $generatedAt): string
    {
        $companyName = (string) $this->settings->get('company_name', 'CoSupply');
        $companyPhone = (string) $this->settings->get('company_phone', '');
        $companyEmail = (string) $this->settings->get('company_email', '');
        $companyAddress = (string) $this->settings->get('company_address', '');

        $customerBlock = '';
        foreach ([
            'Name' => $payment->customer_name ?? $order->customer_name,
            'Company' => $order->company_name,
            'Phone' => $order->phone,
            'Email' => $order->email,
        ] as $label => $value) {
            $value = trim((string) $value);

            if ($value !== '') {
                $customerBlock .= sprintf(
                    '<tr><td class="kv-label" style="width:60px;">%s&nbsp;:&nbsp;&nbsp;</td><td class="kv-value">%s</td></tr>',
                    $this->e($label),
                    $this->e($value),
                );
            }
        }

        $deliveryLines = array_values(array_filter([
            $order->delivery_address,
            $order->landmark,
            $order->township !== null ? $order->township.', '.$order->city : $order->city,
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
        foreach ($order->items as $index => $item) {
            $details = array_values(array_filter([
                $item->sku_snapshot !== null ? 'SKU '.$item->sku_snapshot : null,
                $item->specification_snapshot,
            ]));

            $detailHtml = '';
            foreach ($details as $detail) {
                $detailHtml .= '<div class="item-detail">'.$this->e($detail).'</div>';
            }

            $unit = trim((string) ($item->unit_snapshot ?? ''));
            if ($unit === '') {
                $unit = trim((string) ($item->product?->unit ?? ''));
            }

            $itemRows .= '<tr>'
                .'<td class="num">'.($index + 1).'</td>'
                .'<td><span class="item-name">'.$this->e((string) $item->product_name_snapshot).'</span>'
                .$detailHtml.'</td>'
                .'<td class="right muted">'.$this->e((string) $item->quantity).'</td>'
                .'<td class="uom muted">'.$this->e($unit !== '' ? $unit : '—').'</td>'
                .'<td class="right muted">'.$this->e($this->money((int) $item->unit_price)).'</td>'
                .'<td class="right amount">'.$this->e($this->money((int) $item->line_total)).'</td>'
                .'</tr>';
        }

        $totalsRows = '';
        foreach ([
            ['Subtotal', (int) $order->subtotal, false],
            ['Discount', (int) $order->discount, false],
            ['Delivery fee', (int) $order->delivery_fee, false],
            [sprintf('Service fee (%d%%)', $order->service_fee_percentage), (int) $order->service_fee, false],
            ['TOTAL (COD)', (int) $order->total_amount, true],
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

        $paidMeta = implode('  ·  ', array_values(array_filter([
            'Cash on Delivery',
            $payment->received_by !== null ? 'Received by '.$payment->received_by : null,
            $payment->collected_at?->format('d M Y H:i'),
        ])));

        $paidPanel = '<table class="paid">'
            .'<tr>'
            .'<td class="paid-main">'
            .'<div class="paid-label">Amount collected</div>'
            .'<div class="paid-amount">'.$this->e($this->money((int) $payment->amount_collected)).'</div>'
            .'</td>'
            .'<td class="paid-stamp">PAID IN FULL</td>'
            .'</tr>'
            .'<tr>'
            .'<td colspan="2" class="paid-meta">'.$this->e($paidMeta).'</td>'
            .'</tr>'
            .'</table>';

        $noteBlock = '';
        if ($payment->note !== null && $payment->note !== '') {
            $noteBlock = '<div class="section">'
                .'<div class="section-rule"></div>'
                .'<div class="section-title">NOTE</div>'
                .'<p class="section-paragraph">'.$this->e($payment->note).'</p>'
                .'</div>';
        }

        $generatedLine = sprintf(
            'Generated by %s on %s.',
            $companyName,
            $generatedAt->format('d M Y, H:i'),
        );

        $watermark = $this->brand->backgroundDataUri();
        $watermarkStyle = $watermark !== null
            ? ' style="background-image: url(\''.$watermark.'\'); background-repeat: no-repeat; background-position: center center;"'
            : '';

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
            .'<div class="doc-type">CASH RECEIPT</div>'
            .'<div class="doc-number">'.$this->e((string) $payment->receipt_number).'</div>'
            .'<div class="small">Order '.$this->e((string) $order->order_number).'</div>'
            .'<div class="small">Issued '.$this->e($payment->collected_at?->format('d M Y H:i') ?? $generatedAt->format('d M Y H:i')).'</div>'
            .'</td>'
            .'</tr></table>'
            .'<div class="rule-cyan"></div>'

            // Parties
            .'<table class="parties"><tr>'
            .'<td class="party-left">'
            .'<div class="section-label">RECEIVED FROM</div>'
            .($customerBlock !== '' ? '<table class="kv">'.$customerBlock.'</table>' : '')
            .'</td>'
            .'<td class="party-right">'
            .'<div class="section-label">DELIVERY DETAILS</div>'
            .$deliveryBlock
            .'</td>'
            .'</tr></table>'
            .'<div class="rule-line"></div>'

            // Items — the brand watermark sits behind this table only
            .'<div class="items-wrap"'.$watermarkStyle.'>'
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
            .'</div>'
            .'<div class="rule-cyan-thin"></div>'

            // Totals
            .$totals

            // Payment received
            .'<div class="section">'
            .'<div class="section-rule"></div>'
            .'<div class="section-title">PAYMENT RECEIVED</div>'
            .$paidPanel
            .'</div>'

            .$noteBlock

            .'<div class="disclaimer">This receipt confirms full cash payment for the delivered order. Partial payment is not accepted.</div>'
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
        $cyanSoft = self::CYAN_SOFT;
        $ink = self::INK;
        $muted = self::MUTED;
        $subtle = self::SUBTLE;
        $line = self::LINE;
        $rule = self::RULE;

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
.items-wrap { padding: 2px 0; }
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
.section-title { font-size: 12pt; font-weight: bold; color: {$cyan}; margin-bottom: 6px; }
.section-paragraph { font-size: 9pt; color: {$ink}; margin: 0 0 4px 0; }
.paid { width: 100%; border: 0.75px solid {$cyan}; background-color: {$cyanSoft}; }
.paid-main { padding: 10px 12px 9px 12px; vertical-align: middle; }
.paid-label { font-size: 8pt; color: {$muted}; margin-bottom: 1px; }
.paid-amount { font-size: 17pt; font-weight: bold; color: {$cyan}; line-height: 1.15; }
.paid-stamp { width: 34%; background-color: {$cyan}; color: #ffffff; text-align: center; vertical-align: middle; font-size: 8pt; font-weight: bold; letter-spacing: 1.2px; }
.paid-meta { border-top: 0.5px solid #cfe8f4; padding: 6px 12px 7px 12px; font-size: 8pt; color: {$muted}; }
.disclaimer { margin-top: 22px; font-size: 8pt; color: {$muted}; }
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
