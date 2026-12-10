<?php

namespace Tests\Unit\Support;

use App\Services\Support\SupportPricing;
use Carbon\CarbonImmutable;
use Laravel\Ai\Responses\Data\TextUsage;
use Tests\TestCase;

class SupportPricingTest extends TestCase
{
    public function test_weekday_peak_windows_are_priced_as_peak(): void
    {
        $pricing = new SupportPricing;

        // 2026-12-08 is a Tuesday.
        $this->assertTrue($pricing->isPeak(CarbonImmutable::parse('2026-12-08 01:30:00', 'UTC')));
        $this->assertTrue($pricing->isPeak(CarbonImmutable::parse('2026-12-08 09:59:00', 'UTC')));
        $this->assertSame('peak', $pricing->period(CarbonImmutable::parse('2026-12-08 06:00:00', 'UTC')));
    }

    public function test_the_gap_between_peak_windows_is_off_peak(): void
    {
        $pricing = new SupportPricing;

        $this->assertFalse($pricing->isPeak(CarbonImmutable::parse('2026-12-08 04:00:00', 'UTC')));
        $this->assertFalse($pricing->isPeak(CarbonImmutable::parse('2026-12-08 05:59:00', 'UTC')));
        $this->assertFalse($pricing->isPeak(CarbonImmutable::parse('2026-12-08 10:00:00', 'UTC')));
    }

    public function test_weekends_and_excluded_dates_are_off_peak(): void
    {
        $pricing = new SupportPricing;

        // 2026-12-05 is a Saturday.
        $this->assertFalse($pricing->isPeak(CarbonImmutable::parse('2026-12-05 02:00:00', 'UTC')));

        config(['ai_support.peak_excluded_dates' => ['2026-12-08']]);
        $this->assertFalse($pricing->isPeak(CarbonImmutable::parse('2026-12-08 02:00:00', 'UTC')));
    }

    public function test_off_peak_cost_is_half_the_peak_cost(): void
    {
        $pricing = new SupportPricing;
        $usage = new TextUsage(inputTokens: 1_000_000, outputTokens: 1_000_000);

        $peak = $pricing->costMicroUsd($usage, CarbonImmutable::parse('2026-12-08 02:00:00', 'UTC'));
        $offPeak = $pricing->costMicroUsd($usage, CarbonImmutable::parse('2026-12-08 12:00:00', 'UTC'));

        $this->assertSame(1_500_000, $peak);
        $this->assertSame(750_000, $offPeak);
    }

    public function test_model_specific_prices_are_used(): void
    {
        $pricing = new SupportPricing;
        $usage = new TextUsage(inputTokens: 1_000_000, outputTokens: 1_000_000);

        $peak = $pricing->costMicroUsd(
            $usage,
            CarbonImmutable::parse('2026-12-08 02:00:00', 'UTC'),
            'deepseek-v4-pro',
        );
        $offPeak = $pricing->costMicroUsd(
            $usage,
            CarbonImmutable::parse('2026-12-08 12:00:00', 'UTC'),
            'deepseek-v4-pro',
        );

        $this->assertSame(5_280_000, $peak);
        $this->assertSame(2_640_000, $offPeak);
    }

    public function test_cache_read_and_write_tokens_are_subtracted_from_input(): void
    {
        $pricing = new SupportPricing;
        $usage = new TextUsage(
            inputTokens: 1_000_000,
            outputTokens: 0,
            cacheReadInputTokens: 400_000,
            cacheWriteInputTokens: 100_000,
        );

        // 500k uncached input at $0.30 + 400k cache read at $0.006
        // + 100k cache write at $0.30 = $0.1824.
        $this->assertSame(182_400, $pricing->costMicroUsd(
            $usage,
            CarbonImmutable::parse('2026-12-08 02:00:00', 'UTC'),
        ));
    }
}
