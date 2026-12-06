<?php

namespace App\Services\Support;

use App\Models\SupportUsageDaily;
use App\Services\Setting\SettingService;
use Laravel\Ai\Responses\Data\TextUsage;

/**
 * Enforces the AI support feature switch and cost/usage caps.
 */
class SupportCostGuard
{
    public function __construct(
        private readonly SettingService $settings,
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
     */
    public function record(TextUsage $usage): void
    {
        $date = now()->toDateString();
        $row = SupportUsageDaily::forDate($date);

        $cacheRead = (int) ($usage->cacheReadInputTokens ?? 0);
        $cacheWrite = (int) ($usage->cacheWriteInputTokens ?? 0);
        $uncachedInput = max(0, $usage->inputTokens - $cacheRead);

        $prices = config('ai_support.prices');
        $costUsd = ($uncachedInput / 1_000_000) * (float) $prices['input_per_million_usd']
            + ($cacheRead / 1_000_000) * (float) $prices['cache_read_per_million_usd']
            + ($usage->outputTokens / 1_000_000) * (float) $prices['output_per_million_usd'];
        $costMicro = (int) round($costUsd * 1_000_000);

        $row->forceFill([
            'calls' => $row->calls + 1,
            'input_tokens' => $row->input_tokens + $usage->inputTokens,
            'output_tokens' => $row->output_tokens + $usage->outputTokens,
            'cache_read_tokens' => $row->cache_read_tokens + $cacheRead,
            'cache_write_tokens' => $row->cache_write_tokens + $cacheWrite,
            'cost_micro_usd' => $row->cost_micro_usd + $costMicro,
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
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $today = SupportUsageDaily::query()
            ->where('date', now()->toDateString())
            ->first();

        return [
            'today' => [
                'calls' => (int) ($today?->calls ?? 0),
                'input_tokens' => (int) ($today?->input_tokens ?? 0),
                'output_tokens' => (int) ($today?->output_tokens ?? 0),
                'cost_micro_usd' => (int) ($today?->cost_micro_usd ?? 0),
            ],
            'month' => [
                'cost_micro_usd' => $this->monthlyMicroUsd(),
            ],
            'budget_micro_usd' => $this->budgetMicroUsd(),
            'daily_limit' => $this->dailyLimit(),
            'remaining_today' => max(0, $this->dailyLimit() - (int) ($today?->calls ?? 0)),
        ];
    }
}
