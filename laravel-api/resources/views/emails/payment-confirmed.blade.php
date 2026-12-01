@extends('emails.layout')

@section('preheader')
    Payment received for order {{ $order->order_number }}. Thank you.
@endsection

@section('content')
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#008ecc;">
        Order {{ $order->order_number }}
    </p>

    <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
        Payment confirmed
    </h1>

    <p style="margin:0 0 20px;color:#5c5c5c;">
        Dear {{ $order->customer_name }}, we have received the full cash on delivery payment for your order.
        It is now complete.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;background:#f7f9fa;border:1px solid #ebebeb;border-radius:10px;">
        <tr>
            <td style="padding:16px 18px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:13px;line-height:1.6;border-collapse:collapse;">
                    <tr>
                        <td style="padding:3px 0;color:#5c5c5c;">Amount paid</td>
                        <td align="right" style="padding:3px 0;font-weight:700;color:#1a1a1a;white-space:nowrap;">{{ number_format($order->total_amount) }} MMK</td>
                    </tr>
                    @if ($order->cashPayment?->receipt_number)
                        <tr>
                            <td style="padding:3px 0;color:#5c5c5c;">Receipt number</td>
                            <td align="right" style="padding:3px 0;color:#1a1a1a;">{{ $order->cashPayment->receipt_number }}</td>
                        </tr>
                    @endif
                    <tr>
                        <td style="padding:10px 0 0;border-top:1px solid #d4d4d4;font-weight:700;color:#1a1a1a;">Status</td>
                        <td align="right" style="padding:10px 0 0;border-top:1px solid #d4d4d4;font-weight:700;color:#008ecc;">Paid in full</td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    <p style="margin:0;color:#5c5c5c;">
        Your receipt is available from the order page in your CoSupply account.
    </p>

    <p style="margin:22px 0 0;color:#1a1a1a;">Thank you for your business,<br><strong>CoSupply</strong></p>
@endsection
