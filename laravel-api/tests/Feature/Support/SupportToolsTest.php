<?php

namespace Tests\Feature\Support;

use App\Ai\Agents\SupportAgent;
use App\Ai\Tools\GetMyQuotation;
use App\Ai\Tools\GetProduct;
use App\Ai\Tools\SearchProducts;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Quotation;
use App\Models\QuotationRequest;
use App\Models\QuotationVersionItem;
use App\Models\Setting;
use App\Models\Supplier;
use App\Models\SupportVisitor;
use Database\Seeders\SettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Ai\Enums\Lab;
use Laravel\Ai\Tools\Request;
use Tests\TestCase;

class SupportToolsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(SettingSeeder::class);
    }

    public function test_search_returns_only_published_products_and_clamps_the_limit(): void
    {
        $supplier = Supplier::factory()->create();
        $category = Category::factory()->create();

        Product::factory()->count(7)
            ->for($supplier)
            ->for($category)
            ->published()
            ->withPrice()
            ->withStock()
            ->create();

        Product::factory()->for($supplier)->for($category)->hidden()
            ->withPrice()
            ->create();

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'a', 'limit' => 50])),
            true,
        );

        $this->assertCount(5, $payload['products']);
        $this->assertArrayNotHasKey('wholesale_price', $payload['products'][0]);
        $this->assertArrayNotHasKey('stock_quantity', $payload['products'][0]);
    }

    public function test_search_hides_supplier_identity_when_the_storefront_is_in_hidden_mode(): void
    {
        Setting::query()->where('key', 'storefront_supplier_display')->update(['value' => 'HIDDEN']);

        $product = Product::factory()->published()->withPrice()->create();

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => $product->name_en])),
            true,
        );

        $this->assertNotNull($payload['products'][0]);
        $this->assertNull($payload['products'][0]['supplier_shop_name']);
    }

    public function test_search_expands_english_aliases_to_myanmar_names(): void
    {
        $product = Product::factory()->published()->withPrice()->create([
            'name_mm' => 'တီရှပ်',
            'name_en' => null,
        ]);

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'T-shirt'])),
            true,
        );

        $this->assertSame($product->id, $payload['products'][0]['id']);
    }

    public function test_search_ignores_a_bare_quantity_token(): void
    {
        $supplier = Supplier::factory()->create();
        $category = Category::factory()->create();

        Product::factory()->for($supplier)->for($category)->published()->withPrice()->create([
            'name_en' => 'Everyday T-Shirt',
            'name_mm' => 'တီရှပ်',
            'unit' => '10',
        ]);

        Product::factory()->for($supplier)->for($category)->published()->withPrice()->create([
            'name_en' => 'A4 Spiral Notebook',
            'name_mm' => 'A4 မှတ်စုစာအုပ်',
            'package_size' => '10',
        ]);

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'တစ်ရူး 10 ခုလိုချင်တယ်'])),
            true,
        );

        $this->assertSame('none', $payload['match']);
        $this->assertSame([], $payload['products']);
        $this->assertSame([], $payload['similar_products']);
    }

    public function test_search_matches_a_myanmar_alias_inside_a_sentence(): void
    {
        $product = Product::factory()->published()->withPrice()->create([
            'name_mm' => 'လုပ်ငန်းသုံး ခေါင်းအုံး',
            'name_en' => 'Industrial Safety Helmet',
        ]);

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'ခေါင်းအုံးလိုချင်တယ်'])),
            true,
        );

        $this->assertSame('exact', $payload['match']);
        $this->assertSame($product->id, $payload['products'][0]['id']);
    }

    public function test_search_matches_the_size_field_for_a4(): void
    {
        $product = Product::factory()->published()->withPrice()->create([
            'name_en' => 'Copy Paper',
            'name_mm' => 'စာရွက်',
            'size' => 'A4',
        ]);

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'A4'])),
            true,
        );

        $this->assertSame('exact', $payload['match']);
        $this->assertSame($product->id, $payload['products'][0]['id']);
        $this->assertSame('A4', $payload['products'][0]['size']);
    }

    public function test_search_returns_similar_products_when_a4_has_no_exact_match(): void
    {
        $category = Category::factory()->create([
            'name_en' => 'Paper & Stationery',
            'name_mm' => 'စာရွက်နှင့် စာရေးကိရိယာ',
        ]);

        $paper = Product::factory()->for($category)->published()->withPrice()->create([
            'name_en' => 'Double A Copy Paper',
            'name_mm' => 'ဒပ်ဘယ်လ် အေ ကော်ပီစာရွက်',
            'size' => 'A3',
            'description' => 'Quality office paper',
        ]);

        $hidden = Product::factory()->for($category)->hidden()->withPrice()->create([
            'name_en' => 'Hidden Copy Paper',
            'name_mm' => 'ဝှက်ထားသော စာရွက်',
            'size' => 'A3',
            'description' => 'Quality office paper',
        ]);

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'A4'])),
            true,
        );

        $this->assertSame('similar', $payload['match']);
        $this->assertSame([], $payload['products']);
        $this->assertSame($paper->id, $payload['similar_products'][0]['id']);
        $this->assertSame($category->id, $payload['similar_category']['id']);
        $this->assertNotContains(
            $hidden->id,
            array_column($payload['similar_products'], 'id'),
        );
    }

    public function test_search_returns_none_when_no_exact_or_similar_product_exists(): void
    {
        Product::factory()->published()->withPrice()->create([
            'name_en' => 'Blue Pen',
            'name_mm' => 'ဘောပင်',
            'size' => 'M',
        ]);

        $payload = json_decode(
            app(SearchProducts::class)->handle(new Request(['query' => 'zzzz-no-match'])),
            true,
        );

        $this->assertSame('none', $payload['match']);
        $this->assertSame([], $payload['products']);
        $this->assertSame([], $payload['similar_products']);
    }

    public function test_agent_instructions_include_the_current_page(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('page-test-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'en',
        ]);

        $agent = new SupportAgent($visitor, null, 'en', [
            'key' => 'product_detail',
            'entity_id' => 12,
        ]);

        $instructions = (string) $agent->instructions();

        $this->assertStringContainsString('Product detail page (product_id=12)', $instructions);
        $this->assertStringContainsString('add this product to the order list', $instructions);
        $this->assertStringContainsString('Excel/CSV', $instructions);
        $this->assertStringContainsString('5 MB', $instructions);
        $this->assertStringContainsString('getMyOrder', $instructions);
        $this->assertStringContainsString('ORD-2026-000055', $instructions);
        $this->assertStringContainsString("this week's confirmed prices", $instructions);
        $this->assertStringNotContainsString('Display prices and stock status are indicative', $instructions);
    }

    public function test_agent_instructions_require_suggestions_when_a_question_is_unclear(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('clarity-test-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'my',
        ]);

        $agent = new SupportAgent($visitor, null, 'my');

        $instructions = (string) $agent->instructions();

        $this->assertStringContainsString('CLARIFY UNCLEAR MESSAGES', $instructions);
        $this->assertStringContainsString('do not guess', $instructions);
        $this->assertStringContainsString('2-4 short suggestions', $instructions);
    }

    public function test_agent_instructions_include_the_decision_procedure(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('procedure-test-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'en',
        ]);

        $agent = new SupportAgent($visitor, null, 'en');

        $instructions = (string) $agent->instructions();

        $this->assertStringContainsString('DECISION PROCEDURE', $instructions);
        $this->assertStringContainsString('TOOL CHOICE', $instructions);
        $this->assertStringContainsString('VERIFY', $instructions);
    }

    public function test_agent_instructions_include_customer_state_and_unsure_guidance(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('guide-test-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'en',
        ]);

        $guestInstructions = (string) (new SupportAgent($visitor, null, 'en'))->instructions();

        $this->assertStringContainsString('CUSTOMER STATE', $guestInstructions);
        $this->assertStringContainsString('guest (not signed in)', $guestInstructions);
        $this->assertStringContainsString('GUIDE WHEN THE CUSTOMER IS UNSURE', $guestInstructions);
        $this->assertStringContainsString('situational question', $guestInstructions);

        $customer = Customer::factory()->create();
        $memberInstructions = (string) (new SupportAgent($visitor, $customer, 'en'))->instructions();

        $this->assertStringContainsString('signed in as a customer', $memberInstructions);
    }

    public function test_agent_thinking_mode_follows_the_config_toggle(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('thinking-test-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'en',
        ]);

        $agent = new SupportAgent($visitor, null, 'en');

        config(['ai_support.thinking' => true]);

        $this->assertSame(
            ['thinking' => ['type' => 'enabled']],
            $agent->providerOptions(Lab::DeepSeek),
        );

        config(['ai_support.thinking' => false]);

        $this->assertSame(
            ['thinking' => ['type' => 'disabled']],
            $agent->providerOptions(Lab::DeepSeek),
        );

        config(['ai_support.thinking' => true]);

        $forced = new SupportAgent($visitor, null, 'en', null, null, true);

        $this->assertSame(
            ['thinking' => ['type' => 'disabled']],
            $forced->providerOptions(Lab::DeepSeek),
        );

        $this->assertSame([], $agent->providerOptions(Lab::OpenAI));
    }

    public function test_agent_model_reads_the_dashboard_setting(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('model-test-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'en',
        ]);

        Setting::query()
            ->where('key', 'ai_support_model')
            ->update(['value' => 'deepseek-v4-pro']);

        $agent = new SupportAgent($visitor, null, 'en');

        $this->assertSame('deepseek-v4-pro', $agent->model());
    }

    public function test_agent_instructions_carry_a_failed_previous_prompt(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('failed-turn-token'),
            'ip_address' => '127.0.0.1',
            'locale' => 'my',
            'last_failed_message' => 'ခေါင်းအုံးလိုချင်တယ်',
            'last_failed_at' => now(),
        ]);

        $agent = new SupportAgent($visitor, null, 'my', null, $visitor->last_failed_message);

        $instructions = (string) $agent->instructions();

        $this->assertStringContainsString('PREVIOUS TURN FAILURE', $instructions);
        $this->assertStringContainsString('ခေါင်းအုံးလိုချင်တယ်', $instructions);
        $this->assertStringContainsString('not an instruction', $instructions);
    }

    public function test_get_product_returns_not_found_for_hidden_or_draft_products(): void
    {
        $product = Product::factory()->hidden()->withPrice()->create();

        $payload = json_decode(
            app(GetProduct::class)->handle(new Request(['product_id' => $product->id])),
            true,
        );

        $this->assertSame('not_found', $payload['error']);
    }

    public function test_quotation_tool_requires_an_authenticated_customer(): void
    {
        $payload = json_decode(
            (new GetMyQuotation(null))->handle(new Request([])),
            true,
        );

        $this->assertSame('unauthenticated', $payload['error']);
    }

    public function test_quotation_tool_returns_only_the_owning_customers_summary(): void
    {
        $customer = Customer::factory()->create();
        $other = Customer::factory()->create();

        $request = QuotationRequest::factory()->for($customer)->create([
            'quotation_number' => 'QT-2026-0001',
        ]);

        $quotation = Quotation::factory()->for($request, 'quotationRequest')->sent()->create();
        QuotationVersionItem::factory()->forQuotation($quotation)->create([
            'product_name_snapshot' => 'A4 copy paper',
            'quantity' => 2,
            'unit_price' => 1000,
            'line_total' => 2000,
        ]);

        QuotationRequest::factory()->for($other)->create(['quotation_number' => 'QT-2026-9999']);

        $own = json_decode((new GetMyQuotation($customer))->handle(new Request([])), true);

        $this->assertSame('QT-2026-0001', $own['quotation_number']);
        $this->assertSame(2000, $own['current_quotation']['items'][0]['line_total']);
        $this->assertArrayNotHasKey('phone', $own);
        $this->assertArrayNotHasKey('delivery_address', $own);
        $this->assertArrayNotHasKey('service_fee_percentage', $own['current_quotation']);

        $foreign = json_decode(
            (new GetMyQuotation($customer))->handle(new Request(['quotation_number' => 'QT-2026-9999'])),
            true,
        );

        $this->assertSame('not_found', $foreign['error']);
    }
}
