@extends('emails.layout')

@section('preheader')
    Order {{ $order->order_number }} is confirmed and being prepared.
@endsection

@section('content')
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#008ecc;">
        Order {{ $order->order_number }}
    </p>

    <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
        Your order is confirmed
    </h1>

    <p style="margin:0 0 22px;color:#5c5c5c;">
        Dear {{ $order->customer_name }}, your order is confirmed with the supplier and is now being prepared.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;background:#f7f9fa;border:1px solid #ebebeb;border-radius:10px;">
        <tr>
            <td style="padding:16px 18px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:13px;line-height:1.6;border-collapse:collapse;">
                    <tr>
                        <td style="padding:3px 0;color:#5c5c5c;">Items</td>
                        <td align="right" style="padding:3px 0;color:#1a1a1a;">{{ $order->items->count() }}</td>
                    </tr>
                    <tr>
                        <td style="padding:10px 0 0;border-top:1px solid #d4d4d4;font-weight:700;color:#1a1a1a;">Total (COD)</td>
                        <td align="right" style="padding:10px 0 0;border-top:1px solid #d4d4d4;font-size:17px;font-weight:800;color:#008ecc;white-space:nowrap;">
                            {{ number_format($order->total_amount) }} MMK
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    <p style="margin:0 0 18px;color:#5c5c5c;">
        <span style="display:block;margin-bottom:3px;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#8c8c8c;">Delivery address</span>
        {{ $order->delivery_address }}, {{ $order->township ? $order->township.', ' : '' }}{{ $order->city }}
    </p>

    <p style="margin:0 0 22px;color:#5c5c5c;">
        We will email you again when the order leaves for delivery. Payment is full cash on delivery.
    </p>

    <p style="margin:0;color:#1a1a1a;">Thank you,<br><strong>CoSupply</strong></p>
@endsection
