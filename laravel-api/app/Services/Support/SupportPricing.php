<?php

namespace App\Services\Support;

use Carbon\CarbonInterface;
use Laravel\Ai\Responses\Data\TextUsage;

/**
 * DeepSeek bills tokens at different rates during peak and off-peak hours.
 *
 * Peak hours are 01:00-04:00 and 06:00-10:00 UTC, Monday to Friday, excluding
 * Chinese public holidays. All other hours are billed at half the peak rate.
 * The windows and rates stay in config so a price change never needs a deploy.
 */
class SupportPricing
{
    public function isPeak(CarbonInterface $at): bool
    {
        return $this->period($at) === 'peak';
    }

    /**
     * The billing period for a request: `peak` or `off_peak`.
     */
    public function period(CarbonInterface $at): string
    {
        $at = $at->copy()->utc();

        if (in_array($at->toDateString(), $this->excludedDates(), true)) {
            return 'off_peak';
        }

        if (! in_array($at->dayOfWeekIso, $this->peakDays(), true)) {
            return 'off_peak';
        }

        $minuteOfDay = ($at->hour * 60) + $at->minute;

        foreach ($this->windows() as $window) {
            $start = $this->minuteOfDay($window['start'] ?? null);
            $end = $this->minuteOfDay($window['end'] ?? null);

            if ($start === null || $end === null) {
                continue;
            }

            if ($minuteOfDay >= $start && $minuteOfDay < $end) {
                return 'peak';
            }
        }

        return 'off_peak';
    }

    /**
     * The price table for the model and period that contains the given time.
     *
     * @return array<string, float|int>
     */
    public function rates(CarbonInterface $at, ?string $model = null): array
    {
        $period = $this->period($at);
        $model = $this->model($model);

        $rates = config("ai_support.prices.{$model}.{$period}");

        if (! is_array($rates)) {
            $fallback = (string) config('ai_support.model', 'deepseek-flash');
            $rates = config("ai_support.prices.{$fallback}.{$period}");
        }

        return is_array($rates) ? $rates : [
            'input_per_million_usd' => 0.0,
            'cache_read_per_million_usd' => 0.0,
            'cache_write_per_million_usd' => 0.0,
            'output_per_million_usd' => 0.0,
        ];
    }

    /**
     * Cost in micro-USD (USD x 1,000,000) for one completed model call.
     *
     * `TextUsage::inputTokens` includes cache-read and cache-write tokens, so
     * both must be subtracted before pricing the uncached input.
     */
    public function costMicroUsd(TextUsage $usage, CarbonInterface $at, ?string $model = null): int
    {
        $rates = $this->rates($at, $model);

        $cacheRead = (int) ($usage->cacheReadInputTokens ?? 0);
        $cacheWrite = (int) ($usage->cacheWriteInputTokens ?? 0);
        $uncachedInput = max(0, $usage->inputTokens - $cacheRead - $cacheWrite);

        $inputPrice = (float) ($rates['input_per_million_usd'] ?? 0.0);
        $cacheReadPrice = (float) ($rates['cache_read_per_million_usd'] ?? 0.0);
        $cacheWritePrice = (float) ($rates['cache_write_per_million_usd'] ?? $inputPrice);
        $outputPrice = (float) ($rates['output_per_million_usd'] ?? 0.0);

        $costUsd = ($uncachedInput / 1_000_000) * $inputPrice
            + ($cacheRead / 1_000_000) * $cacheReadPrice
            + ($cacheWrite / 1_000_000) * $cacheWritePrice
            + ($usage->outputTokens / 1_000_000) * $outputPrice;

        return (int) round($costUsd * 1_000_000);
    }

    /**
     * Resolve a supported model name, falling back to the configured default.
     */
    private function model(?string $model): string
    {
        $default = (string) config('ai_support.model', 'deepseek-flash');
        $models = config('ai_support.allowed_models', ['deepseek-flash', 'deepseek-v4-pro']);
        $models = is_array($models) ? array_map('strval', $models) : ['deepseek-flash'];
        $model = $model ?? $default;

        return in_array($model, $models, true) ? $model : $default;
    }

    /**
     * @return array<int, array{start?: string, end?: string}>
     */
    private function windows(): array
    {
        $windows = config('ai_support.peak_windows_utc', []);

        return is_array($windows) ? $windows : [];
    }

    /**
     * @return array<int, int>
     */
    private function peakDays(): array
    {
        $days = config('ai_support.peak_days', [1, 2, 3, 4, 5]);

        if (! is_array($days)) {
            return [1, 2, 3, 4, 5];
        }

        return array_values(array_filter(array_map('intval', $days), fn (int $day): bool => $day >= 1 && $day <= 7));
    }

    /**
     * @return array<int, string>
     */
    private function excludedDates(): array
    {
        $dates = config('ai_support.peak_excluded_dates', []);

        if (! is_array($dates)) {
            return [];
        }

        return array_values(array_filter(array_map(
            fn (mixed $date): string => (string) $date,
            $dates,
        )));
    }

    private function minuteOfDay(mixed $value): ?int
    {
        if (! is_string($value) || preg_match('/^(\d{1,2}):(\d{2})$/', $value, $matches) !== 1) {
            return null;
        }

        $hours = (int) $matches[1];
        $minutes = (int) $matches[2];

        if ($hours > 23 || $minutes > 59) {
            return null;
        }

        return ($hours * 60) + $minutes;
    }
}
