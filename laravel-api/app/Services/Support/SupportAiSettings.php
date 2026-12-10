<?php

namespace App\Services\Support;

use App\Services\Setting\SettingService;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\AiManager;
use Throwable;

/**
 * Applies the dashboard-managed DeepSeek credentials to the AI SDK.
 *
 * The key lives encrypted in master settings. It is copied into the runtime
 * provider config only for the request that needs it, so the secret never
 * needs a config cache entry or a deploy. The provider instance is forgotten
 * so a key change takes effect on the next message.
 */
class SupportAiSettings
{
    public function __construct(
        private readonly SettingService $settings,
    ) {}

    public function model(): string
    {
        return $this->settings->aiSupportModel();
    }

    public function applyProviderConfig(): void
    {
        $key = $this->settings->aiSupportApiKey();

        if ($key === null || $key === '') {
            return;
        }

        config(['ai.providers.deepseek.key' => $key]);
        app(AiManager::class)->forgetInstance('deepseek');
    }

    /**
     * Check the saved DeepSeek key against the balance endpoint.
     *
     * This is a free call and does not consume model tokens. It only proves
     * the key is accepted by DeepSeek; the model is checked on the first
     * support message.
     *
     * @return array{ok: bool, error?: string, currency?: string, total_balance?: string, is_available?: bool}
     */
    public function testConnection(): array
    {
        $key = $this->settings->aiSupportApiKey();

        if ($key === null || $key === '') {
            return ['ok' => false, 'error' => 'missing_key'];
        }

        try {
            $response = Http::withToken($key)
                ->acceptJson()
                ->timeout(10)
                ->get('https://api.deepseek.com/user/balance');
        } catch (Throwable) {
            return ['ok' => false, 'error' => 'unreachable'];
        }

        if (! $response->successful()) {
            return ['ok' => false, 'error' => 'invalid_key'];
        }

        $data = $response->json();
        $infos = is_array($data['balance_infos'] ?? null) ? $data['balance_infos'] : [];
        $usd = null;

        foreach ($infos as $info) {
            if (is_array($info) && ($info['currency'] ?? null) === 'USD') {
                $usd = $info;
                break;
            }
        }

        $info = $usd ?? (is_array($infos[0] ?? null) ? $infos[0] : []);

        return [
            'ok' => true,
            'is_available' => (bool) ($data['is_available'] ?? false),
            'currency' => is_string($info['currency'] ?? null) ? $info['currency'] : null,
            'total_balance' => is_string($info['total_balance'] ?? null) ? $info['total_balance'] : null,
        ];
    }
}
