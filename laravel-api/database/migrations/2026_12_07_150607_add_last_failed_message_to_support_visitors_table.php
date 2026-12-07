<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Remember a prompt that could not be answered because the provider was
     * unreachable. The SDK does not persist a turn that fails before its first
     * step, so without this the next short follow-up loses its context.
     */
    public function up(): void
    {
        Schema::table('support_visitors', function (Blueprint $table) {
            $table->text('last_failed_message')->nullable()->after('customer_id');
            $table->timestamp('last_failed_at')->nullable()->after('last_failed_message');
        });
    }

    public function down(): void
    {
        Schema::table('support_visitors', function (Blueprint $table) {
            $table->dropColumn(['last_failed_message', 'last_failed_at']);
        });
    }
};
