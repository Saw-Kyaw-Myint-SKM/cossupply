<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>{{ $subject ?? 'CoSupply' }}</title>
</head>
<body style="margin:0;padding:0;background:#f3f5f7;color:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    @hasSection('preheader')
        <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:#f3f5f7;">@yield('preheader')</div>
    @endif

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f5f7;">
        <tr>
            <td align="center" style="padding:32px 12px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e4e8ec;border-radius:12px;overflow:hidden;">

                    {{-- Brand accent --}}
                    <tr>
                        <td style="height:4px;background:#008ecc;font-size:0;line-height:0;">&nbsp;</td>
                    </tr>

                    {{-- Wordmark --}}
                    <tr>
                        <td style="padding:28px 32px 20px;">
                            <span style="font-size:24px;font-weight:800;letter-spacing:-0.6px;color:#1a1a1a;">Co<span style="color:#008ecc;">Supply</span></span>
                            <div style="margin-top:6px;font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#8c8c8c;">Office supplies &middot; Myanmar</div>
                        </td>
                    </tr>

                    {{-- Body --}}
                    <tr>
                        <td style="padding:0 32px 32px;font-size:15px;line-height:1.65;color:#1a1a1a;">
                            @yield('content')
                        </td>
                    </tr>

                    {{-- Contact footer from master settings --}}
                    <tr>
                        <td style="padding:22px 32px 26px;border-top:1px solid #ebebeb;background:#fafbfc;font-size:12px;line-height:1.7;color:#5c5c5c;">
                            <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#1a1a1a;">{{ $companyName ?? 'CoSupply' }}</p>

                            @if (! empty($companyPhone))
                                <p style="margin:0;">Phone / Viber: <a href="tel:{{ preg_replace('/[^0-9+]/', '', $companyPhone) }}" style="color:#1a1a1a;text-decoration:none;">{{ $companyPhone }}</a></p>
                            @endif

                            @if (! empty($companyEmail))
                                <p style="margin:0;">Email: <a href="mailto:{{ $companyEmail }}" style="color:#008ecc;text-decoration:none;">{{ $companyEmail }}</a></p>
                            @endif

                            @if (! empty($companyAddress))
                                <p style="margin:0;">{{ $companyAddress }}</p>
                            @endif

                            <p style="margin:14px 0 0;padding-top:12px;border-top:1px solid #ebebeb;color:#8c8c8c;">Cash on delivery &middot; Full payment only</p>
                        </td>
                    </tr>
                </table>

                <p style="margin:16px 0 0;font-size:11px;line-height:1.6;color:#9aa3ab;text-align:center;">This is an automated message from CoSupply.</p>
            </td>
        </tr>
    </table>
</body>
</html>
