<?php

namespace Tests\Feature\Support;

use App\Ai\Agents\SupportAgent;
use App\Models\Admin;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Setting;
use App\Models\SupportConversation;
use App\Models\SupportUsageDaily;
use App\Models\SupportVisitor;
use Database\Seeders\SettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Ai\Enums\MessageStatus;
use Laravel\Ai\Models\Conversation;
use Laravel\Ai\Models\ConversationMessage;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class SupportEndpointsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(SettingSeeder::class);
    }

    public function test_config_is_disabled_by_default(): void
    {
        $this->getJson('/api/v1/support/config')
            ->assertOk()
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.disabled_reason', 'disabled');
    }

    public function test_config_reports_when_the_budget_is_exhausted(): void
    {
        $this->enableSupport();
        SupportUsageDaily::create([
            'date' => now()->toDateString(),
            'cost_micro_usd' => 5_000_000,
        ]);

        $this->getJson('/api/v1/support/config')
            ->assertOk()
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.disabled_reason', 'budget');
    }

    public function test_daily_limit_reads_the_super_admin_setting(): void
    {
        $this->enableSupport();
        Setting::query()
            ->where('key', 'ai_support_daily_message_limit')
            ->update(['value' => '2']);

        SupportUsageDaily::create([
            'date' => now()->toDateString(),
            'calls' => 2,
        ]);

        $this->getJson('/api/v1/support/config')
            ->assertOk()
            ->assertJsonPath('data.disabled_reason', 'daily_limit');
    }

    public function test_guest_session_issues_an_opaque_token(): void
    {
        $response = $this->postJson('/api/v1/support/session', ['locale' => 'my']);

        $response->assertOk();

        $token = $response->json('data.session_token');

        $this->assertIsString($token);
        $this->assertSame(64, strlen($token));
        $this->assertDatabaseHas('support_visitors', [
            'token_hash' => SupportVisitor::hashToken($token),
            'customer_id' => null,
            'locale' => 'my',
        ]);
    }

    public function test_session_rotates_the_token_when_the_identity_changes(): void
    {
        $guestToken = $this->postJson('/api/v1/support/session')->json('data.session_token');

        $customer = Customer::factory()->create();
        Sanctum::actingAs($customer, ['customer']);

        $rotated = $this->withHeader('X-Support-Token', $guestToken)
            ->postJson('/api/v1/support/session');

        $customerToken = $rotated->json('data.session_token');

        $this->assertNotSame($guestToken, $customerToken);
        $this->assertTrue($rotated->json('data.rotated'));

        $again = $this->withHeader('X-Support-Token', $customerToken)
            ->postJson('/api/v1/support/session');

        $this->assertNull($again->json('data.session_token'));
        $this->assertFalse($again->json('data.rotated'));
    }

    public function test_messages_require_a_valid_token(): void
    {
        $this->postJson('/api/v1/support/messages', ['message' => 'Hello'])
            ->assertStatus(401)
            ->assertJsonPath('message', 'invalid_session');

        $this->withHeader('X-Support-Token', 'not-a-real-token')
            ->postJson('/api/v1/support/messages', ['message' => 'Hello'])
            ->assertStatus(401);
    }

    public function test_messages_are_blocked_while_the_feature_is_disabled(): void
    {
        $token = $this->guestToken();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'Hello'])
            ->assertStatus(429)
            ->assertJsonPath('reason', 'disabled');
    }

    public function test_daily_limit_blocks_messages(): void
    {
        $this->enableSupport();
        SupportUsageDaily::create([
            'date' => now()->toDateString(),
            'calls' => (int) config('ai_support.daily_message_limit'),
        ]);

        $token = $this->guestToken();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'Hello'])
            ->assertStatus(429)
            ->assertJsonPath('reason', 'daily_limit');
    }

    public function test_messages_reject_an_unknown_page_key(): void
    {
        $this->enableSupport();
        $token = $this->guestToken();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', [
                'message' => 'Hello',
                'page' => ['key' => 'admin_dashboard'],
            ])
            ->assertStatus(422);
    }

    public function test_messages_accept_an_allow_listed_page_context(): void
    {
        $this->enableSupport();

        SupportAgent::fake([[
            'outcome' => 'answer',
            'answer' => 'You can add this product to your order list.',
            'product_ids' => [],
            'handoff_reason' => null,
        ]]);

        $token = $this->guestToken();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', [
                'message' => 'How do I order this?',
                'page' => ['key' => 'product_detail', 'entity_id' => 12],
            ])
            ->assertOk()
            ->assertJsonPath('data.outcome', 'answer');
    }

    public function test_an_empty_thinking_reply_is_retried_without_thinking(): void
    {
        $this->enableSupport();
        config(['ai_support.thinking' => true]);

        SupportAgent::fake([
            [
                'outcome' => 'answer',
                'answer' => '',
                'product_ids' => [],
                'handoff_reason' => null,
            ],
            [
                'outcome' => 'answer',
                'answer' => 'Your quotation request is NEW. Open My Quotations to follow it.',
                'product_ids' => [],
                'handoff_reason' => null,
            ],
        ]);

        $token = $this->guestToken();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'How do I check my quotation?'])
            ->assertOk()
            ->assertJsonPath('data.outcome', 'answer')
            ->assertJsonPath('data.answer', 'Your quotation request is NEW. Open My Quotations to follow it.');
    }

    public function test_a_successful_message_is_sanitised_and_links_real_products(): void
    {
        $this->enableSupport();

        $product = Product::factory()->published()->withPrice()->create();

        SupportAgent::fake([[
            'outcome' => 'answer',
            'answer' => '<b>Hello</b> see https://evil.test',
            'product_ids' => [$product->id, 999999],
            'handoff_reason' => null,
        ]]);

        $token = $this->guestToken();

        $response = $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'Do you have paper?']);

        $response->assertOk()
            ->assertJsonPath('data.outcome', 'answer')
            ->assertJsonPath('data.products.0.url', '/products/'.$product->id);

        $answer = (string) $response->json('data.answer');

        $this->assertStringNotContainsString('<b>', $answer);
        $this->assertStringNotContainsString('https://', $answer);
        $this->assertCount(1, $response->json('data.products'));

        $this->assertDatabaseHas('support_usage_daily', [
            'date' => now()->toDateString(),
            'calls' => 1,
        ]);
        $this->assertDatabaseHas('support_conversations', [
            'conversation_id' => $response->json('data.conversation_id'),
            'message_count' => 1,
        ]);
    }

    public function test_provider_failure_returns_a_retryable_error_and_remembers_the_prompt(): void
    {
        $this->enableSupport();

        SupportAgent::fake(function (): void {
            throw new RuntimeException('provider down');
        });

        $token = $this->guestToken();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'ခေါင်းအုံးလိုချင်တယ်'])
            ->assertStatus(503)
            ->assertJsonPath('error', 'provider_unavailable');

        $this->assertDatabaseHas('support_visitors', [
            'token_hash' => SupportVisitor::hashToken($token),
            'last_failed_message' => 'ခေါင်းအုံးလိုချင်တယ်',
        ]);
    }

    public function test_provider_failure_does_not_escalate_a_conversation_to_a_human_handoff(): void
    {
        $this->enableSupport();

        SupportAgent::fake(function (): void {
            throw new RuntimeException('provider down');
        });

        $token = $this->guestToken();
        $visitor = SupportVisitor::query()
            ->where('token_hash', SupportVisitor::hashToken($token))
            ->firstOrFail();

        $conversation = SupportConversation::create([
            'conversation_id' => (string) Str::uuid(),
            'visitor_id' => $visitor->id,
            'locale' => 'en',
            'message_count' => 1,
            'consecutive_failures' => 1,
            'needs_handoff' => false,
            'last_activity_at' => now(),
        ]);

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'Hello'])
            ->assertStatus(503);

        $conversation->refresh();

        $this->assertSame(1, $conversation->consecutive_failures);
        $this->assertFalse($conversation->needs_handoff);
        $this->assertSame('provider_error', $conversation->last_outcome);
    }

    public function test_a_successful_turn_clears_a_remembered_provider_failure(): void
    {
        $this->enableSupport();

        SupportAgent::fake([[
            'outcome' => 'answer',
            'answer' => 'Here is the answer.',
            'product_ids' => [],
            'handoff_reason' => null,
        ]]);

        $token = $this->guestToken();
        $visitor = SupportVisitor::query()
            ->where('token_hash', SupportVisitor::hashToken($token))
            ->firstOrFail();

        $visitor->forceFill([
            'last_failed_message' => 'old failed prompt',
            'last_failed_at' => now(),
        ])->save();

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/messages', ['message' => 'Hello'])
            ->assertOk();

        $visitor->refresh();

        $this->assertNull($visitor->last_failed_message);
        $this->assertNull($visitor->last_failed_at);
    }

    public function test_history_returns_the_current_conversation_messages(): void
    {
        $token = $this->guestToken();
        $visitor = SupportVisitor::query()
            ->where('token_hash', SupportVisitor::hashToken($token))
            ->firstOrFail();

        $conversationId = (string) Str::uuid();

        Conversation::create([
            'id' => $conversationId,
            'participant_type' => $visitor->getMorphClass(),
            'participant_id' => $visitor->id,
            'title' => 'Support chat',
        ]);

        SupportConversation::create([
            'conversation_id' => $conversationId,
            'visitor_id' => $visitor->id,
            'locale' => 'en',
            'message_count' => 1,
            'last_activity_at' => now(),
        ]);

        ConversationMessage::create([
            'id' => (string) Str::uuid(),
            'conversation_id' => $conversationId,
            'participant_type' => $visitor->getMorphClass(),
            'participant_id' => $visitor->id,
            'agent' => SupportAgent::class,
            'role' => 'user',
            'content' => 'Hello',
            'attachments' => [],
            'steps' => [],
            'usage' => [],
            'meta' => [],
            'status' => MessageStatus::Completed,
        ]);

        $this->withHeader('X-Support-Token', $token)
            ->getJson('/api/v1/support/messages')
            ->assertOk()
            ->assertJsonCount(1, 'data.messages')
            ->assertJsonPath('data.messages.0.content', 'Hello');
    }

    public function test_new_conversation_closes_the_open_sidecar(): void
    {
        $token = $this->guestToken();
        $visitor = SupportVisitor::query()
            ->where('token_hash', SupportVisitor::hashToken($token))
            ->firstOrFail();

        $conversation = SupportConversation::create([
            'conversation_id' => (string) Str::uuid(),
            'visitor_id' => $visitor->id,
            'locale' => 'en',
            'last_activity_at' => now(),
        ]);

        $this->withHeader('X-Support-Token', $token)
            ->postJson('/api/v1/support/conversations/new')
            ->assertOk()
            ->assertJsonPath('data.closed', true);

        $this->assertNotNull($conversation->refresh()->closed_at);
    }

    public function test_admin_can_list_and_delete_a_conversation_with_an_audit_entry(): void
    {
        $admin = Admin::factory()->create();
        Sanctum::actingAs($admin, ['admin']);

        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('token'),
            'locale' => 'en',
            'last_seen_at' => now(),
        ]);

        $conversationId = (string) Str::uuid();

        Conversation::create([
            'id' => $conversationId,
            'participant_type' => $visitor->getMorphClass(),
            'participant_id' => $visitor->id,
            'title' => 'Support chat',
        ]);

        ConversationMessage::create([
            'id' => (string) Str::uuid(),
            'conversation_id' => $conversationId,
            'participant_type' => $visitor->getMorphClass(),
            'participant_id' => $visitor->id,
            'agent' => SupportAgent::class,
            'role' => 'user',
            'content' => 'Hello',
            'attachments' => [],
            'steps' => [],
            'usage' => [],
            'meta' => [],
            'status' => MessageStatus::Completed,
        ]);

        $conversation = SupportConversation::create([
            'conversation_id' => $conversationId,
            'visitor_id' => $visitor->id,
            'locale' => 'en',
            'message_count' => 1,
            'last_activity_at' => now(),
        ]);

        $this->getJson('/api/v1/admin/support/conversations')
            ->assertOk()
            ->assertJsonCount(1, 'data.conversations');

        $this->deleteJson('/api/v1/admin/support/conversations/'.$conversation->id)
            ->assertOk();

        $this->assertDatabaseMissing('support_conversations', ['id' => $conversation->id]);
        $this->assertDatabaseMissing('agent_conversations', ['id' => $conversationId]);
        $this->assertDatabaseMissing('agent_conversation_messages', ['conversation_id' => $conversationId]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'support.conversation.deleted',
            'entity_type' => 'support_conversation',
        ]);
    }

    public function test_admin_transcript_unwraps_structured_assistant_json(): void
    {
        Sanctum::actingAs(Admin::factory()->create(), ['admin']);

        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('transcript-token'),
            'locale' => 'en',
        ]);

        $conversationId = (string) Str::uuid();

        ConversationMessage::create([
            'id' => (string) Str::uuid(),
            'conversation_id' => $conversationId,
            'participant_type' => $visitor->getMorphClass(),
            'participant_id' => $visitor->id,
            'agent' => SupportAgent::class,
            'role' => 'assistant',
            'content' => '{"outcome":"answer","answer":"A4 notebook costs 2,000 MMK.","product_ids":[4]}',
            'attachments' => [],
            'steps' => [],
            'usage' => [],
            'meta' => [],
            'status' => MessageStatus::Completed,
        ]);

        $conversation = SupportConversation::create([
            'conversation_id' => $conversationId,
            'visitor_id' => $visitor->id,
            'locale' => 'en',
            'message_count' => 1,
            'last_activity_at' => now(),
        ]);

        $this->getJson('/api/v1/admin/support/conversations/'.$conversation->id)
            ->assertOk()
            ->assertJsonPath('data.messages.0.content', 'A4 notebook costs 2,000 MMK.')
            ->assertJsonPath('data.messages.0.outcome', 'answer');
    }

    public function test_non_admin_cannot_read_support_conversations(): void
    {
        Sanctum::actingAs(Customer::factory()->create(), ['customer']);

        $this->getJson('/api/v1/admin/support/conversations')->assertForbidden();
    }

    public function test_admin_usage_endpoint_returns_today_and_month_totals(): void
    {
        Sanctum::actingAs(Admin::factory()->create(), ['admin']);

        SupportUsageDaily::create([
            'date' => now()->toDateString(),
            'calls' => 3,
            'input_tokens' => 100,
            'output_tokens' => 20,
            'cost_micro_usd' => 500,
        ]);

        $this->getJson('/api/v1/admin/support/usage')
            ->assertOk()
            ->assertJsonPath('data.today.calls', 3)
            ->assertJsonPath('data.month.cost_micro_usd', 500)
            ->assertJsonPath('data.all_time.calls', 3)
            ->assertJsonPath('data.all_time.input_tokens', 100)
            ->assertJsonPath('data.all_time.output_tokens', 20)
            ->assertJsonPath('data.all_time.total_tokens', 120)
            ->assertJsonPath('data.all_time.cost_micro_usd', 500)
            ->assertJsonPath('data.budget_micro_usd', 2_000_000);
    }

    public function test_admin_can_test_the_saved_deepseek_key(): void
    {
        Sanctum::actingAs(Admin::factory()->superAdmin()->create(), ['admin']);

        Setting::query()->where('key', 'ai_support_api_key')->update([
            'value' => Crypt::encryptString('sk-admin-test'),
        ]);

        Http::fake([
            'api.deepseek.com/user/balance' => Http::response([
                'is_available' => true,
                'balance_infos' => [
                    [
                        'currency' => 'USD',
                        'total_balance' => '2.00',
                        'granted_balance' => '0.00',
                        'topped_up_balance' => '2.00',
                    ],
                ],
            ]),
        ]);

        $this->postJson('/api/v1/admin/support/ai/test')
            ->assertOk()
            ->assertJsonPath('data.ok', true)
            ->assertJsonPath('data.currency', 'USD')
            ->assertJsonPath('data.total_balance', '2.00');
    }

    public function test_regular_admin_cannot_test_the_deepseek_key(): void
    {
        Sanctum::actingAs(Admin::factory()->create(), ['admin']);

        $this->postJson('/api/v1/admin/support/ai/test')->assertForbidden();
    }

    public function test_admin_can_enable_ai_support_through_the_settings_api(): void
    {
        Sanctum::actingAs(Admin::factory()->create(), ['admin']);

        $this->putJson('/api/v1/admin/settings/ai_support_enabled', ['value' => true])
            ->assertOk();

        $this->getJson('/api/v1/settings/public')
            ->assertOk()
            ->assertJsonPath('data.settings.ai_support_enabled', true);
    }

    private function enableSupport(): void
    {
        Setting::query()->where('key', 'ai_support_enabled')->update(['value' => '1']);
    }

    private function guestToken(): string
    {
        return (string) $this->postJson('/api/v1/support/session')->json('data.session_token');
    }
}
