<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Daily AI usage counters and estimated spend.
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
        'input_tokens',
        'output_tokens',
        'cache_read_tokens',
        'cache_write_tokens',
        'cost_micro_usd',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'calls' => 'integer',
            'input_tokens' => 'integer',
            'output_tokens' => 'integer',
            'cache_read_tokens' => 'integer',
            'cache_write_tokens' => 'integer',
            'cost_micro_usd' => 'integer',
        ];
    }

    public static function forDate(string $date): self
    {
        return self::query()->firstOrCreate(['date' => $date]);
    }
}
