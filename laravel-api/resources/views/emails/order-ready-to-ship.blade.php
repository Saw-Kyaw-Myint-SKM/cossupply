@extends('emails.layout')

@section('preheader')
    Order {{ $order->order_number }} is packed and ready to ship.
@endsection

@section('content')
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#008ecc;">
        Order {{ $order->order_number }}
    </p>

    <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
        Your order is ready to ship
    </h1>

    <p style="margin:0 0 20px;color:#5c5c5c;">
        Dear {{ $order->customer_name }}, your order has been packed and is ready to hand over to our delivery partner. We will let you know as soon as it is on the way.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;background:#f0f8fd;border:1px solid #cfe8f7;border-radius:10px;">
        <tr>
            <td style="padding:16px 18px;">
                <div style="font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#008ecc;">Cash on delivery</div>
                <div style="margin-top:4px;font-size:22px;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
                    {{ number_format($order->total_amount) }} MMK
                </div>
                <div style="margin-top:4px;font-size:12px;color:#5c5c5c;">
                    Please prepare the full amount in cash. Partial payment is not accepted.
                </div>
            </td>
        </tr>
    </table>

    <p style="margin:0 0 18px;color:#5c5c5c;">
        <span style="display:block;margin-bottom:3px;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#8c8c8c;">Delivering to</span>
        {{ $order->delivery_address }}, {{ $order->township ? $order->township.', ' : '' }}{{ $order->city }}
        @if ($order->landmark)
            <span style="display:block;margin-top:2px;font-size:12px;color:#8c8c8c;">Landmark: {{ $order->landmark }}</span>
        @endif
    </p>

    <p style="margin:0;color:#5c5c5c;">
        If you need to change anything, please contact us before the delivery starts.
    </p>

    <p style="margin:22px 0 0;color:#1a1a1a;">Thank you,<br><strong>CoSupply</strong></p>
@endsection
