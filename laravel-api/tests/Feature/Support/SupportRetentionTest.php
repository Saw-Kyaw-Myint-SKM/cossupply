<?php

namespace Tests\Feature\Support;

use App\Ai\Agents\SupportAgent;
use App\Models\SupportConversation;
use App\Models\SupportVisitor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Ai\Enums\MessageStatus;
use Laravel\Ai\Models\Conversation;
use Laravel\Ai\Models\ConversationMessage;
use Tests\TestCase;

class SupportRetentionTest extends TestCase
{
    use RefreshDatabase;

    public function test_purge_removes_conversations_and_messages_past_the_window(): void
    {
        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('old'),
            'locale' => 'en',
        ]);

        $oldId = $this->createConversation($visitor, 'old', 100);
        $newId = $this->createConversation($visitor, 'new', 1);

        $this->artisan('support:purge', ['--days' => 90])->assertSuccessful();

        $this->assertDatabaseMissing('agent_conversations', ['id' => $oldId]);
        $this->assertDatabaseMissing('agent_conversation_messages', ['conversation_id' => $oldId]);
        $this->assertDatabaseMissing('support_conversations', ['conversation_id' => $oldId]);

        $this->assertDatabaseHas('agent_conversations', ['id' => $newId]);
        $this->assertDatabaseHas('support_conversations', ['conversation_id' => $newId]);
    }

    public function test_purge_clears_a_stale_failed_prompt_hint(): void
    {
        $old = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('old-failed'),
            'locale' => 'en',
            'last_failed_message' => 'old prompt',
            'last_failed_at' => now()->subDays(100),
        ]);

        $fresh = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken('fresh-failed'),
            'locale' => 'en',
            'last_failed_message' => 'fresh prompt',
            'last_failed_at' => now()->subDay(),
        ]);

        $this->artisan('support:purge', ['--days' => 90])->assertSuccessful();

        $this->assertNull($old->refresh()->last_failed_message);
        $this->assertNull($old->last_failed_at);
        $this->assertSame('fresh prompt', $fresh->refresh()->last_failed_message);
    }

    /**
     * @return string The SDK conversation id.
     */
    private function createConversation(SupportVisitor $visitor, string $title, int $ageDays): string
    {
        $conversationId = (string) Str::uuid();

        Conversation::create([
            'id' => $conversationId,
            'participant_type' => $visitor->getMorphClass(),
            'participant_id' => $visitor->id,
            'title' => $title,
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

        $old = now()->subDays($ageDays);

        DB::table('agent_conversations')->where('id', $conversationId)->update(['updated_at' => $old]);
        DB::table('support_conversations')->where('id', $conversation->id)->update(['updated_at' => $old]);

        return $conversationId;
    }
}
