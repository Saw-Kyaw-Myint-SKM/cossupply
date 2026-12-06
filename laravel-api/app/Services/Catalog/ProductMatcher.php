<?php

namespace App\Services\Catalog;

use App\Enums\ProductStatus;
use App\Enums\QuotationImportMatchStatus;
use App\Models\Product;
use Illuminate\Support\Collection;

/**
 * Suggests catalog products for rows in a customer's Excel/CSV upload.
 *
 * Matching is deliberately conservative: SKU exact match first, then a
 * normalized exact product-name match. When neither is unique, the row stays
 * a manual request line and the catalog candidates are shown only as
 * suggestions. Nothing is linked to the request automatically.
 */
class ProductMatcher
{
    /**
     * @param  list<array<string, mixed>>  $rows
     * @return list<array<string, mixed>>
     */
    public function matchRows(array $rows): array
    {
        if ($rows === []) {
            return [];
        }

        $products = Product::query()
            ->where('status', ProductStatus::PUBLISHED->value)
            ->get(['id', 'sku', 'name_en', 'name_mm', 'unit']);

        if ($products->isEmpty()) {
            return array_map(
                fn (array $row): array => $this->unmatchedResult($row),
                $rows,
            );
        }

        $index = $this->buildIndex($products);

        return array_map(
            fn (array $row): array => $this->matchRow($row, $index),
            $rows,
        );
    }

