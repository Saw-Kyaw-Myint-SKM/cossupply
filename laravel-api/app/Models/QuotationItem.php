<?php

namespace App\Models;

use App\Enums\StockStatus;
use Database\Factories\QuotationItemFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuotationItem extends Model
{
    /** @use HasFactory<QuotationItemFactory> */
    use HasFactory;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'quotation_request_id',
        'product_id',
        'supplier_id',
        'product_name_snapshot',
        'sku_snapshot',
        'unit_snapshot',
        'specification_snapshot',
        'quantity',
        'display_price',
        'stock_status',
        'is_manual',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'display_price' => 'integer',
            'stock_status' => StockStatus::class,
            'is_manual' => 'boolean',
        ];
    }

    /**
     * The quotation request this original item belongs to.
     */
    public function quotationRequest(): BelongsTo
    {
        return $this->belongsTo(QuotationRequest::class);
    }

    /**
     * The snapshotted product.
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * The snapshotted supplier of the product.
     */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}
