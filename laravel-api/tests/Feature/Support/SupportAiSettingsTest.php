<?php

namespace Tests\Feature\Support;

use App\Models\Setting;
use App\Services\Setting\SettingService;
use App\Services\Support\SupportAiSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SupportAiSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_applies_the_stored_key_to_the_provider_config(): void
    {
        Setting::query()->where('key', 'ai_support_api_key')->update([
            'value' => Crypt::encryptString('sk-stored-key'),
        ]);

        app(SupportAiSettings::class)->applyProviderConfig();

        $this->assertSame('sk-stored-key', config('ai.providers.deepseek.key'));
    }

    public function test_it_falls_back_to_the_environment_key_when_the_setting_is_empty(): void
    {
        config(['ai.providers.deepseek.key' => 'sk-env-key']);

        Setting::query()->where('key', 'ai_support_api_key')->update(['value' => '']);

        $this->assertSame('sk-env-key', app(SettingService::class)->aiSupportApiKey());
        $this->assertSame('sk-env-key', config('ai.providers.deepseek.key'));
    }

    public function test_the_connection_test_reads_the_saved_key_and_balance(): void
    {
        Setting::query()->where('key', 'ai_support_api_key')->update([
            'value' => Crypt::encryptString('sk-stored-key'),
        ]);

        Http::fake([
            'api.deepseek.com/user/balance' => Http::response([
                'is_available' => true,
                'balance_infos' => [
                    [
                        'currency' => 'USD',
                        'total_balance' => '1.97',
                        'granted_balance' => '0.00',
                        'topped_up_balance' => '1.97',
                    ],
                ],
            ]),
        ]);

        $result = app(SupportAiSettings::class)->testConnection();

        $this->assertTrue($result['ok']);
        $this->assertTrue($result['is_available']);
        $this->assertSame('USD', $result['currency']);
        $this->assertSame('1.97', $result['total_balance']);

        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.deepseek.com/user/balance'
            && $request->hasHeader('Authorization', 'Bearer sk-stored-key'));
    }

    public function test_the_connection_test_reports_a_missing_key(): void
    {
        config(['ai.providers.deepseek.key' => null]);
        Setting::query()->where('key', 'ai_support_api_key')->update(['value' => '']);

        $result = app(SupportAiSettings::class)->testConnection();

        $this->assertFalse($result['ok']);
        $this->assertSame('missing_key', $result['error']);
    }
}
