<?php

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Seeder;

class SettingSeeder extends Seeder
{
    /**
     * The minimum documented master settings.
     *
     * Kept as a method (not a constant) so defaults can read runtime config,
     * such as the AI daily message limit's env fallback.
     *
     * @return array<int, array<string, mixed>>
     */
    private static function settings(): array
    {
        return [
            [
                'key' => 'company_name',
                'value' => 'CoSupply',
                'value_type' => 'string',
                'group_name' => 'company',
                'label' => 'Company Name',
                'description' => 'Displayed on quotations, orders, and receipts.',
                'is_public' => true,
            ],
            [
                'key' => 'company_phone',
                'value' => '09-000000000',
                'value_type' => 'string',
                'group_name' => 'company',
                'label' => 'Company Phone',
                'description' => 'Public contact phone number of the company.',
                'is_public' => true,
            ],
            [
                'key' => 'company_email',
                'value' => 'info@cos.local',
                'value_type' => 'string',
                'group_name' => 'company',
                'label' => 'Company Email',
                'description' => 'Public contact email address of the company.',
                'is_public' => true,
            ],
            [
                'key' => 'company_address',
                'value' => 'Yangon, Myanmar',
                'value_type' => 'string',
                'group_name' => 'company',
                'label' => 'Company Address',
                'description' => 'Public business address of the company.',
                'is_public' => true,
            ],
            [
                'key' => 'default_currency',
                'value' => 'MMK',
                'value_type' => 'string',
                'group_name' => 'localization',
                'label' => 'Default Currency',
                'description' => 'All monetary values use Myanmar Kyat (MMK).',
                'is_public' => false,
            ],
            [
                'key' => 'timezone',
                'value' => 'Asia/Yangon',
                'value_type' => 'string',
                'group_name' => 'localization',
                'label' => 'Timezone',
                'description' => 'Timezone used for business dates across the system.',
                'is_public' => false,
            ],
            [
                'key' => 'quotation_number_prefix',
                'value' => 'QT',
                'value_type' => 'string',
                'group_name' => 'quotation',
                'label' => 'Quotation Number Prefix',
                'description' => 'Prefix used when generating quotation numbers.',
                'is_public' => false,
            ],
            [
                'key' => 'quotation_validity_days',
                'value' => '7',
                'value_type' => 'integer',
                'group_name' => 'quotation',
                'label' => 'Quotation Validity (Days)',
                'description' => 'Default number of days a sent quotation stays valid.',
                'is_public' => false,
            ],
            [
                'key' => 'quotation_service_fee_percentage',
                'value' => '0',
                'value_type' => 'integer',
                'group_name' => 'quotation',
                'label' => 'Quotation Service Fee (%)',
                'description' => 'Default service fee percentage copied into new quotation versions.',
                'is_public' => false,
            ],
            [
                'key' => 'order_number_prefix',
                'value' => 'ORD',
                'value_type' => 'string',
                'group_name' => 'order',
                'label' => 'Order Number Prefix',
                'description' => 'Prefix used when generating order numbers.',
                'is_public' => false,
            ],
            [
                'key' => 'invoice_number_prefix',
                'value' => 'INV',
                'value_type' => 'string',
                'group_name' => 'order',
                'label' => 'Invoice Number Prefix',
                'description' => 'Prefix used when generating order invoice numbers.',
                'is_public' => false,
            ],
            [
                'key' => 'default_delivery_fee',
                'value' => '0',
                'value_type' => 'integer',
                'group_name' => 'order',
                'label' => 'Default Delivery Fee',
                'description' => 'Default delivery fee in integer MMK for new quotations.',
                'is_public' => false,
            ],
            [
                'key' => 'delivery_fee_mode',
                'value' => 'MANUAL_PER_QUOTATION',
                'value_type' => 'string',
                'group_name' => 'order',
                'label' => 'Delivery Fee Mode',
                'description' => 'Delivery fee is entered manually for each quotation.',
                'is_public' => false,
            ],
            [
                'key' => 'payment_method',
                'value' => 'CASH_ON_DELIVERY',
                'value_type' => 'string',
                'group_name' => 'payment',
                'label' => 'Payment Method',
                'description' => 'MVP supports cash on delivery only.',
                'is_public' => false,
            ],
            [
                'key' => 'require_full_payment',
                'value' => '1',
                'value_type' => 'boolean',
                'group_name' => 'payment',
                'label' => 'Require Full Payment',
                'description' => 'Partial payment is not allowed; full COD amount must be collected.',
                'is_public' => false,
            ],
            [
                'key' => 'require_receipt_number',
                'value' => '1',
                'value_type' => 'boolean',
                'group_name' => 'payment',
                'label' => 'Require Receipt Number',
                'description' => 'Cash collection must record a receipt number.',
                'is_public' => false,
            ],
            [
                'key' => 'storefront_supplier_display',
                'value' => 'CARD',
                'value_type' => 'string',
                'group_name' => 'storefront',
                'label' => 'Supplier Display',
                'description' => 'How supplier identity appears to customers: the full supplier card, the shop name only, or hidden.',
                'is_public' => true,
            ],
            [
                'key' => 'ai_support_enabled',
                'value' => '0',
                'value_type' => 'boolean',
                'group_name' => 'support',
                'label' => 'AI Support Chat',
                'description' => 'Show the AI support chat widget on the storefront.',
                'is_public' => true,
            ],
            [
                'key' => 'ai_support_daily_message_limit',
                'value' => (string) config('ai_support.daily_message_limit', 30),
                'value_type' => 'integer',
                'group_name' => 'support',
                'label' => 'AI Daily Message Limit',
                'description' => 'Maximum AI support messages per day. Only a super admin can change this safety cap.',
                'is_public' => false,
            ],
            [
                'key' => 'ai_support_api_key',
                'value' => '',
                'value_type' => 'string',
                'group_name' => 'support',
                'label' => 'DeepSeek API Key',
                'description' => 'Encrypted DeepSeek API key used by the AI support assistant. Leave empty to use the environment key. Only a super admin can change this.',
                'is_public' => false,
                'is_secret' => true,
            ],
            [
                'key' => 'ai_support_model',
                'value' => (string) config('ai_support.model', 'deepseek-flash'),
                'value_type' => 'string',
                'group_name' => 'support',
                'label' => 'DeepSeek Model',
                'description' => 'Model used by the AI support assistant. Only a super admin can change this.',
                'is_public' => false,
                'is_secret' => false,
            ],
        ];
    }

    /**
     * Run the database seeds.
     *
     * Idempotent: existing keys are updated, new keys are created.
     */
    public function run(): void
    {
        $settings = self::settings();

        // Never overwrite a dashboard-managed credential or model choice when
        // the seeder runs again on an existing deployment.
        $preserveExisting = ['ai_support_api_key', 'ai_support_model'];

        foreach ($settings as $setting) {
            if (in_array($setting['key'], $preserveExisting, true)) {
                Setting::firstOrCreate(['key' => $setting['key']], $setting);

                continue;
            }

            Setting::updateOrCreate(
                ['key' => $setting['key']],
                $setting,
            );
        }

        $this->command->info(count($settings).' master settings seeded.');
    }
}
