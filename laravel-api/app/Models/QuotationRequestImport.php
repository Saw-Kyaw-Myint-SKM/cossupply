<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Reference data parsed from a customer's Excel/CSV upload.
 *
 * This is not the request item source of truth: `quotation_items` remains
 * canonical. The import is kept so an Admin can review the customer's file
 * until the accepted request no longer needs it.
 */
class QuotationRequestImport extends Model
{
    /**
     * @var list<string>
     */
    protected $fillable = [
        'quotation_request_id',
        'file_name',
        'file_type',
        'parsed_row_count',
        'accepted_row_count',
        'skipped_row_count',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'parsed_row_count' => 'integer',
            'accepted_row_count' => 'integer',
            'skipped_row_count' => 'integer',
        ];
    }

    public function quotationRequest(): BelongsTo
    {
        return $this->belongsTo(QuotationRequest::class);
    }

    public function rows(): HasMany
    {
        return $this->hasMany(QuotationRequestImportRow::class)->orderBy('row_number');
    }
}
