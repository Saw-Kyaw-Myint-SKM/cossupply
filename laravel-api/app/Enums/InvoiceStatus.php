<?php

namespace App\Enums;

use App\Enums\Concerns\HasValues;

/**
 * Lifecycle of an issued order invoice.
 *
 * An invoice is immutable once issued. Cancelling the order keeps the
 * document for audit purposes but marks it VOID and re-renders it with a
 * void watermark.
 */
enum InvoiceStatus: string
{
    use HasValues;

    case ISSUED = 'ISSUED';
    case VOID = 'VOID';
}
