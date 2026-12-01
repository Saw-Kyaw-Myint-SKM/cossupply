@extends('emails.layout')

@section('preheader')
    {{ $alertMessage }}
@endsection

@section('content')
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#008ecc;">
        Admin alert
    </p>

    <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;font-weight:800;letter-spacing:-0.4px;color:#1a1a1a;">
        {{ $title }}
    </h1>

    <p style="margin:0 0 16px;color:#5c5c5c;">
        Hello {{ $adminName }},
    </p>

    <p style="margin:0 0 22px;color:#5c5c5c;">
        {{ $alertMessage }}
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
        <tr>
            <td style="border-radius:8px;background:#008ecc;">
                <a href="{{ $actionUrl }}" style="display:inline-block;padding:11px 18px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">
                    {{ $actionLabel }}
                </a>
            </td>
        </tr>
    </table>

    <p style="margin:0;color:#5c5c5c;">
        Sign in to the admin workspace to review the request and respond.
    </p>
@endsection