    /**
     * Build the lookup indexes once per batch.
     *
     * @param  Collection<int, Product>  $products
     * @return array{
     *     sku: array<string, list<Product>>,
     *     name: array<string, list<Product>>,
     *     compact: array<string, list<Product>>,
     *     tokens: array<string, list<Product>>,
     *     by_id: array<int, Product>,
     *     compact_products: list<array{product: Product, compact: string}>
     * }
     */
    private function buildIndex(Collection $products): array
    {
        $sku = [];
        $name = [];
        $compact = [];
        $tokens = [];
        $byId = [];
        $compactProducts = [];

        foreach ($products as $product) {
            $byId[$product->id] = $product;

            if ($product->sku !== null && $product->sku !== '') {
                $sku[$this->normalizeSku($product->sku)][] = $product;
            }

            foreach ([$product->name_en, $product->name_mm] as $productName) {
                if ($productName === null || trim($productName) === '') {
                    continue;
                }

                $normalized = $this->normalizeName($productName);

                if ($normalized !== '') {
                    $this->appendUnique($name, $normalized, $product);
                    $this->appendUnique($compact, $this->compact($normalized), $product);

                    foreach ($this->tokens($normalized) as $token) {
                        $this->appendUnique($tokens, $token, $product);
                    }
                }
            }
        }

        foreach ($products as $product) {
            $displayName = $this->displayName($product);
            $normalized = $this->normalizeName($displayName);

            if ($normalized !== '') {
                $compactProducts[] = [
                    'product' => $product,
                    'compact' => $this->compact($normalized),
                ];
            }
        }

        return [
            'sku' => $sku,
            'name' => $name,
            'compact' => $compact,
            'tokens' => $tokens,
            'by_id' => $byId,
            'compact_products' => $compactProducts,
        ];
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  array{
     *     sku: array<string, list<Product>>,
     *     name: array<string, list<Product>>,
     *     compact: array<string, list<Product>>,
     *     tokens: array<string, list<Product>>,
     *     by_id: array<int, Product>,
     *     compact_products: list<array{product: Product, compact: string}>
     * }  $index
     * @return array<string, mixed>
     */
    private function matchRow(array $row, array $index): array
    {
        $skuKey = $this->normalizeSku((string) ($row['sku'] ?? ''));
        $nameKey = $this->normalizeName((string) ($row['product_name'] ?? ''));
        $compactKey = $this->compact($nameKey);

        $skuMatches = $skuKey === '' ? [] : ($index['sku'][$skuKey] ?? []);
        $nameMatches = $nameKey === ''
            ? []
            : ($index['name'][$nameKey] ?? $index['compact'][$compactKey] ?? []);

        if (count($skuMatches) > 1) {
            return $this->ambiguousResult($row, $skuMatches);
        }

        if (count($skuMatches) === 1) {
            if (count($nameMatches) === 1 && $nameMatches[0]->id !== $skuMatches[0]->id) {
                return $this->ambiguousResult($row, array_merge($skuMatches, $nameMatches));
            }

            return $this->matchedResult($row, $skuMatches[0]);
        }

        if (count($nameMatches) > 1) {
            return $this->ambiguousResult($row, $nameMatches);
        }

        if (count($nameMatches) === 1) {
            return $this->matchedResult($row, $nameMatches[0]);
        }

        $suggestions = $this->possibleMatches($nameKey, $index);

        if ($suggestions !== []) {
            return [
                'row_number' => (int) ($row['row_number'] ?? 1),
                'match_status' => QuotationImportMatchStatus::POSSIBLE->value,
                'matched_product_id' => null,
                'matched_product_name' => null,
                'matched_product' => null,
                'suggested_products' => $suggestions,
            ];
        }

        return $this->unmatchedResult($row);
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<Product>  $products
     * @return array<string, mixed>
     */
    private function matchedResult(array $row, Product $product): array
    {
        return [
            'row_number' => (int) ($row['row_number'] ?? 1),
            'match_status' => QuotationImportMatchStatus::MATCHED->value,
            'matched_product_id' => $product->id,
            'matched_product_name' => $this->displayName($product),
            'matched_product' => $this->productSummary($product),
            'suggested_products' => [],
        ];
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<Product>  $products
     * @return array<string, mixed>
     */
    private function ambiguousResult(array $row, array $products): array
    {
        return [
            'row_number' => (int) ($row['row_number'] ?? 1),
            'match_status' => QuotationImportMatchStatus::AMBIGUOUS->value,
            'matched_product_id' => null,
            'matched_product_name' => null,
            'matched_product' => null,
            'suggested_products' => $this->productSummaries($products),
        ];
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function unmatchedResult(array $row): array
    {
        return [
            'row_number' => (int) ($row['row_number'] ?? 1),
            'match_status' => QuotationImportMatchStatus::UNMATCHED->value,
            'matched_product_id' => null,
            'matched_product_name' => null,
            'matched_product' => null,
            'suggested_products' => [],
        ];
    }

    /**
     * @param  array{
     *     tokens: array<string, list<Product>>,
     *     by_id: array<int, Product>,
     *     compact_products: list<array{product: Product, compact: string}>
     * }  $index
     * @return list<array<string, mixed>>
     */
    private function possibleMatches(string $nameKey, array $index): array
    {
        if ($nameKey === '') {
            return [];
        }

        $scores = [];

        foreach ($this->tokens($nameKey) as $token) {
            foreach ($index['tokens'][$token] ?? [] as $product) {
                $scores[$product->id] = ($scores[$product->id] ?? 0) + 1;
            }
        }

        // A substring fallback catches useful names that do not share a
        // whitespace-delimited token.
        if ($scores === []) {
            $compactKey = $this->compact($nameKey);

            foreach ($index['compact_products'] as $entry) {
                if ($compactKey !== '' && (
                    str_contains($entry['compact'], $compactKey)
                    || str_contains($compactKey, $entry['compact'])
                )) {
                    $scores[$entry['product']->id] = 1;
                }
            }
        }

        if ($scores === []) {
            return [];
        }

        arsort($scores);

        $products = [];

        foreach (array_slice(array_keys($scores), 0, 3) as $productId) {
            if (isset($index['by_id'][$productId])) {
                $products[] = $index['by_id'][$productId];
            }
        }

        return $this->productSummaries($products);
    }

    /**
     * @param  list<Product>  $products
     * @return list<array<string, mixed>>
     */
    private function productSummaries(array $products): array
    {
        $seen = [];
        $summaries = [];

        foreach ($products as $product) {
            if (isset($seen[$product->id])) {
                continue;
            }

            $seen[$product->id] = true;
            $summaries[] = $this->productSummary($product);

            if (count($summaries) >= 3) {
                break;
            }
        }

        return $summaries;
    }

    /**
     * @param  array<string, list<Product>>  $map
     */
    private function appendUnique(array &$map, string $key, Product $product): void
    {
        foreach ($map[$key] ?? [] as $existing) {
            if ($existing->id === $product->id) {
                return;
            }
        }

        $map[$key][] = $product;
    }

    /**
     * @return array<string, mixed>
     */
    private function productSummary(Product $product): array
    {
        return [
            'id' => $product->id,
            'name' => $this->displayName($product),
            'sku' => $product->sku,
            'unit' => $product->unit,
        ];
    }

    private function displayName(Product $product): string
    {
        return $product->name_en ?: ($product->name_mm ?? '');
    }

    private function normalizeSku(string $value): string
    {
        return mb_strtolower(trim($value));
    }

    private function normalizeName(string $value): string
    {
        $value = mb_strtolower(trim($value));
        $value = preg_replace('/[^\p{L}\p{M}\p{N}]+/u', ' ', $value) ?? '';
        $value = preg_replace('/\s+/u', ' ', $value) ?? '';

        return trim($value);
    }

    private function compact(string $normalized): string
    {
        return str_replace(' ', '', $normalized);
    }

    /**
     * @return list<string>
     */
    private function tokens(string $normalized): array
    {
        $tokens = preg_split('/\s+/u', $normalized) ?: [];
        $tokens = array_values(array_unique(array_filter(
            $tokens,
            fn (string $token): bool => mb_strlen($token) >= 2,
        )));

        return $tokens === [] && $normalized !== ''
            ? [$normalized]
            : $tokens;
    }
}
