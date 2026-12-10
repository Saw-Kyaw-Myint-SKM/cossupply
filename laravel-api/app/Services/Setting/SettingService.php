<?php

namespace App\Services\Setting;

use App\Models\Admin;
use App\Models\Setting;
use App\Services\Audit\AuditLogService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/**
 * Typed key/value master settings engine.
 *
 * Values are stored as strings in the database and exposed through the
 * declared value_type. Every changed setting is written to audit_logs
 * with the prior value, the new value and the responsible admin.
 */
class SettingService
{
    /**
     * Storefront setting that controls how supplier identity is exposed to
     * customers: `CARD` (full card), `NAME` (shop name only) or `HIDDEN`.
     */
    public const SUPPLIER_DISPLAY_KEY = 'storefront_supplier_display';

    public const SUPPLIER_DISPLAY_CARD = 'CARD';

    public const SUPPLIER_DISPLAY_NAME = 'NAME';

    public const SUPPLIER_DISPLAY_HIDDEN = 'HIDDEN';

    /**
     * Storefront AI support chat availability. Ships disabled; an Admin turns
     * it on after the pre-launch checks in tasks/17-ai-support.md.
     */
    public const AI_SUPPORT_ENABLED_KEY = 'ai_support_enabled';

    /**
     * Daily AI support message cap. Only a super admin may change it, so a
     * regular admin cannot remove the cost/usage safety valve.
     */
    public const AI_SUPPORT_DAILY_LIMIT_KEY = 'ai_support_daily_message_limit';

    /**
     * DeepSeek credentials managed from the dashboard. The API key is
     * encrypted at rest and only a super admin may replace or clear it.
     */
    public const AI_SUPPORT_API_KEY_KEY = 'ai_support_api_key';

    public const AI_SUPPORT_MODEL_KEY = 'ai_support_model';

    /**
     * Settings whose values are restricted to the super-admin role.
     *
     * @var list<string>
     */
    public const SUPER_ADMIN_ONLY_KEYS = [
        self::AI_SUPPORT_DAILY_LIMIT_KEY,
        self::AI_SUPPORT_API_KEY_KEY,
        self::AI_SUPPORT_MODEL_KEY,
    ];

    /**
     * Settings whose value is encrypted in the database and masked in API
     * responses and audit logs.
     *
     * @var list<string>
     */
    public const SECRET_KEYS = [
        self::AI_SUPPORT_API_KEY_KEY,
    ];

    /**
     * Read-through cache for the current request, so public resources can ask
     * for the same setting without repeating the query per row.
     *
     * @var array<string, mixed>
     */
    private array $memo = [];

    /**
     * Validation rules for every documented setting key. Keys missing
     * from this map cannot be updated through the API.
     *
     * @var array<string, array<int, string>>
     */
    private const VALUE_RULES = [
        'company_name' => ['string', 'max:255'],
        'company_phone' => ['string', 'max:50'],
        'company_email' => ['string', 'email', 'max:255'],
        'company_address' => ['string', 'max:1000'],
        'default_currency' => ['string', 'in:MMK'],
        'timezone' => ['string', 'timezone'],
        'quotation_number_prefix' => ['string', 'max:10', 'alpha_num'],
        'quotation_validity_days' => ['integer', 'min:1'],
        'quotation_service_fee_percentage' => ['integer', 'min:0', 'max:100'],
        'order_number_prefix' => ['string', 'max:10', 'alpha_num'],
        'invoice_number_prefix' => ['string', 'max:10', 'alpha_num'],
        'default_delivery_fee' => ['integer', 'min:0'],
        'delivery_fee_mode' => ['string', 'in:MANUAL_PER_QUOTATION'],
        'payment_method' => ['string', 'in:CASH_ON_DELIVERY'],
        'require_full_payment' => ['boolean'],
        'require_receipt_number' => ['boolean'],
        'storefront_supplier_display' => ['string', 'in:CARD,NAME,HIDDEN'],
        'ai_support_enabled' => ['boolean'],
        'ai_support_daily_message_limit' => ['integer', 'min:1', 'max:100000'],
        'ai_support_api_key' => ['nullable', 'string', 'max:255'],
        'ai_support_model' => ['string', 'in:deepseek-flash,deepseek-v4-pro'],
    ];

