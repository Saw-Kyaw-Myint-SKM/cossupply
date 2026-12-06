<?php

namespace App\Enums;

use App\Enums\Concerns\HasValues;

/**
 * How a quotation request entered the system.
 *
 * `source` remains the edit-permission marker (`customer` or `admin`);
 * `intake_channel` is informational and is used by the Excel uploads page.
 */
enum IntakeChannel: string
{
    use HasValues;

    case CART = 'cart';
    case MANUAL = 'manual';
    case EXCEL = 'excel';
    case ADMIN = 'admin';
}
