<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Admin-compiled requests may contain items that are not in the catalog
     * (free-text lines). Those rows keep their own name/SKU/unit snapshot and
     * have no product or supplier link.
     */
    public function up(): void
    {
        Schema::table('quotation_items', function (Blueprint $table) {
            $table->foreignId('product_id')->nullable()->change();
            $table->foreignId('supplier_id')->nullable()->change();
        });

        Schema::table('quotation_items', function (Blueprint $table) {
            $table->string('sku_snapshot')->nullable()->after('product_name_snapshot');
            $table->string('unit_snapshot')->nullable()->after('sku_snapshot');
            $table->boolean('is_manual')->default(false)->after('unit_snapshot');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('quotation_items', function (Blueprint $table) {
            $table->dropColumn(['sku_snapshot', 'unit_snapshot', 'is_manual']);
        });

        Schema::table('quotation_items', function (Blueprint $table) {
            $table->foreignId('product_id')->nullable(false)->change();
            $table->foreignId('supplier_id')->nullable(false)->change();
        });
    }
};
