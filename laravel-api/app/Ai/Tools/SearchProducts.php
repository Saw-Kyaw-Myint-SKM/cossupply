<?php

namespace App\Ai\Tools;

use App\Enums\ProductStatus;
use App\Models\Category;
use App\Models\Product;
use App\Services\Support\SupportProductPresenter;
use App\Services\Support\SupportToolResult;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

class SearchProducts implements Tool
{
    public function __construct(
        private readonly SupportProductPresenter $presenter,
    ) {}

    public function description(): Stringable|string
    {
        return 'Search published CoSupply products by name, brand, model, SKU, size or category. '
            .'Returns at most five exact products with this week\'s confirmed display price, MOQ and stock status. '
            .'When no product matches, similar_products lists alternatives of the same product type.';
    }

    /**
     * Search published products. The query is expanded with a small
     * Myanmar/English alias map so an English question can still find a
     * product whose only name is in Myanmar (for example, "T-shirt" ->
     * "တီရှပ်"). Words with digits (model numbers, sizes such as A4) are also
     * searched on their own. The model is told to search the customer's
     * original wording first.
     *
     * When the exact search is empty, the result carries alternatives from
     * the related-term map or a matching category so the assistant can offer
     * a similar product instead of only saying "not found".
     */
    public function handle(Request $request): Stringable|string
    {
        try {
            $data = $request->validate([
                'query' => ['required', 'string', 'min:1', 'max:200'],
                'category_id' => ['nullable', 'integer', 'exists:categories,id'],
                'limit' => ['nullable', 'integer', 'min:1'],
            ]);
        } catch (ValidationException) {
            return SupportToolResult::json(['error' => 'invalid_arguments']);
        }

        $query = trim((string) $data['query']);
        $limit = min(
            (int) config('ai_support.product_limit', 5),
            max(1, (int) ($data['limit'] ?? 3)),
        );
        $categoryId = isset($data['category_id']) ? (int) $data['category_id'] : null;

        $products = $this->searchProducts(
            $this->expandTerms($query),
            $categoryId,
            $limit,
        );

        if ($products->isNotEmpty()) {
            return SupportToolResult::json([
                'match' => 'exact',
                'products' => $products
                    ->map(fn (Product $product): array => $this->presenter->summary($product))
                    ->all(),
            ]);
        }

        [$similar, $category] = $this->findSimilar($query, $categoryId);

        return SupportToolResult::json([
            'match' => $similar->isEmpty() ? 'none' : 'similar',
            'products' => [],
            'similar_products' => $similar
                ->map(fn (Product $product): array => $this->presenter->summary($product))
                ->all(),
            'similar_category' => $category === null ? null : [
                'id' => $category->id,
                'name_en' => $category->name_en,
                'name_mm' => $category->name_mm,
            ],
            'hint' => $similar->isEmpty()
                ? 'No published product matched this query. Ask for a brand, size or product type, or offer the team.'
                : 'No exact match. similar_products are alternatives of the same type; never describe them as the requested product.',
        ]);
    }

    /**
     * @param  array<int, string>  $terms
     * @return Collection<int, Product>
     */
    private function searchProducts(array $terms, ?int $categoryId, int $limit): Collection
    {
        $terms = array_values(array_unique(array_filter($terms)));

        if ($terms === []) {
            return new Collection;
        }

        return Product::query()
            ->where('status', ProductStatus::PUBLISHED->value)
            ->where(function ($query) use ($terms): void {
                foreach ($terms as $term) {
                    $like = '%'.addcslashes($term, '%_\\').'%';

                    $query->orWhere('name_mm', 'like', $like)
                        ->orWhere('name_en', 'like', $like)
                        ->orWhere('sku', 'like', $like)
                        ->orWhere('brand', 'like', $like)
                        ->orWhere('model', 'like', $like)
                        ->orWhere('size', 'like', $like)
                        ->orWhere('color', 'like', $like)
                        ->orWhere('description', 'like', $like)
                        ->orWhere('specification', 'like', $like)
                        ->orWhereHas('category', function ($categoryQuery) use ($like): void {
                            $categoryQuery->where('name_mm', 'like', $like)
                                ->orWhere('name_en', 'like', $like);
                        });
                }
            })
            ->when($categoryId, fn ($query, $id) => $query->where('category_id', $id))
            ->with(['prices', 'stock', 'supplier', 'category'])
            ->orderBy('name_en')
            ->limit($limit)
            ->get();
    }

    /**
     * @return array{0: Collection<int, Product>, 1: Category|null}
     */
    private function findSimilar(string $query, ?int $categoryId): array
    {
        $limit = min(
            (int) config('ai_support.product_limit', 5),
            max(1, (int) config('ai_support.similar_product_limit', 3)),
        );

        $relatedTerms = $this->relatedTerms($query);

        if ($relatedTerms !== []) {
            $products = $this->searchProducts($relatedTerms, $categoryId, $limit);

            if ($products->isNotEmpty()) {
                return [$products, $products->first()?->category];
            }
        }

        $categoryTerms = array_values(array_unique([
            ...$relatedTerms,
            ...$this->expandTerms($query),
        ]));
        $categories = $this->matchingCategories($categoryTerms);

        if ($categories->isNotEmpty()) {
            $products = $this->productsInCategories(
                $categories->pluck('id')->all(),
                $categoryId,
                $limit,
            );

            if ($products->isNotEmpty()) {
                return [$products, $products->first()?->category ?? $categories->first()];
            }
        }

        return [new Collection, null];
    }

