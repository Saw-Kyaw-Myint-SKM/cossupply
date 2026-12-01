<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Snapshot the quotation line's unit ("pcs", "box", …) on the order item.
     *
     * The unit is presentation only — totals stay locked to the snapshot
     * quantity and unit price — but a printed receipt needs to show it, and
     * catalog units can change after the order is placed.
     */
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->string('unit_snapshot', 50)->nullable()->after('sku_snapshot');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn('unit_snapshot');
        });
    }
};
