<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Counters and ownership for one SDK conversation (`agent_conversations`).
     *
     * The SDK tables do not carry the customer snapshot or the counters the
     * support feature needs, so this sidecar keeps them next to the SDK row.
     */
    public function up(): void
    {
        Schema::create('support_conversations', function (Blueprint $table) {
            $table->id();
            $table->char('conversation_id', 36)->unique();
            $table->foreignId('visitor_id')->constrained('support_visitors')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->char('locale', 2)->default('en');
            $table->unsignedInteger('message_count')->default(0);
            $table->unsignedInteger('consecutive_failures')->default(0);
            $table->string('last_outcome', 25)->nullable();
            $table->boolean('needs_handoff')->default(false);
            $table->timestamp('last_activity_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();

            $table->index(['visitor_id', 'closed_at']);
            $table->index(['customer_id', 'last_activity_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('support_conversations');
    }
};
