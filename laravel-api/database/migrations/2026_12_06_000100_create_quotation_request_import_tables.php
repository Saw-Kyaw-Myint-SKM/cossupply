<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Reference data parsed from a customer's Excel/CSV upload.
     *
     * The quotation request and its `quotation_items` remain the source of
     * truth. These tables preserve the file rows for Admin review until a
     * super admin deletes the row data after the request is accepted.
     */
    public function up(): void
    {
        // Recover from a previous failed attempt on MySQL (the original
        // generated foreign-key name exceeded the 64-character limit). These
        // tables are new in this migration, so there is no earlier data to
        // preserve when the migration is retried before being recorded.
        Schema::dropIfExists('quotation_request_import_rows');
        Schema::dropIfExists('quotation_request_imports');

        Schema::create('quotation_request_imports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quotation_request_id')
                ->unique()
                ->constrained('quotation_requests')
                ->cascadeOnDelete();
            $table->string('file_name');
            $table->string('file_type', 10);
            $table->unsignedInteger('parsed_row_count')->default(0);
            $table->unsignedInteger('accepted_row_count')->default(0);
            $table->unsignedInteger('skipped_row_count')->default(0);
            $table->timestamps();
        });

        Schema::create('quotation_request_import_rows', function (Blueprint $table) {
            $table->id();
            // Short explicit names: MySQL caps identifiers at 64 characters
            // and the generated names for this table are longer.
            $table->foreignId('quotation_request_import_id')
                ->constrained('quotation_request_imports', 'id', 'qr_import_rows_import_fk')
                ->cascadeOnDelete();
            $table->unsignedInteger('row_number');
            $table->string('product_name')->nullable();
            $table->unsignedInteger('quantity')->nullable();
            $table->string('unit', 50)->nullable();
            $table->string('status', 20)->default('accepted');
            $table->string('error_message')->nullable();
            $table->timestamps();

            $table->index(
                ['quotation_request_import_id', 'status'],
                'qr_import_rows_import_status_idx',
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quotation_request_import_rows');
        Schema::dropIfExists('quotation_request_imports');
    }
};
