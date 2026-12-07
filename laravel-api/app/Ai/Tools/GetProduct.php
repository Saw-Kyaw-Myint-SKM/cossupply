<?php

namespace App\Ai\Tools;

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Services\Support\SupportProductPresenter;
use App\Services\Support\SupportToolResult;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

class GetProduct implements Tool
{
    public function __construct(
        private readonly SupportProductPresenter $presenter,
    ) {}

    public function description(): Stringable|string
    {
        return 'Get one published CoSupply product by id: specification, size, unit, '
            .'this week\'s confirmed display price, MOQ and stock status.';
    }

    public function handle(Request $request): Stringable|string
    {
        try {
            $data = $request->validate([
                'product_id' => ['required', 'integer'],
            ]);
        } catch (ValidationException) {
            return SupportToolResult::json(['error' => 'invalid_arguments']);
        }

        $product = Product::query()
            ->where('status', ProductStatus::PUBLISHED->value)
            ->with(['prices', 'stock', 'supplier'])
            ->find($data['product_id']);

        if ($product === null) {
            return SupportToolResult::json(['error' => 'not_found']);
        }

        return SupportToolResult::json(['product' => $this->presenter->detail($product)]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'product_id' => $schema->integer()->required(),
        ];
    }
}
