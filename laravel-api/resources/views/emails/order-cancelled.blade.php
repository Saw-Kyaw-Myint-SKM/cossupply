@extends('emails.layout')

@section('preheader')
    Order {{ $order->order_number }} has been cancelled.
@endsection

@section('content')
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#008ecc;">
        Order {{ $order->order_number }}
    </p>

    <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
        Your order has been cancelled
    </h1>

    <p style="margin:0 0 20px;color:#5c5c5c;">
        Dear {{ $order->customer_name }}, order {{ $order->order_number }} has been cancelled.
        No payment is due for this order.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;background:#f7f9fa;border:1px solid #ebebeb;border-radius:10px;">
        <tr>
            <td style="padding:16px 18px;font-size:13px;line-height:1.6;color:#5c5c5c;">
                If you did not expect this, or you would like to place a new request, please contact our team.
                We are happy to help you find the items you need.
            </td>
        </tr>
    </table>

    <p style="margin:0;color:#5c5c5c;">
        You can start a new quotation request at any time from your CoSupply account.
    </p>

    <p style="margin:22px 0 0;color:#1a1a1a;">Thank you,<br><strong>CoSupply</strong></p>
@endsection
