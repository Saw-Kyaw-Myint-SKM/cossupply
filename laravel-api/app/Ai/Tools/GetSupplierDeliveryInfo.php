<?php

namespace App\Ai\Tools;

use App\Enums\SupplierStatus;
use App\Models\Supplier;
use App\Services\Setting\SettingService;
use App\Services\Support\SupportToolResult;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

class GetSupplierDeliveryInfo implements Tool
{
    public function __construct(
        private readonly SettingService $settings,
    ) {}

    public function description(): Stringable|string
    {
        return 'Get the public delivery area and delivery time for a supplier when the '
            .'storefront is allowed to show supplier identity.';
    }

    public function handle(Request $request): Stringable|string
    {
        try {
            $data = $request->validate([
                'supplier_id' => ['required', 'integer'],
            ]);
        } catch (ValidationException) {
            return SupportToolResult::json(['error' => 'invalid_arguments']);
        }

        if ($this->settings->supplierDisplay() === SettingService::SUPPLIER_DISPLAY_HIDDEN) {
            return SupportToolResult::json(['error' => 'not_found']);
        }

        $supplier = Supplier::query()
            ->where('status', SupplierStatus::ACTIVE->value)
            ->find($data['supplier_id']);

        if ($supplier === null) {
            return SupportToolResult::json(['error' => 'not_found']);
        }

        return SupportToolResult::json([
            'supplier' => [
                'shop_name' => $supplier->shop_name,
                'delivery_area' => $supplier->delivery_area,
                'delivery_time' => $supplier->delivery_time,
            ],
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'supplier_id' => $schema->integer()->required(),
        ];
    }
}
