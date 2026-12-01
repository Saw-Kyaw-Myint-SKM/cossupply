<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * One invoice per order, issued when the supplier confirms the order.
     * Customer details, item lines and totals are snapshotted so the issued
     * document does not change when the order is updated later.
     */
    public function up(): void
    {
        Schema::create('order_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->unique()->constrained()->restrictOnDelete();
            $table->string('invoice_number')->unique();
            $table->string('status')->default('ISSUED');
            $table->timestamp('issued_at');
            $table->timestamp('voided_at')->nullable();

            $table->string('customer_name');
            $table->string('company_name')->nullable();
            $table->string('phone');
            $table->string('email')->nullable();
            $table->string('delivery_address');
            $table->string('city');
            $table->string('township')->nullable();
            $table->string('landmark')->nullable();

            $table->unsignedBigInteger('subtotal');
            $table->unsignedBigInteger('discount')->default(0);
            $table->unsignedBigInteger('delivery_fee')->default(0);
            $table->unsignedInteger('service_fee_percentage')->default(0);
            $table->unsignedBigInteger('service_fee')->default(0);
            $table->unsignedBigInteger('total_amount');
            $table->string('currency', 3)->default('MMK');

            $table->json('items');
            $table->string('file_path')->nullable();
            $table->foreignId('generated_by')->nullable()->constrained('admins')->nullOnDelete();
            $table->text('note')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('order_invoices');
    }
};
