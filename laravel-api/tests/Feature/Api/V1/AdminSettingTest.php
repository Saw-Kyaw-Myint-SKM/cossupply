<?php

namespace Tests\Feature\Api\V1;

use App\Models\Admin;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Setting;
use Database\Seeders\SettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminSettingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(SettingSeeder::class);
    }

    public function test_admin_can_list_all_settings_with_typed_values(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $response = $this->getJson('/api/v1/admin/settings');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(21, 'data.settings')
            ->assertJsonStructure([
                'data' => [
                    'settings' => [
                        ['key', 'value', 'value_type', 'group_name', 'label', 'description', 'is_public', 'super_admin_only', 'updated_at'],
                    ],
                ],
            ]);

        $settings = collect($response->json('data.settings'))->keyBy('key');

        $this->assertSame('MMK', $settings['default_currency']['value']);
        $this->assertSame(7, $settings['quotation_validity_days']['value']);
        $this->assertSame('integer', $settings['quotation_validity_days']['value_type']);
        $this->assertTrue($settings['require_full_payment']['value']);
        $this->assertFalse($settings['quotation_service_fee_percentage']['is_public']);
        $this->assertTrue($settings['company_name']['is_public']);
    }

    public function test_admin_can_update_a_single_setting(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $response = $this->putJson('/api/v1/admin/settings/quotation_validity_days', [
            'value' => 14,
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.setting.key', 'quotation_validity_days')
            ->assertJsonPath('data.setting.value', 14)
            ->assertJsonPath('data.setting.value_type', 'integer');

        $this->assertDatabaseHas('settings', [
            'key' => 'quotation_validity_days',
            'value' => '14',
            'updated_by_admin_id' => $admin->id,
        ]);
    }

    public function test_only_super_admin_can_change_the_ai_daily_message_limit(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->putJson('/api/v1/admin/settings/ai_support_daily_message_limit', ['value' => 25])
            ->assertForbidden();

        $this->assertDatabaseHas('settings', [
            'key' => 'ai_support_daily_message_limit',
            'value' => (string) config('ai_support.daily_message_limit', 30),
        ]);

        $superAdmin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($superAdmin, ['admin']);

        $settings = collect(
            $this->getJson('/api/v1/admin/settings')->assertOk()->json('data.settings'),
        )->keyBy('key');

        $this->assertTrue($settings['ai_support_daily_message_limit']['super_admin_only']);

        $this->putJson('/api/v1/admin/settings/ai_support_daily_message_limit', ['value' => 25])
            ->assertOk()
            ->assertJsonPath('data.setting.value', 25)
            ->assertJsonPath('data.setting.super_admin_only', true);

        $this->assertDatabaseHas('settings', [
            'key' => 'ai_support_daily_message_limit',
            'value' => '25',
            'updated_by_admin_id' => $superAdmin->id,
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'setting.updated',
            'entity_type' => 'setting',
            'admin_id' => $superAdmin->id,
        ]);
    }

    public function test_super_admin_can_store_an_encrypted_masked_api_key(): void
    {
        $superAdmin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($superAdmin, ['admin']);

        $this->putJson('/api/v1/admin/settings/ai_support_api_key', [
            'value' => 'sk-test-secret-1234',
        ])
            ->assertOk()
            ->assertJsonPath('data.setting.key', 'ai_support_api_key')
            ->assertJsonPath('data.setting.value', null)
            ->assertJsonPath('data.setting.is_secret', true)
            ->assertJsonPath('data.setting.has_value', true)
            ->assertJsonPath('data.setting.masked_value', 'sk-••••1234');

        $stored = (string) Setting::query()->where('key', 'ai_support_api_key')->value('value');

        $this->assertNotSame('sk-test-secret-1234', $stored);
        $this->assertSame('sk-test-secret-1234', Crypt::decryptString($stored));

        $audit = AuditLog::query()->latest('id')->firstOrFail();
        $auditJson = json_encode([$audit->old_data, $audit->new_data]);

        $this->assertStringNotContainsString('sk-test-secret-1234', (string) $auditJson);
        $this->assertStringContainsString('[redacted]', (string) $auditJson);
    }

    public function test_super_admin_can_clear_the_stored_api_key(): void
    {
        $superAdmin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($superAdmin, ['admin']);

        $this->putJson('/api/v1/admin/settings/ai_support_api_key', ['value' => 'sk-to-clear'])
            ->assertOk();

        $this->putJson('/api/v1/admin/settings/ai_support_api_key', ['value' => ''])
            ->assertOk()
            ->assertJsonPath('data.setting.value', null)
            ->assertJsonPath('data.setting.has_value', false);

        $this->assertDatabaseHas('settings', [
            'key' => 'ai_support_api_key',
            'value' => '',
        ]);
    }

    public function test_only_a_super_admin_can_change_the_api_key_and_model(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->putJson('/api/v1/admin/settings/ai_support_api_key', ['value' => 'sk-nope'])
            ->assertForbidden();

        $this->putJson('/api/v1/admin/settings/ai_support_model', ['value' => 'deepseek-v4-pro'])
            ->assertForbidden();

        $superAdmin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($superAdmin, ['admin']);

        $this->putJson('/api/v1/admin/settings/ai_support_model', ['value' => 'deepseek-v4-pro'])
            ->assertOk()
            ->assertJsonPath('data.setting.value', 'deepseek-v4-pro');

        $this->putJson('/api/v1/admin/settings/ai_support_model', ['value' => 'not-a-model'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['value']);
    }

    public function test_regular_admin_cannot_bulk_update_a_super_admin_only_setting(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->patchJson('/api/v1/admin/settings', [
            'settings' => [
                'quotation_validity_days' => 14,
                'ai_support_daily_message_limit' => 20,
            ],
        ])->assertForbidden();

        $this->assertDatabaseHas('settings', ['key' => 'quotation_validity_days', 'value' => '7']);

        $superAdmin = Admin::factory()->superAdmin()->create();
        Sanctum::actingAs($superAdmin, ['admin']);

        $this->patchJson('/api/v1/admin/settings', [
            'settings' => [
                'quotation_validity_days' => 14,
                'ai_support_daily_message_limit' => 20,
            ],
        ])->assertOk();

        $this->assertDatabaseHas('settings', ['key' => 'quotation_validity_days', 'value' => '14']);
        $this->assertDatabaseHas('settings', ['key' => 'ai_support_daily_message_limit', 'value' => '20']);
    }

    public function test_single_setting_update_validates_against_the_declared_type(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->putJson('/api/v1/admin/settings/quotation_validity_days', ['value' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['value']);

        $this->putJson('/api/v1/admin/settings/quotation_service_fee_percentage', ['value' => 101])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['value']);

        $this->putJson('/api/v1/admin/settings/default_currency', ['value' => 'USD'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['value']);

        $this->putJson('/api/v1/admin/settings/require_full_payment', ['value' => 'not-a-boolean'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['value']);

        $this->assertDatabaseHas('settings', ['key' => 'quotation_validity_days', 'value' => '7']);
        $this->assertDatabaseHas('settings', ['key' => 'default_currency', 'value' => 'MMK']);
    }

    public function test_unknown_setting_key_returns_not_found(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->putJson('/api/v1/admin/settings/unknown_key', ['value' => 'anything'])
            ->assertNotFound();
    }

    public function test_settings_endpoints_require_authentication(): void
    {
        $this->getJson('/api/v1/admin/settings')->assertUnauthorized();
        $this->putJson('/api/v1/admin/settings/default_currency', ['value' => 'MMK'])->assertUnauthorized();
        $this->patchJson('/api/v1/admin/settings', ['settings' => ['default_currency' => 'MMK']])->assertUnauthorized();
    }

    public function test_customer_token_cannot_access_settings_endpoints(): void
    {
        $customer = Customer::factory()->create();
        $token = $customer->createToken('customer-token', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/admin/settings')
            ->assertForbidden();

        $this->withToken($token)
            ->putJson('/api/v1/admin/settings/default_currency', ['value' => 'MMK'])
            ->assertForbidden();
    }

    public function test_admin_can_bulk_update_settings_in_one_request(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $response = $this->patchJson('/api/v1/admin/settings', [
            'settings' => [
                'quotation_validity_days' => 10,
                'require_receipt_number' => false,
                'company_name' => 'CoSupply Trading',
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(3, 'data.settings');

        $this->assertDatabaseHas('settings', ['key' => 'quotation_validity_days', 'value' => '10']);
        $this->assertDatabaseHas('settings', ['key' => 'require_receipt_number', 'value' => '0']);
        $this->assertDatabaseHas('settings', ['key' => 'company_name', 'value' => 'CoSupply Trading']);
    }

    public function test_bulk_update_is_all_or_nothing_when_validation_fails(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $response = $this->patchJson('/api/v1/admin/settings', [
            'settings' => [
                'quotation_validity_days' => 10,
                'quotation_service_fee_percentage' => 150,
            ],
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['settings.quotation_service_fee_percentage']);

        $this->assertDatabaseHas('settings', ['key' => 'quotation_validity_days', 'value' => '7']);
        $this->assertDatabaseHas('settings', ['key' => 'quotation_service_fee_percentage', 'value' => '0']);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_bulk_update_rejects_unknown_setting_keys(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $response = $this->patchJson('/api/v1/admin/settings', [
            'settings' => [
                'no_such_setting' => 'value',
            ],
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['settings.no_such_setting']);

        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_setting_update_writes_audit_log_with_old_and_new_values(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $setting = Setting::query()->where('key', 'quotation_validity_days')->sole();

        $this->putJson('/api/v1/admin/settings/quotation_validity_days', ['value' => 14])
            ->assertOk();

        $log = AuditLog::query()->sole();

        $this->assertSame($admin->id, $log->admin_id);
        $this->assertSame('setting.updated', $log->action);
        $this->assertSame('setting', $log->entity_type);
        $this->assertSame((string) $setting->id, $log->entity_id);
        $this->assertSame(['key' => 'quotation_validity_days', 'value' => 7], $log->old_data);
        $this->assertSame(['key' => 'quotation_validity_days', 'value' => 14], $log->new_data);
        $this->assertSame('127.0.0.1', $log->ip_address);
    }

    public function test_unchanged_setting_value_does_not_write_an_audit_log(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->putJson('/api/v1/admin/settings/quotation_validity_days', ['value' => 7])
            ->assertOk();

        $this->assertDatabaseCount('audit_logs', 0);
        $this->assertDatabaseHas('settings', [
            'key' => 'quotation_validity_days',
            'updated_by_admin_id' => null,
        ]);
    }

    public function test_bulk_update_audits_each_changed_key_only(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $this->patchJson('/api/v1/admin/settings', [
            'settings' => [
                'quotation_validity_days' => 10,
                'quotation_service_fee_percentage' => 5,
                'company_name' => 'CoSupply',
            ],
        ])->assertOk();

        $this->assertDatabaseCount('audit_logs', 2);

        $keys = AuditLog::query()->get()
            ->map(fn (AuditLog $log) => $log->new_data['key'])
            ->sort()
            ->values()
            ->all();

        $this->assertSame(['quotation_service_fee_percentage', 'quotation_validity_days'], $keys);
    }
}
