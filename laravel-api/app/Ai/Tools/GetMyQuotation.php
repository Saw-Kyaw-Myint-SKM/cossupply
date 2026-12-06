<?php

namespace App\Ai\Tools;

use App\Enums\QuotationVersionStatus;
use App\Models\Customer;
use App\Models\Quotation;
use App\Models\QuotationRequest;
use App\Services\Support\SupportToolResult;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

/**
 * Read-only summary of the signed-in customer's own quotation.
 *
 * The customer is resolved from the Sanctum token, never from tool arguments.
 * A number that belongs to another customer returns `not_found` (never 403)
 * so the tool cannot be used to enumerate quotations.
 */
class GetMyQuotation implements Tool
{
    public function __construct(
        private readonly ?Customer $customer,
    ) {}

    public function description(): Stringable|string
    {
        return 'Get the signed-in customer\'s own quotation summary: status, validity, '
            .'items, totals and the order created from an accepted quotation. '
            .'Never returns another customer\'s data or personal contact details.';
    }

    public function handle(Request $request): Stringable|string
    {
        if ($this->customer === null) {
            return SupportToolResult::json(['error' => 'unauthenticated']);
        }

        try {
            $data = $request->validate([
                'quotation_number' => ['nullable', 'string', 'max:30'],
            ]);
        } catch (ValidationException) {
            return SupportToolResult::json(['error' => 'invalid_arguments']);
        }

        $query = QuotationRequest::query()
            ->where('customer_id', $this->customer->id)
            ->with(['currentQuotation.items', 'currentQuotation.order'])
            ->latest('id');

        if (! empty($data['quotation_number'])) {
            $query->where('quotation_number', $data['quotation_number']);
        }

        $quotationRequest = $query->first();

        if ($quotationRequest === null) {
            return SupportToolResult::json(['error' => 'not_found']);
        }

        return SupportToolResult::json($this->payload($quotationRequest));
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'quotation_number' => $schema->string(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(QuotationRequest $quotationRequest): array
    {
        $current = $quotationRequest->currentQuotation;
        $expired = $this->isExpired($current);
        $actionable = $current !== null
            && $current->is_current
            && ! $expired
            && in_array($current->status, [
                QuotationVersionStatus::SENT,
                QuotationVersionStatus::VIEWED,
            ], true);

        return [
            'quotation_number' => $quotationRequest->quotation_number,
            'request_status' => $quotationRequest->status->value,
            'current_quotation' => $current === null ? null : [
                'version' => $current->version,
                'status' => $current->status->value,
                'valid_until' => $current->valid_until?->toDateString(),
                'items' => $current->items->map(fn ($item): array => [
                    'name' => $item->product_name_snapshot,
                    'quantity' => $item->quantity,
                    'unit' => $item->unit_snapshot,
                    'unit_price' => $item->unit_price,
                    'line_total' => $item->line_total,
                ])->all(),
                'discount' => $current->discount,
                'delivery_fee' => $current->delivery_fee,
                'service_fee' => $current->service_fee,
                'total_amount' => $current->total_amount,
                'can_accept' => $actionable,
                'is_expired' => $expired,
                'order' => $this->orderPayload($current),
            ],
        ];
    }

    private function isExpired(?Quotation $quotation): bool
    {
        if ($quotation === null) {
            return false;
        }

        return $quotation->status === QuotationVersionStatus::EXPIRED
            || ($quotation->valid_until !== null
                && $quotation->valid_until->toDateString() < now()->toDateString());
    }

    /**
     * @return array<string, mixed>|null
     */
    private function orderPayload(?Quotation $quotation): ?array
    {
        $order = $quotation?->order;

        if ($order === null) {
            return null;
        }

        return [
            'order_number' => $order->order_number,
            'order_status' => $order->order_status->value,
            'payment_status' => $order->payment_status->value,
            'delivery_status' => $order->delivery_status->value,
            'total_amount' => $order->total_amount,
        ];
    }
}
