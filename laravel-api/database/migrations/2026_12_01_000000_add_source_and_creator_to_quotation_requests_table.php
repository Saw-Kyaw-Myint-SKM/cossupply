<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Distinguish customer-submitted requests from requests an Admin compiles
     * on the customer's behalf (for example a product list sent over Viber).
     *
     * `source` is `customer` for every pre-existing row; only admin-authored
     * requests may have their item snapshots edited later.
     */
    public function up(): void
    {
        Schema::table('quotation_requests', function (Blueprint $table) {
            $table->string('source')->default('customer')->after('status');
            $table->foreignId('created_by_admin_id')
                ->nullable()
                ->after('source')
                ->constrained('admins')
                ->nullOnDelete();

            $table->index('source');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('quotation_requests', function (Blueprint $table) {
            $table->dropIndex(['source']);
            $table->dropConstrainedForeignId('created_by_admin_id');
            $table->dropColumn('source');
        });
    }
};
