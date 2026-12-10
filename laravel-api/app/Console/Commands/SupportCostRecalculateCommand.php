<?php

namespace App\Console\Commands;

use App\Ai\Agents\SupportAgent;
use App\Models\SupportUsageDaily;
use App\Services\Support\SupportPricing;
use Illuminate\Console\Command;
use Laravel\Ai\Models\ConversationMessage;
use Laravel\Ai\Responses\Data\TextUsage;

/**
 * Rebuild the peak/off-peak split for daily rows from the SDK message usage.
 *
 * A day is only rewritten when the message ledger still matches the daily
 * row exactly. Rows with deleted conversations keep their original estimate
 * and are reported as skipped instead of being silently under-counted.
 */
class SupportCostRecalculateCommand extends Command
{
    protected $signature = 'support:cost:recalculate
        {--from= : First date (Y-m-d)}
        {--to= : Last date (Y-m-d)}
        {--dry-run : Show what would change without writing}';

    protected $description = 'Recalculate AI support cost from stored token usage';

    public function handle(SupportPricing $pricing): int
    {
        $query = SupportUsageDaily::query()->orderBy('date');

        $from = $this->option('from');
        $to = $this->option('to');

        if (is_string($from) && $from !== '') {
            $query->whereDate('date', '>=', $from);
        }

        if (is_string($to) && $to !== '') {
            $query->whereDate('date', '<=', $to);
        }

        $dryRun = (bool) $this->option('dry-run');
        $updated = 0;
        $skipped = 0;

        foreach ($query->get() as $row) {
            $messages = ConversationMessage::query()
                ->where('agent', SupportAgent::class)
                ->where('role', 'assistant')
                ->whereDate('created_at', $row->date)
                ->orderBy('created_at')
                ->get(['created_at', 'usage', 'meta']);

            if ($messages->isEmpty()) {
                $this->line("{$row->date}: skipped (no messages)");
                $skipped++;

                continue;
            }

            $calls = 0;
            $peakCalls = 0;
            $offPeakCalls = 0;
            $input = 0;
            $output = 0;
            $cacheRead = 0;
            $cacheWrite = 0;
            $peakCost = 0;
            $offPeakCost = 0;

            foreach ($messages as $message) {
                $usage = $message->usage;

                if (! is_array($usage) || $usage === []) {
                    continue;
                }

                $textUsage = TextUsage::fromArray($usage);
                $createdAt = $message->created_at;

                if ($createdAt === null) {
                    continue;
                }

                $meta = is_array($message->meta) ? $message->meta : [];
                $model = is_string($meta['model'] ?? null) ? $meta['model'] : null;

                $cost = $pricing->costMicroUsd($textUsage, $createdAt, $model);
                $isPeak = $pricing->isPeak($createdAt);

                $calls++;
                $peakCalls += $isPeak ? 1 : 0;
                $offPeakCalls += $isPeak ? 0 : 1;
                $input += $textUsage->inputTokens;
                $output += $textUsage->outputTokens;
                $cacheRead += (int) ($textUsage->cacheReadInputTokens ?? 0);
                $cacheWrite += (int) ($textUsage->cacheWriteInputTokens ?? 0);
                $peakCost += $isPeak ? $cost : 0;
                $offPeakCost += $isPeak ? 0 : $cost;
            }

            if ($calls === 0) {
                $this->line("{$row->date}: skipped (no token usage)");
                $skipped++;

                continue;
            }

            if (
                $calls !== $row->calls
                || $input !== $row->input_tokens
                || $output !== $row->output_tokens
                || $cacheRead !== $row->cache_read_tokens
                || $cacheWrite !== $row->cache_write_tokens
            ) {
                $this->warn("{$row->date}: skipped (daily row and message ledger do not match)");
                $skipped++;

                continue;
            }

            $cost = $peakCost + $offPeakCost;
            $previousCost = (int) $row->cost_micro_usd;

            if ($dryRun) {
                $this->line(sprintf(
                    '%s: would update cost %d -> %d micro-USD (peak %d, off-peak %d)',
                    $row->date,
                    $row->cost_micro_usd,
                    $cost,
                    $peakCost,
                    $offPeakCost,
                ));
                $updated++;

                continue;
            }

            $row->forceFill([
                'peak_calls' => $peakCalls,
                'off_peak_calls' => $offPeakCalls,
                'cost_micro_usd' => $cost,
                'peak_cost_micro_usd' => $peakCost,
                'off_peak_cost_micro_usd' => $offPeakCost,
            ])->save();

            $this->line(sprintf(
                '%s: updated cost %d -> %d micro-USD (peak %d, off-peak %d)',
                $row->date,
                $previousCost,
                $cost,
                $peakCost,
                $offPeakCost,
            ));
            $updated++;
        }

        $this->info(sprintf(
            '%s %d day(s), skipped %d.',
            $dryRun ? 'Would update' : 'Updated',
            $updated,
            $skipped,
        ));

        return self::SUCCESS;
    }
}
