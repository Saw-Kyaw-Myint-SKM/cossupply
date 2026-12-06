<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Move the AI support daily message cap from an env-only default into a
     * super-admin-editable master setting. The env value seeds the row so an
     * existing deployment keeps its current cap.
     */
    public function up(): void
    {
        $exists = DB::table('settings')
            ->where('key', 'ai_support_daily_message_limit')
            ->exists();

        if ($exists) {
            return;
        }

        DB::table('settings')->insert([
            'key' => 'ai_support_daily_message_limit',
            'value' => (string) config('ai_support.daily_message_limit', 30),
            'value_type' => 'integer',
            'group_name' => 'support',
            'label' => 'AI Daily Message Limit',
            'description' => 'Maximum AI support messages per day. Only a super admin can change this safety cap.',
            'is_public' => false,
            'updated_by_admin_id' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('settings')
            ->where('key', 'ai_support_daily_message_limit')
            ->delete();
    }
};
