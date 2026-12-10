<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Daily AI usage counters and billed spend, split by peak/off-peak period.
 */
class SupportUsageDaily extends Model
{
    use HasFactory;

    /**
     * The table name does not follow Laravel's pluralisation (daily, not
     * dailies) because it is a per-day counter table.
     *
     * @var string
     */
    protected $table = 'support_usage_daily';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'date',
        'calls',
        'peak_calls',
        'off_peak_calls',
        'input_tokens',
        'output_tokens',
        'cache_read_tokens',
        'cache_write_tokens',
        'cost_micro_usd',
        'peak_cost_micro_usd',
        'off_peak_cost_micro_usd',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'calls' => 'integer',
            'peak_calls' => 'integer',
            'off_peak_calls' => 'integer',
            'input_tokens' => 'integer',
            'output_tokens' => 'integer',
            'cache_read_tokens' => 'integer',
            'cache_write_tokens' => 'integer',
            'cost_micro_usd' => 'integer',
            'peak_cost_micro_usd' => 'integer',
            'off_peak_cost_micro_usd' => 'integer',
        ];
    }

    public static function forDate(string $date): self
    {
        return self::query()->firstOrCreate(['date' => $date]);
    }
}
