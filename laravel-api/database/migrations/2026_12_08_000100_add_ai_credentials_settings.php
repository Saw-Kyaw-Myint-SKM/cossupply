<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Let a super admin manage the DeepSeek credentials from the dashboard.
     *
     * The API key is stored encrypted by SettingService and never returned in
     * plain text; `is_secret` marks the row so responses and audit logs can
     * mask it. An empty stored value falls back to the env configuration.
     */
    public function up(): void
    {
        if (! Schema::hasColumn('settings', 'is_secret')) {
            Schema::table('settings', function (Blueprint $table) {
                $table->boolean('is_secret')->default(false);
            });
        }

        $this->seedSetting([
            'key' => 'ai_support_api_key',
            'value' => '',
            'value_type' => 'string',
            'group_name' => 'support',
            'label' => 'DeepSeek API Key',
            'description' => 'Encrypted DeepSeek API key used by the AI support assistant. Leave empty to use the environment key. Only a super admin can change this.',
            'is_public' => false,
            'is_secret' => true,
        ]);

        $this->seedSetting([
            'key' => 'ai_support_model',
            'value' => (string) config('ai_support.model', 'deepseek-flash'),
            'value_type' => 'string',
            'group_name' => 'support',
            'label' => 'DeepSeek Model',
            'description' => 'Model used by the AI support assistant. Only a super admin can change this.',
            'is_public' => false,
            'is_secret' => false,
        ]);
    }

    public function down(): void
    {
        DB::table('settings')
            ->whereIn('key', ['ai_support_api_key', 'ai_support_model'])
            ->delete();

        if (Schema::hasColumn('settings', 'is_secret')) {
            Schema::table('settings', function (Blueprint $table) {
                $table->dropColumn('is_secret');
            });
        }
    }

    /**
     * @param  array<string, mixed>  $setting
     */
    private function seedSetting(array $setting): void
    {
        $exists = DB::table('settings')->where('key', $setting['key'])->exists();

        if ($exists) {
            return;
        }

        DB::table('settings')->insert([
            ...$setting,
            'updated_by_admin_id' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
};
