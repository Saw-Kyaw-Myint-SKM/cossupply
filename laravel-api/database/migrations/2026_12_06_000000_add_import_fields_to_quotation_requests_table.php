<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Mark how a request entered the system and keep a small, permanent
     * reference to an Excel/CSV upload even after its row data is deleted.
     *
     * `source` still decides whether an Admin may edit the original item
     * snapshots; `intake_channel` is only the intake marker.
     */
    public function up(): void
    {
        Schema::table('quotation_requests', function (Blueprint $table) {
            $table->string('intake_channel', 20)->nullable()->after('source');
            $table->string('source_file_name')->nullable()->after('intake_channel');
            $table->unsignedInteger('import_row_count')->nullable()->after('source_file_name');

            $table->index('intake_channel');
        });
    }

    public function down(): void
    {
        Schema::table('quotation_requests', function (Blueprint $table) {
            $table->dropIndex(['intake_channel']);
            $table->dropColumn(['intake_channel', 'source_file_name', 'import_row_count']);
        });
    }
};