    /**
     * @param  array<int, int>  $categoryIds
     * @return Collection<int, Product>
     */
    private function productsInCategories(array $categoryIds, ?int $categoryId, int $limit): Collection
    {
        if ($categoryIds === []) {
            return new Collection;
        }

        return Product::query()
            ->where('status', ProductStatus::PUBLISHED->value)
            ->whereIn('category_id', $categoryIds)
            ->when($categoryId, fn ($query, $id) => $query->where('category_id', $id))
            ->with(['prices', 'stock', 'supplier', 'category'])
            ->orderBy('name_en')
            ->limit($limit)
            ->get();
    }

    /**
     * @param  array<int, string>  $terms
     * @return Collection<int, Category>
     */
    private function matchingCategories(array $terms): Collection
    {
        $terms = array_values(array_unique(array_filter($terms)));

        if ($terms === []) {
            return new Collection;
        }

        return Category::query()
            ->where('status', Category::STATUS_ACTIVE)
            ->where(function ($query) use ($terms): void {
                foreach ($terms as $term) {
                    $like = '%'.addcslashes($term, '%_\\').'%';

                    $query->orWhere('name_mm', 'like', $like)
                        ->orWhere('name_en', 'like', $like)
                        ->orWhere('description', 'like', $like);
                }
            })
            ->orderBy('sort_order')
            ->limit(3)
            ->get();
    }

    /**
     * Related terms used only for the no-match fallback.
     *
     * @return array<int, string>
     */
    private function relatedTerms(string $query): array
    {
        $map = (array) config('ai_support.similar_search_terms', []);
        $normalized = $this->normalize($query);
        $tokens = $this->tokens($query);
        $terms = [];

        foreach ($map as $key => $values) {
            $values = (array) $values;
            $keyNormalized = $this->normalize((string) $key);
            $valueNormalized = array_map(
                fn (mixed $value): string => $this->normalize((string) $value),
                $values,
            );

            $matches = $normalized === $keyNormalized
                || in_array($normalized, $valueNormalized, true)
                || in_array($keyNormalized, $tokens, true)
                || array_intersect($valueNormalized, $tokens) !== []
                || $this->containsNonAsciiTerm($normalized, $valueNormalized);

            if (! $matches) {
                continue;
            }

            foreach ($values as $value) {
                $terms[] = (string) $value;
            }
        }

        return array_values(array_unique(array_filter($terms)));
    }

    /**
     * Expand a query with the configured bilingual aliases and any token that
     * looks like a size or model code (contains a digit).
     *
     * @return array<int, string>
     */
    private function expandTerms(string $query): array
    {
        $aliases = (array) config('ai_support.search_aliases', []);
        $terms = [$query];
        $normalized = $this->normalize($query);
        $tokens = $this->tokens($query);

        foreach ($aliases as $key => $values) {
            $values = (array) $values;
            $keyNormalized = $this->normalize((string) $key);
            $valueNormalized = array_map(
                fn (mixed $value): string => $this->normalize((string) $value),
                $values,
            );

            $matchesKey = $normalized === $keyNormalized
                || in_array($keyNormalized, $tokens, true);
            $matchesValue = in_array($normalized, $valueNormalized, true)
                || array_intersect($valueNormalized, $tokens) !== []
                || $this->containsNonAsciiTerm($normalized, $valueNormalized);

            if (! $matchesKey && ! $matchesValue) {
                continue;
            }

            $terms[] = (string) $key;

            foreach ($values as $value) {
                $terms[] = (string) $value;
            }
        }

        foreach ($tokens as $token) {
            // Only model/size codes such as "a4" or "mdl0007". A bare quantity
            // such as "10" must not become a product term: it matches unit and
            // package-size fields and returns unrelated items.
            if (preg_match('/\p{L}/u', $token) === 1 && preg_match('/\d/u', $token) === 1) {
                $terms[] = $token;
            }
        }

        return array_values(array_unique(array_filter($terms)));
    }

    /**
     * Match a Myanmar/other non-ASCII alias inside an unsegmented sentence.
     * Latin terms keep token matching so a short key like "pot" cannot match
     * an unrelated word such as "laptop".
     *
     * @param  array<int, string>  $needles
     */
    private function containsNonAsciiTerm(string $haystack, array $needles): bool
    {
        foreach ($needles as $needle) {
            if (mb_strlen($needle) < 2) {
                continue;
            }

            if (preg_match('/[^\x00-\x7F]/u', $needle) !== 1) {
                continue;
            }

            if (str_contains($haystack, $needle)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array<int, string>
     */
    private function tokens(string $value): array
    {
        $parts = preg_split('/[^\p{L}\p{N}]+/u', $value, -1, PREG_SPLIT_NO_EMPTY);

        if (! is_array($parts)) {
            return [];
        }

        return array_values(array_unique(array_filter(array_map(
            fn (string $part): string => $this->normalize($part),
            $parts,
        ))));
    }

    private function normalize(string $value): string
    {
        return (string) preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower(trim($value)));
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'query' => $schema->string()->required(),
            'category_id' => $schema->integer(),
            'limit' => $schema->integer()->min(1)->max(5),
        ];
    }
}