    public function __construct(
        private readonly AuditLogService $auditLogs,
    ) {}

    /**
     * Whether the given key is a documented, updatable setting.
     */
    public static function isKnownKey(string $key): bool
    {
        return array_key_exists($key, self::VALUE_RULES);
    }

    /**
     * Get the validation rules for a setting key.
     *
     * @return array<int, string>
     */
    public static function validationRules(string $key): array
    {
        return self::VALUE_RULES[$key] ?? ['string'];
    }

    /**
     * Whether only a super admin may change the setting.
     */
    public static function isSuperAdminOnly(string $key): bool
    {
        return in_array($key, self::SUPER_ADMIN_ONLY_KEYS, true);
    }

    /**
     * Whether the setting must be encrypted at rest and masked in responses.
     */
    public static function isSecretKey(string $key): bool
    {
        return in_array($key, self::SECRET_KEYS, true);
    }

    /**
     * Read a single setting as its typed value.
     */
    public function get(string $key, mixed $default = null): mixed
    {
        if (! array_key_exists($key, $this->memo)) {
            $setting = Setting::query()->where('key', $key)->first();
            $this->memo[$key] = $setting?->typedValue();
        }

        return $this->memo[$key] ?? $default;
    }

    /**
     * Storefront supplier display mode, always one of the documented values.
     */
    public function supplierDisplay(): string
    {
        $value = $this->get(self::SUPPLIER_DISPLAY_KEY, self::SUPPLIER_DISPLAY_CARD);

        return in_array($value, [
            self::SUPPLIER_DISPLAY_CARD,
            self::SUPPLIER_DISPLAY_NAME,
            self::SUPPLIER_DISPLAY_HIDDEN,
        ], true) ? $value : self::SUPPLIER_DISPLAY_CARD;
    }

    /**
     * Whether the storefront AI support chat is enabled.
     */
    public function aiSupportEnabled(): bool
    {
        return (bool) $this->get(self::AI_SUPPORT_ENABLED_KEY, false);
    }

    /**
     * The super-admin-configured daily AI message cap.
     *
     * Falls back to the environment default when the setting row is missing
     * (for example during an incomplete deploy).
     */
    public function aiSupportDailyMessageLimit(): int
    {
        $value = (int) $this->get(
            self::AI_SUPPORT_DAILY_LIMIT_KEY,
            (int) config('ai_support.daily_message_limit', 30),
        );

        return max(1, $value);
    }

    /**
     * The DeepSeek key configured from the dashboard, falling back to env.
     */
    public function aiSupportApiKey(): ?string
    {
        $stored = $this->get(self::AI_SUPPORT_API_KEY_KEY, '');
        $stored = is_string($stored) ? trim($stored) : '';

        if ($stored !== '') {
            return $stored;
        }

        $fallback = config('ai.providers.deepseek.key');
        $fallback = is_string($fallback) ? trim($fallback) : '';

        return $fallback !== '' ? $fallback : null;
    }

    /**
     * The support assistant model, constrained to the supported DeepSeek list.
     */
    public function aiSupportModel(): string
    {
        $default = (string) config('ai_support.model', 'deepseek-flash');
        $value = $this->get(self::AI_SUPPORT_MODEL_KEY, $default);
        $value = is_string($value) ? $value : $default;

        return in_array($value, $this->aiSupportModels(), true) ? $value : $default;
    }

    /**
     * @return array<int, string>
     */
    public function aiSupportModels(): array
    {
        $models = config('ai_support.allowed_models', ['deepseek-flash', 'deepseek-v4-pro']);

        if (! is_array($models)) {
            return ['deepseek-flash'];
        }

        return array_values(array_filter(array_map(
            fn (mixed $model): string => (string) $model,
            $models,
        )));
    }

    /**
     * Get every setting ordered for display.
     *
     * @return Collection<int, Setting>
     */
    public function all(): Collection
    {
        return Setting::query()
            ->orderBy('group_name')
            ->orderBy('key')
            ->get();
    }

