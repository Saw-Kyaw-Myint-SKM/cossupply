<?php

namespace App\Ai\Tools;

use App\Models\Customer;
use App\Models\Order;
use App\Services\Support\SupportToolResult;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\ValidationException;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

/**
 * Read-only summary of the signed-in customer's own order.
 *
 * The customer is resolved from the Sanctum token, never from tool arguments.
 * A number that belongs to another customer returns `not_found` (never 403)
 * so the tool cannot be used to enumerate orders. Personal contact details
 * and the delivery address are never included in the payload.
 */
class GetMyOrder implements Tool
{
    public function __construct(
        private readonly ?Customer $customer,
    ) {}

    public function description(): Stringable|string
    {
        return 'Get the signed-in customer\'s own order by order number, or their latest order '
            .'when no number is given. Returns order status, items, totals, delivery status and '
            .'cash-on-delivery summary. Never returns another customer\'s order or personal contact details.';
    }

    public function handle(Request $request): Stringable|string
    {
        if ($this->customer === null) {
            return SupportToolResult::json(['error' => 'unauthenticated']);
        }

        try {
            $data = $request->validate([
                'order_number' => ['nullable', 'string', 'max:30'],
            ]);
        } catch (ValidationException) {
            return SupportToolResult::json(['error' => 'invalid_arguments']);
        }

        $query = Order::query()
            ->where('customer_id', $this->customer->id)
            ->with(['items', 'deliveries', 'cashPayment', 'quotation'])
            ->latest('id');

        if (! empty($data['order_number'])) {
            $query->where('order_number', trim((string) $data['order_number']));
        }

        $order = $query->first();

        if ($order === null) {
            return SupportToolResult::json(['error' => 'not_found']);
        }

        return SupportToolResult::json($this->payload($order));
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'order_number' => $schema->string(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(Order $order): array
    {
        $delivery = $order->deliveries->first();
        $cash = $order->cashPayment;

        return [
            'order_number' => $order->order_number,
            'order_status' => $order->order_status->value,
            'payment_status' => $order->payment_status->value,
            'delivery_status' => $order->delivery_status->value,
            'payment_method' => $order->payment_method,
            'subtotal' => $order->subtotal,
            'discount' => $order->discount,
            'delivery_fee' => $order->delivery_fee,
            'service_fee' => $order->service_fee,
            'total_amount' => $order->total_amount,
            'created_at' => $order->created_at?->toDateString(),
            'quotation' => $order->quotation === null ? null : [
                'quotation_number' => $order->quotation->quotation_number,
                'version' => $order->quotation->version,
                'accepted_at' => $order->quotation->accepted_at?->toDateString(),
            ],
            'items' => $order->items
                ->take(8)
                ->map(fn ($item): array => [
                    'name' => SupportToolResult::clip($item->product_name_snapshot, 120),
                    'quantity' => $item->quantity,
                    'unit' => $item->unit_snapshot,
                    'line_total' => $item->line_total,
                ])
                ->values()
                ->all(),
            'item_count' => $order->items->count(),
            'delivery' => $delivery === null ? null : [
                'delivery_status' => $delivery->delivery_status->value,
                'delivery_partner' => $delivery->delivery_partner,
                'tracking_number' => $delivery->tracking_number,
                'estimated_delivery_date' => $delivery->estimated_delivery_date?->toDateString(),
                'shipped_at' => $delivery->shipped_at?->toDateString(),
                'delivered_at' => $delivery->delivered_at?->toDateString(),
            ],
            'cash_payment' => $cash === null ? null : [
                'status' => $cash->status->value,
                'amount_due' => $cash->amount_due,
                'amount_collected' => $cash->amount_collected,
                'amount_remaining' => $cash->amount_remaining,
                'collected_at' => $cash->collected_at?->toDateString(),
                'receipt_number' => $cash->receipt_number,
            ],
        ];
    }
}
