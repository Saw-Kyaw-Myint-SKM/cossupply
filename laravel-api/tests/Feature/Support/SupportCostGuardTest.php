<?php

namespace Tests\Feature\Support;

use App\Models\SupportUsageDaily;
use App\Services\Support\SupportCostGuard;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Ai\Responses\Data\TextUsage;
use Tests\TestCase;

class SupportCostGuardTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_records_the_peak_and_off_peak_split(): void
    {
        $guard = app(SupportCostGuard::class);

        $guard->record(
            new TextUsage(inputTokens: 1_000_000, outputTokens: 1_000_000),
            CarbonImmutable::parse('2026-12-08 02:00:00', 'UTC'),
        );
        $guard->record(
            new TextUsage(inputTokens: 1_000_000, outputTokens: 1_000_000),
            CarbonImmutable::parse('2026-12-08 12:00:00', 'UTC'),
        );

        $row = SupportUsageDaily::query()->where('date', '2026-12-08')->firstOrFail();

        $this->assertSame(2, $row->calls);
        $this->assertSame(1, $row->peak_calls);
        $this->assertSame(1, $row->off_peak_calls);
        $this->assertSame(1_500_000, $row->peak_cost_micro_usd);
        $this->assertSame(750_000, $row->off_peak_cost_micro_usd);
        $this->assertSame(2_250_000, $row->cost_micro_usd);
    }

    public function test_the_summary_reports_all_time_application_usage(): void
    {
        SupportUsageDaily::create([
            'date' => '2026-12-01',
            'calls' => 2,
            'peak_calls' => 1,
            'off_peak_calls' => 1,
            'input_tokens' => 1_000,
            'output_tokens' => 100,
            'cache_read_tokens' => 400,
            'cost_micro_usd' => 200,
            'peak_cost_micro_usd' => 100,
            'off_peak_cost_micro_usd' => 100,
        ]);

        SupportUsageDaily::create([
            'date' => '2026-12-08',
            'calls' => 1,
            'off_peak_calls' => 1,
            'input_tokens' => 500,
            'output_tokens' => 50,
            'cache_read_tokens' => 200,
            'cost_micro_usd' => 50,
            'off_peak_cost_micro_usd' => 50,
        ]);

        $summary = app(SupportCostGuard::class)->summary();

        $this->assertSame(3, $summary['all_time']['calls']);
        $this->assertSame(1_500, $summary['all_time']['input_tokens']);
        $this->assertSame(150, $summary['all_time']['output_tokens']);
        $this->assertSame(1_650, $summary['all_time']['total_tokens']);
        $this->assertSame(250, $summary['all_time']['cost_micro_usd']);
        $this->assertSame(100, $summary['all_time']['peak_cost_micro_usd']);
        $this->assertSame(150, $summary['all_time']['off_peak_cost_micro_usd']);
        $this->assertSame(0, $summary['all_time']['legacy_cost_micro_usd']);
        $this->assertSame('2026-12-01', $summary['all_time']['since']);
    }

    public function test_rows_without_a_split_are_reported_as_legacy_cost(): void
    {
        SupportUsageDaily::create([
            'date' => '2026-12-01',
            'calls' => 1,
            'input_tokens' => 100,
            'output_tokens' => 10,
            'cost_micro_usd' => 500,
        ]);

        $summary = app(SupportCostGuard::class)->summary();

        $this->assertSame(500, $summary['all_time']['cost_micro_usd']);
        $this->assertSame(500, $summary['all_time']['legacy_cost_micro_usd']);
    }
}