    /**
     * Get every setting as key => typed value.
     *
     * @return array<string, mixed>
     */
    public function values(): array
    {
        return $this->all()
            ->reject(fn (Setting $setting): bool => $setting->is_secret)
            ->mapWithKeys(fn (Setting $setting): array => [$setting->key => $setting->typedValue()])
            ->all();
    }

    /**
     * Get the public settings as key => typed value.
     *
     * Reserved for the public settings capability; no HTTP endpoint is
     * exposed in this task.
     *
     * @return array<string, mixed>
     */
    public function publicValues(): array
    {
        return Setting::query()
            ->public()
            ->where('is_secret', false)
            ->orderBy('key')
            ->get()
            ->mapWithKeys(fn (Setting $setting): array => [$setting->key => $setting->typedValue()])
            ->all();
    }

    /**
     * Update a single setting and audit the change.
     *
     * Returns the unchanged setting without writing an audit entry when
     * the value is identical to the stored value.
     *
     * @throws ModelNotFoundException
     */
    public function update(string $key, mixed $value, Admin $admin, ?string $ip = null): Setting
    {
        return DB::transaction(function () use ($key, $value, $admin, $ip): Setting {
            $setting = Setting::query()->where('key', $key)->lockForUpdate()->first();

            if ($setting === null) {
                throw (new ModelNotFoundException)->setModel(Setting::class, [$key]);
            }

            $this->applyUpdate($setting, $value, $admin, $ip);

            return $setting;
        });
    }

    /**
     * Update multiple settings atomically and audit every changed key.
     *
     * All-or-nothing: any failure rolls the whole batch back. Unchanged
     * keys are returned but not audited.
     *
     * @param  array<string, mixed>  $values
     * @return Collection<int, Setting>
     *
     * @throws ModelNotFoundException
     */
    public function bulkUpdate(array $values, Admin $admin, ?string $ip = null): Collection
    {
        return DB::transaction(function () use ($values, $admin, $ip): Collection {
            $settings = Setting::query()
                ->whereIn('key', array_keys($values))
                ->lockForUpdate()
                ->get()
                ->keyBy('key');

            $updated = new Collection;

            foreach ($values as $key => $value) {
                $setting = $settings->get($key);

                if ($setting === null) {
                    throw (new ModelNotFoundException)->setModel(Setting::class, [$key]);
                }

                $this->applyUpdate($setting, $value, $admin, $ip);

                $updated->push($setting);
            }

            return $updated;
        });
    }

    /**
     * Persist one setting value and audit the change when it differs.
     */
    private function applyUpdate(Setting $setting, mixed $value, Admin $admin, ?string $ip): void
    {
        $normalized = $this->normalizeValue($value, $setting->value_type);
        $isSecret = (bool) $setting->is_secret;

        // Compare the plaintext value for secrets; the stored column holds
        // ciphertext, so a raw comparison would always look different.
        $current = $setting->typedValue();
        $currentComparable = $isSecret ? (string) $current : $setting->value;

        if ($currentComparable === $normalized) {
            return;
        }

        $oldData = [
            'key' => $setting->key,
            'value' => $isSecret ? '[redacted]' : $setting->typedValue(),
        ];

        $stored = $isSecret && $normalized !== ''
            ? Crypt::encryptString($normalized)
            : $normalized;

        $setting->update([
            'value' => $stored,
            'updated_by_admin_id' => $admin->id,
        ]);

        $this->memo[$setting->key] = $setting->typedValue();

        $this->auditLogs->log(
            $admin,
            'setting.updated',
            'setting',
            (string) $setting->id,
            $oldData,
            ['key' => $setting->key, 'value' => $isSecret ? '[redacted]' : $setting->typedValue()],
            $ip,
        );
    }

    /**
     * Convert an incoming value to the string representation stored in DB.
     */
    private function normalizeValue(mixed $value, string $valueType): string
    {
        return match ($valueType) {
            'integer' => (string) (int) $value,
            'boolean' => filter_var($value, FILTER_VALIDATE_BOOLEAN) ? '1' : '0',
            default => (string) $value,
        };
    }
}
