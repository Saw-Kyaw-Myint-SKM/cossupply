<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Repair deployments where the support usage table is missing the
 * peak/off-peak columns that SupportCostGuard writes.
 *
 * The original 2026_12_08 migration adds them in a fresh database. This
 * idempotent follow-up covers databases whose migration history says the
 * original ran but whose table does not contain the columns (for example a
 * restored dump or a skipped release).
 */
return new class extends Migration
{
    /**
     * @var list<string>
     */
    private array $columns = [
        'peak_calls',
        'off_peak_calls',
        'peak_cost_micro_usd',
        'off_peak_cost_micro_usd',
    ];

    public function up(): void
    {
        if (! Schema::hasTable('support_usage_daily')) {
            return;
        }

        $missing = array_values(array_filter(
            $this->columns,
            fn (string $column): bool => ! Schema::hasColumn('support_usage_daily', $column),
        ));

        if ($missing === []) {
            return;
        }

        Schema::table('support_usage_daily', function (Blueprint $table) use ($missing): void {
            if (in_array('peak_calls', $missing, true)) {
                $table->unsignedInteger('peak_calls')->default(0)->after('calls');
            }

            if (in_array('off_peak_calls', $missing, true)) {
                $table->unsignedInteger('off_peak_calls')->default(0)->after('peak_calls');
            }

            if (in_array('peak_cost_micro_usd', $missing, true)) {
                $table->unsignedBigInteger('peak_cost_micro_usd')->default(0)->after('cost_micro_usd');
            }

            if (in_array('off_peak_cost_micro_usd', $missing, true)) {
                $table->unsignedBigInteger('off_peak_cost_micro_usd')->default(0)->after('peak_cost_micro_usd');
            }
        });
    }

    public function down(): void
    {
        // No-op: these columns are owned by the original migration. Dropping
        // them here would make a normal rollback fail when the earlier
        // migration tries to drop them again.
    }
};
