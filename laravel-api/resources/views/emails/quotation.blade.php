@extends('emails.layout')

@section('preheader')
    Quotation {{ $quotation->quotation_number }} from CoSupply is ready to review.
@endsection

@section('content')
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#008ecc;">
        Quotation {{ $quotation->quotation_number }} &middot; Version {{ $quotation->version }}
    </p>

    <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
        Your quotation is ready
    </h1>

    <p style="margin:0 0 18px;color:#5c5c5c;">
        Dear {{ $quotation->quotationRequest?->customer_name ?? 'Customer' }}, thank you for your request.
        Your quotation is ready. Open it to review the items, pricing, validity and payment terms.
    </p>

    @if ($quotation->admin_note)
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background:#f0f8fd;border-left:3px solid #008ecc;border-radius:0 8px 8px 0;">
            <tr>
                <td style="padding:14px 16px;font-size:13px;line-height:1.6;color:#1a1a1a;">
                    <div style="margin-bottom:3px;font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#008ecc;">A note from our team</div>
                    {!! nl2br(e($quotation->admin_note)) !!}
                </td>
            </tr>
        </table>
    @endif

    {{-- Single call to action --}}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 0;">
        <tr>
            <td align="center">
                <a href="{{ $ctaUrl }}" style="display:inline-block;background:#008ecc;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:10px 22px;border-radius:7px;">
                    View quotation details
                </a>
            </td>
        </tr>
    </table>

    <p style="margin:12px 0 0;text-align:center;font-size:12px;line-height:1.6;color:#8c8c8c;">
        The full quotation is also attached as a PDF for your records.
    </p>

    <p style="margin:22px 0 0;color:#5c5c5c;">
        Thank you,<br>
        <strong style="color:#1a1a1a;">CoSupply</strong>
    </p>
@endsection
