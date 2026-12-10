<?php

namespace Tests\Feature\Support;

use App\Ai\Agents\SupportAgent;
use App\Models\SupportUsageDaily;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Ai\Models\ConversationMessage;
use Tests\TestCase;

class SupportCostRecalculateCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_rebuilds_the_split_when_the_message_ledger_matches(): void
    {
        SupportUsageDaily::create([
            'date' => '2026-12-08',
            'calls' => 1,
            'input_tokens' => 1_000_000,
            'output_tokens' => 1_000_000,
            'cost_micro_usd' => 1_500_000,
        ]);

        ConversationMessage::create([
            'id' => (string) Str::uuid7(),
            'conversation_id' => (string) Str::uuid7(),
            'participant_type' => 'support_visitor',
            'participant_id' => 1,
            'agent' => SupportAgent::class,
            'role' => 'assistant',
            'content' => '{}',
            'attachments' => [],
            'steps' => [],
            'usage' => [
                'input_tokens' => 1_000_000,
                'output_tokens' => 1_000_000,
                'cache_read_input_tokens' => null,
                'cache_write_input_tokens' => null,
                'reasoning_tokens' => null,
            ],
            'meta' => [],
            'status' => 'completed',
            'created_at' => '2026-12-08 02:00:00',
            'updated_at' => '2026-12-08 02:00:00',
        ]);

        $this->artisan('support:cost:recalculate')->assertExitCode(0);

        $row = SupportUsageDaily::query()->where('date', '2026-12-08')->firstOrFail();

        $this->assertSame(1, $row->peak_calls);
        $this->assertSame(0, $row->off_peak_calls);
        $this->assertSame(1_500_000, $row->peak_cost_micro_usd);
        $this->assertSame(0, $row->off_peak_cost_micro_usd);
        $this->assertSame(1_500_000, $row->cost_micro_usd);
    }

    public function test_it_skips_a_day_whose_messages_no_longer_match(): void
    {
        SupportUsageDaily::create([
            'date' => '2026-12-08',
            'calls' => 2,
            'input_tokens' => 1_000_000,
            'output_tokens' => 1_000_000,
            'cost_micro_usd' => 500,
        ]);

        ConversationMessage::create([
            'id' => (string) Str::uuid7(),
            'conversation_id' => (string) Str::uuid7(),
            'participant_type' => 'support_visitor',
            'participant_id' => 1,
            'agent' => SupportAgent::class,
            'role' => 'assistant',
            'content' => '{}',
            'attachments' => [],
            'steps' => [],
            'usage' => [
                'input_tokens' => 1_000_000,
                'output_tokens' => 1_000_000,
            ],
            'meta' => [],
            'status' => 'completed',
            'created_at' => '2026-12-08 02:00:00',
            'updated_at' => '2026-12-08 02:00:00',
        ]);

        $this->artisan('support:cost:recalculate')->assertExitCode(0);

        $row = SupportUsageDaily::query()->where('date', '2026-12-08')->firstOrFail();

        $this->assertSame(0, $row->peak_calls);
        $this->assertSame(500, $row->cost_micro_usd);
    }
}
