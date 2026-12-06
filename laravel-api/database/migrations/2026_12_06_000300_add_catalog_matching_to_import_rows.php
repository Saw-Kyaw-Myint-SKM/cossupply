<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Exact/possible catalog matches for imported file rows.
     *
     * These are reference suggestions only: the customer request remains a
     * manual line until an Admin adds a catalog line in the version builder.
     */
    public function up(): void
    {
        Schema::table('quotation_request_import_rows', function (Blueprint $table) {
            $table->string('sku', 100)->nullable()->after('product_name');
            $table->string('match_status', 20)->default('unmatched')->after('status');
            $table->foreignId('matched_product_id')
                ->nullable()
                ->after('match_status')
                ->constrained('products', 'id', 'qr_import_rows_matched_product_fk')
                ->nullOnDelete();
            $table->string('matched_product_name')->nullable()->after('matched_product_id');
            $table->json('suggested_products')->nullable()->after('matched_product_name');

            $table->index('match_status', 'qr_import_rows_match_status_idx');
        });

        Schema::table('quotation_requests', function (Blueprint $table) {
            $table->unsignedInteger('unmatched_item_count')
                ->default(0)
                ->after('import_row_count');
        });
    }

    public function down(): void
    {
        Schema::table('quotation_request_import_rows', function (Blueprint $table) {
            $table->dropIndex('qr_import_rows_match_status_idx');
            $table->dropConstrainedForeignId('matched_product_id');
            $table->dropColumn(['sku', 'match_status', 'matched_product_name', 'suggested_products']);
        });

        Schema::table('quotation_requests', function (Blueprint $table) {
            $table->dropColumn('unmatched_item_count');
        });
    }
};
