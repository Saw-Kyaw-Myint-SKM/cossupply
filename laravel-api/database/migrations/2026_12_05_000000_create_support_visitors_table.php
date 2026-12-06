<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Anonymous storefront visitors that own an AI support conversation.
     *
     * The raw token is returned once to the SPA; only its SHA-256 hash is
     * stored here. `customer_id` pins the token to one identity so a shared
     * browser cannot carry another account's history.
     */
    public function up(): void
    {
        Schema::create('support_visitors', function (Blueprint $table) {
            $table->id();
            $table->char('token_hash', 64)->unique();
            $table->string('ip_address', 45)->nullable();
            $table->char('locale', 2)->default('en');
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('support_visitors');
    }
};
