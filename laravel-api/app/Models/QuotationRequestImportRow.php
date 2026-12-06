<?php

namespace App\Models;

use App\Enums\QuotationImportMatchStatus;
use App\Enums\QuotationImportRowStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One parsed file row, including rows skipped during validation.
 */
class QuotationRequestImportRow extends Model
{
    /**
     * @var list<string>
     */
    protected $fillable = [
        'quotation_request_import_id',
        'row_number',
        'product_name',
        'sku',
        'quantity',
        'unit',
        'status',
        'match_status',
        'matched_product_id',
        'matched_product_name',
        'suggested_products',
        'error_message',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'row_number' => 'integer',
            'quantity' => 'integer',
            'status' => QuotationImportRowStatus::class,
            'match_status' => QuotationImportMatchStatus::class,
            'matched_product_id' => 'integer',
            'suggested_products' => 'array',
        ];
    }

    public function import(): BelongsTo
    {
        return $this->belongsTo(QuotationRequestImport::class, 'quotation_request_import_id');
    }
}
