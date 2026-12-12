<?php

namespace App\Services\Support;

use App\Models\SupportUsageDaily;
use App\Services\Setting\SettingService;
use Carbon\CarbonInterface;
use Laravel\Ai\Responses\Data\TextUsage;
use Throwable;

/**
 * Enforces the AI support feature switch and cost/usage caps.
 */
class SupportCostGuard
{
    public function __construct(
        private readonly SettingService $settings,
        private readonly SupportPricing $pricing,
    ) {}

    /**
     * The reason the feature may not answer right now, or null when allowed.
     *
     * Order: disabled, monthly budget, daily calls. Individual conversations
     * have no separate cap; the daily allowance is the only message cap.
     */
    public function blockReason(): ?string
    {
        if (! $this->settings->aiSupportEnabled()) {
            return 'disabled';
        }

        if ($this->monthlyMicroUsd() >= $this->budgetMicroUsd()) {
            return 'budget';
        }

        if ($this->todayCalls() >= $this->dailyLimit()) {
            return 'daily_limit';
        }

        return null;
    }

    /**
     * Record one completed model call and its token usage.
     *
     * Usage tracking is telemetry, not part of the answer. A schema mismatch
     * or a transient write failure must not turn a successful AI reply into a
     * 500 for the customer, so the failure is reported and the reply stands.
     */
    public function record(TextUsage $usage, ?CarbonInterface $at = null, ?string $model = null): void
    {
        try {
            $this->storeUsage($usage, $at, $model);
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    private function storeUsage(TextUsage $usage, ?CarbonInterface $at = null, ?string $model = null): void
    {
        $at ??= now();
        $row = SupportUsageDaily::forDate($at->copy()->utc()->toDateString());

        $cacheRead = (int) ($usage->cacheReadInputTokens ?? 0);
        $cacheWrite = (int) ($usage->cacheWriteInputTokens ?? 0);
        $costMicro = $this->pricing->costMicroUsd($usage, $at, $model);
        $isPeak = $this->pricing->isPeak($at);

        $row->forceFill([
            'calls' => $row->calls + 1,
            'peak_calls' => $row->peak_calls + ($isPeak ? 1 : 0),
            'off_peak_calls' => $row->off_peak_calls + ($isPeak ? 0 : 1),
            'input_tokens' => $row->input_tokens + $usage->inputTokens,
            'output_tokens' => $row->output_tokens + $usage->outputTokens,
            'cache_read_tokens' => $row->cache_read_tokens + $cacheRead,
            'cache_write_tokens' => $row->cache_write_tokens + $cacheWrite,
            'cost_micro_usd' => $row->cost_micro_usd + $costMicro,
            'peak_cost_micro_usd' => $row->peak_cost_micro_usd + ($isPeak ? $costMicro : 0),
            'off_peak_cost_micro_usd' => $row->off_peak_cost_micro_usd + ($isPeak ? 0 : $costMicro),
        ])->save();
    }

    public function todayCalls(): int
    {
        return (int) SupportUsageDaily::query()
            ->where('date', now()->toDateString())
            ->value('calls');
    }

    public function monthlyMicroUsd(): int
    {
        return (int) SupportUsageDaily::query()
            ->whereBetween('date', [
                now()->startOfMonth()->toDateString(),
                now()->endOfMonth()->toDateString(),
            ])
            ->sum('cost_micro_usd');
    }

    public function budgetMicroUsd(): int
    {
        return (int) round(((float) config('ai_support.monthly_budget_usd')) * 1_000_000);
    }

    /**
     * Super-admin-configured daily message cap, with the env default as a
     * fallback while the setting row is missing.
     */
    public function dailyLimit(): int
    {
        return $this->settings->aiSupportDailyMessageLimit();
    }

    /**
     * Read-only status for the admin panel and the public config endpoint.
     *
     * `all_time` is the application's own usage, not the DeepSeek account
     * balance. It survives conversation deletion because it is kept in the
     * daily ledger rather than derived from the transcript.
     *
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $today = $this->aggregate(now()->toDateString(), now()->toDateString());
        $month = $this->aggregate(
            now()->startOfMonth()->toDateString(),
            now()->endOfMonth()->toDateString(),
        );
        $allTime = $this->aggregate();
        $allTime['since'] = SupportUsageDaily::query()->min('date');

        return [
            'today' => $today,
            'month' => $month,
            'all_time' => $allTime,
            'budget_micro_usd' => $this->budgetMicroUsd(),
            'daily_limit' => $this->dailyLimit(),
            'remaining_today' => max(0, $this->dailyLimit() - $today['calls']),
        ];
    }

    /**
     * Sum the daily ledger for an optional date range.
     *
     * @return array<string, int>
     */
    private function aggregate(?string $from = null, ?string $to = null): array
    {
        $query = SupportUsageDaily::query();

        if ($from !== null && $to !== null) {
            $query->whereBetween('date', [$from, $to]);
        }

        $row = $query->selectRaw(
            'COALESCE(SUM(calls), 0) as calls, '
            .'COALESCE(SUM(peak_calls), 0) as peak_calls, '
            .'COALESCE(SUM(off_peak_calls), 0) as off_peak_calls, '
            .'COALESCE(SUM(input_tokens), 0) as input_tokens, '
            .'COALESCE(SUM(output_tokens), 0) as output_tokens, '
            .'COALESCE(SUM(cache_read_tokens), 0) as cache_read_tokens, '
            .'COALESCE(SUM(cache_write_tokens), 0) as cache_write_tokens, '
            .'COALESCE(SUM(cost_micro_usd), 0) as cost_micro_usd, '
            .'COALESCE(SUM(peak_cost_micro_usd), 0) as peak_cost_micro_usd, '
            .'COALESCE(SUM(off_peak_cost_micro_usd), 0) as off_peak_cost_micro_usd',
        )->first();

        $input = (int) ($row->input_tokens ?? 0);
        $output = (int) ($row->output_tokens ?? 0);
        $cost = (int) ($row->cost_micro_usd ?? 0);
        $peakCost = (int) ($row->peak_cost_micro_usd ?? 0);
        $offPeakCost = (int) ($row->off_peak_cost_micro_usd ?? 0);

        return [
            'calls' => (int) ($row->calls ?? 0),
            'peak_calls' => (int) ($row->peak_calls ?? 0),
            'off_peak_calls' => (int) ($row->off_peak_calls ?? 0),
            'input_tokens' => $input,
            'output_tokens' => $output,
            'cache_read_tokens' => (int) ($row->cache_read_tokens ?? 0),
            'cache_write_tokens' => (int) ($row->cache_write_tokens ?? 0),
            'total_tokens' => $input + $output,
            'cost_micro_usd' => $cost,
            'peak_cost_micro_usd' => $peakCost,
            'off_peak_cost_micro_usd' => $offPeakCost,
            // Rows written before peak/off-peak pricing have no split. Keep
            // the remainder visible instead of hiding the legacy estimate.
            'legacy_cost_micro_usd' => max(0, $cost - $peakCost - $offPeakCost),
        ];
    }
}
