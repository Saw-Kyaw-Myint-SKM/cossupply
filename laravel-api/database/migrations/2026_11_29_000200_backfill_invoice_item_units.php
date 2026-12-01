<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Add the missing display-only unit to already-issued invoice snapshots.
     *
     * Invoices are immutable, but earlier snapshots never captured the unit,
     * so the new UNIT column would print an em dash on every historical
     * document. Amounts, prices and quantities are untouched.
     */
    public function up(): void
    {
        DB::table('order_invoices')
            ->select(['id', 'order_id', 'items'])
            ->orderBy('id')
            ->chunk(100, function ($invoices): void {
                foreach ($invoices as $invoice) {
                    $items = json_decode((string) $invoice->items, true);

                    if (! is_array($items)) {
                        continue;
                    }

                    $orderItems = DB::table('order_items')
                        ->leftJoin('products', 'products.id', '=', 'order_items.product_id')
                        ->where('order_items.order_id', $invoice->order_id)
                        ->orderBy('order_items.id')
                        ->get(['order_items.unit_snapshot', 'products.unit as product_unit']);

                    $changed = false;

                    foreach ($items as $index => $item) {
                        if (! is_array($item) || trim((string) ($item['unit'] ?? '')) !== '') {
                            continue;
                        }

                        $source = $orderItems[$index] ?? null;
                        $unit = $source?->unit_snapshot;

                        if ($unit === null || trim((string) $unit) === '') {
                            $unit = $source?->product_unit;
                        }

                        if ($unit !== null && trim((string) $unit) !== '') {
                            $items[$index]['unit'] = $unit;
                            $changed = true;
                        }
                    }

                    if ($changed) {
                        DB::table('order_invoices')->where('id', $invoice->id)->update([
                            'items' => json_encode($items),
                        ]);
                    }
                }
            });
    }

    /**
     * Display-only backfill; there is nothing meaningful to reverse.
     */
    public function down(): void
    {
        //
    }
};
