<?php

namespace App\Enums;

use App\Enums\Concerns\HasValues;

/**
 * Synchronous email event types recorded in `email_logs`.
 */
enum EmailType: string
{
    use HasValues;

    case QUOTATION_SENT = 'QUOTATION_SENT';
    case ORDER_CONFIRMED = 'ORDER_CONFIRMED';
    case ORDER_READY_TO_SHIP = 'ORDER_READY_TO_SHIP';
    case ORDER_OUT_FOR_DELIVERY = 'ORDER_OUT_FOR_DELIVERY';
    case PAYMENT_CONFIRMED = 'PAYMENT_CONFIRMED';
    case ORDER_CANCELLED = 'ORDER_CANCELLED';
    case ADMIN_ALERT = 'ADMIN_ALERT';

    /**
     * Operational admin alerts are one-off messages, so they cannot be
     * replayed from the customer email log.
     */
    public function isResendable(): bool
    {
        return $this !== self::ADMIN_ALERT;
    }
}
