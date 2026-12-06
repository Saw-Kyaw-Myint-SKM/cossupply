<?php

namespace App\Services\Quotation;

use App\Enums\IntakeChannel;
use App\Enums\QuotationImportMatchStatus;
use App\Enums\QuotationImportRowStatus;
use App\Models\QuotationRequest;
use App\Models\QuotationRequestImport;
use App\Services\Catalog\ProductMatcher;
use Illuminate\Validation\ValidationException;

/**
 * Persist the browser-parsed rows from a customer's Excel/CSV upload.
 *
 * The file data is reference-only: the request's immutable item snapshots
 * in `quotation_items` stay authoritative. Rows are re-validated here rather
 * than trusting the client's accepted/skipped flags.
 */
class QuotationRequestImportService
{
    public function __construct(
        private readonly ProductMatcher $matcher,
    ) {}

    /**
     * @param  array<string, mixed>  $import
     */
    public function create(QuotationRequest $request, array $import): QuotationRequestImport
    {
        $fileName = $this->fileName((string) ($import['file_name'] ?? 'upload.xlsx'));
        $fileType = strtolower((string) ($import['file_type'] ?? 'xlsx'));

        if (! in_array($fileType, ['xlsx', 'csv'], true)) {
            throw ValidationException::withMessages([
                'import.file_type' => 'Choose an .xlsx or .csv file.',
            ]);
        }

        $normalizedRows = [];
        $accepted = 0;

        foreach ((array) ($import['rows'] ?? []) as $row) {
            if (! is_array($row)) {
                continue;
            }

            $normalized = $this->normalizeRow($row);
            $normalizedRows[] = $normalized;

            if ($normalized['status'] === QuotationImportRowStatus::ACCEPTED->value) {
                $accepted++;
            }
        }

        if ($accepted === 0) {
            throw ValidationException::withMessages([
                'import.rows' => 'The file does not contain any valid item rows.',
            ]);
        }

        if ($accepted > 100) {
            throw ValidationException::withMessages([
                'import.rows' => 'The file contains more than 100 valid item rows.',
            ]);
        }

        $skipped = count($normalizedRows) - $accepted;

        // Match every row for reference data, but only accepted request lines
        // contribute to the Admin's "needs catalog review" counter.
        $matches = $this->matcher->matchRows($normalizedRows);
        $unmatchedItems = 0;

        foreach ($normalizedRows as $index => &$row) {
            $match = $matches[$index] ?? [
                'match_status' => QuotationImportMatchStatus::UNMATCHED->value,
                'matched_product_id' => null,
                'matched_product_name' => null,
                'suggested_products' => [],
            ];

            $row['match_status'] = $match['match_status'];
            $row['matched_product_id'] = $match['matched_product_id'];
            $row['matched_product_name'] = $match['matched_product_name'];
            $row['suggested_products'] = $match['suggested_products'];

            if (
                $row['status'] === QuotationImportRowStatus::ACCEPTED->value
                && $row['match_status'] !== QuotationImportMatchStatus::MATCHED->value
            ) {
                $unmatchedItems++;
            }
        }
        unset($row);

        $importRecord = QuotationRequestImport::create([
            'quotation_request_id' => $request->id,
            'file_name' => $fileName,
            'file_type' => $fileType,
            'parsed_row_count' => count($normalizedRows),
            'accepted_row_count' => $accepted,
            'skipped_row_count' => $skipped,
        ]);

        foreach ($normalizedRows as $row) {
            $importRecord->rows()->create($row);
        }

        $request->update([
            'intake_channel' => IntakeChannel::EXCEL,
            'source_file_name' => $fileName,
            'import_row_count' => count($normalizedRows),
            'unmatched_item_count' => $unmatchedItems,
        ]);

        return $importRecord->load('rows');
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function normalizeRow(array $row): array
    {
        $name = trim((string) ($row['product_name'] ?? ''));
        $sku = trim((string) ($row['sku'] ?? ''));
        $unit = trim((string) ($row['unit'] ?? ''));
        $rawQuantity = $row['quantity'] ?? null;
        $quantity = is_numeric($rawQuantity) ? (int) $rawQuantity : null;

        $storedName = $name === '' ? null : mb_substr($name, 0, 255);
        $storedSku = $sku === '' ? null : mb_substr($sku, 0, 100);
        $storedUnit = $unit === '' ? null : mb_substr($unit, 0, 50);
        $storedQuantity = $quantity !== null && $quantity > 0 ? $quantity : null;

        $error = null;

        if ($name === '') {
            $error = 'Item name is required.';
        } elseif (mb_strlen($name) > 255) {
            $error = 'Item name must be 255 characters or fewer.';
        } elseif ($quantity === null || $quantity < 1) {
            $error = 'Quantity must be a whole number of at least 1.';
        } elseif (mb_strlen($unit) > 50) {
            $error = 'Unit must be 50 characters or fewer.';
        }

        return [
            'row_number' => max(1, (int) ($row['row_number'] ?? 1)),
            'product_name' => $storedName,
            'sku' => $storedSku,
            'quantity' => $storedQuantity,
            'unit' => $storedUnit,
            'status' => $error === null
                ? QuotationImportRowStatus::ACCEPTED->value
                : QuotationImportRowStatus::SKIPPED->value,
            'match_status' => QuotationImportMatchStatus::UNMATCHED->value,
            'matched_product_id' => null,
            'matched_product_name' => null,
            'suggested_products' => [],
            'error_message' => $error,
        ];
    }

    private function fileName(string $fileName): string
    {
        $name = trim(str_replace('\\', '/', $fileName));
        $name = basename($name);

        if ($name === '' || $name === '.' || $name === '..') {
            $name = 'upload.xlsx';
        }

        return mb_substr($name, 0, 255);
    }
}
