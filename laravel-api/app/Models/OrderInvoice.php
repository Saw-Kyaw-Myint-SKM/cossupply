<?php

namespace App\Models;

use App\Enums\InvoiceStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An immutable order invoice issued at supplier confirmation.
 *
 * Customer details, item lines and totals are copied onto the invoice so a
 * later order edit or cancellation cannot rewrite an issued document.
 */
class OrderInvoice extends Model
{
    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'order_id',
        'invoice_number',
        'status',
        'issued_at',
        'voided_at',
        'customer_name',
        'company_name',
        'phone',
        'email',
        'delivery_address',
        'city',
        'township',
        'landmark',
        'subtotal',
        'discount',
        'delivery_fee',
        'service_fee_percentage',
        'service_fee',
        'total_amount',
        'currency',
        'items',
        'file_path',
        'generated_by',
        'note',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => InvoiceStatus::class,
            'issued_at' => 'datetime',
            'voided_at' => 'datetime',
            'subtotal' => 'integer',
            'discount' => 'integer',
            'delivery_fee' => 'integer',
            'service_fee_percentage' => 'integer',
            'service_fee' => 'integer',
            'total_amount' => 'integer',
            'items' => 'array',
        ];
    }

    /**
     * The order this invoice bills.
     */
    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    /**
     * The admin who generated the invoice, when known.
     */
    public function generatedBy(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'generated_by');
    }

    /**
     * Whether the document can be downloaded (issued or voided, never missing).
     */
    public function isDownloadable(): bool
    {
        return in_array($this->status, [InvoiceStatus::ISSUED, InvoiceStatus::VOID], true);
    }
}
