<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Keep the peak/off-peak split next to the existing daily counters.
     *
     * Rows written before this migration keep their old peak-only cost in
     * `cost_micro_usd` and have a zero split; the API exposes the remainder as
     * `legacy_cost_micro_usd` so the report stays honest.
     */
    public function up(): void
    {
        Schema::table('support_usage_daily', function (Blueprint $table) {
            $table->unsignedInteger('peak_calls')->default(0)->after('calls');
            $table->unsignedInteger('off_peak_calls')->default(0)->after('peak_calls');
            $table->unsignedBigInteger('peak_cost_micro_usd')->default(0)->after('cost_micro_usd');
            $table->unsignedBigInteger('off_peak_cost_micro_usd')->default(0)->after('peak_cost_micro_usd');
        });
    }

    public function down(): void
    {
        Schema::table('support_usage_daily', function (Blueprint $table) {
            $table->dropColumn([
                'peak_calls',
                'off_peak_calls',
                'peak_cost_micro_usd',
                'off_peak_cost_micro_usd',
            ]);
        });
    }
};
