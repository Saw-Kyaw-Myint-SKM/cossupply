<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Seed the AI support feature toggle. It ships disabled and is exposed to
     * the storefront through the public settings endpoint.
     */
    public function up(): void
    {
        $exists = DB::table('settings')->where('key', 'ai_support_enabled')->exists();

        if ($exists) {
            return;
        }

        DB::table('settings')->insert([
            'key' => 'ai_support_enabled',
            'value' => '0',
            'value_type' => 'boolean',
            'group_name' => 'support',
            'label' => 'AI Support Chat',
            'description' => 'Show the AI support chat widget on the storefront.',
            'is_public' => true,
            'updated_by_admin_id' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('settings')->where('key', 'ai_support_enabled')->delete();
    }
};
