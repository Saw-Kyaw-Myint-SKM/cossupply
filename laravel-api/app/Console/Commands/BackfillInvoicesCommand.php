<?php

namespace App\Console\Commands;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Services\Order\OrderInvoiceService;
use Illuminate\Console\Command;
use Throwable;

/**
 * Issues invoices for orders confirmed before the invoice feature shipped.
 *
 * Cancelled and supplier-unavailable orders are skipped: they were never
 * billable. The generator is the same one used at confirmation time, so
 * numbering matches newly confirmed orders.
 */
class BackfillInvoicesCommand extends Command
{
    /**
     * @var string
     */
    protected $signature = 'invoices:backfill
                            {--dry-run : List the orders that would receive an invoice without writing anything}';

    /**
     * @var string
     */
    protected $description = 'Issue invoices for already-confirmed orders that do not have one';

    public function handle(OrderInvoiceService $invoices): int
    {
        $statuses = [
            OrderStatus::PREPARING->value,
            OrderStatus::READY_TO_SHIP->value,
            OrderStatus::OUT_FOR_DELIVERY->value,
            OrderStatus::DELIVERED->value,
            OrderStatus::COMPLETED->value,
            OrderStatus::DELIVERY_FAILED->value,
            OrderStatus::RETURNED->value,
        ];

        $query = Order::query()
            ->whereIn('order_status', $statuses)
            ->whereDoesntHave('invoice')
            ->orderBy('id');

        $total = (clone $query)->count();

        if ($total === 0) {
            $this->info('Every confirmed order already has an invoice.');

            return self::SUCCESS;
        }

        if ($this->option('dry-run')) {
            $query->chunkById(100, function ($orders): void {
                foreach ($orders as $order) {
                    $this->line(sprintf(
                        '#%d %s (%s)',
                        $order->id,
                        $order->order_number,
                        $order->order_status->value,
                    ));
                }
            });

            $this->newLine();
            $this->info("Dry run: {$total} order(s) would receive an invoice.");

            return self::SUCCESS;
        }

        $issued = 0;
        $failed = 0;

        $query->chunkById(50, function ($orders) use ($invoices, &$issued, &$failed): void {
            foreach ($orders as $order) {
                try {
                    $invoice = $invoices->issueFor($order);
                    $this->line(sprintf(
                        '#%d %s → %s',
                        $order->id,
                        $order->order_number,
                        $invoice->invoice_number,
                    ));
                    $issued++;
                } catch (Throwable $exception) {
                    $this->error(sprintf(
                        '#%d %s failed: %s',
                        $order->id,
                        $order->order_number,
                        $exception->getMessage(),
                    ));
                    $failed++;
                }
            }
        });

        $this->newLine();
        $this->info("Done. Issued: {$issued}, failed: {$failed}.");

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }
}
