<?php

namespace Tests\Feature\Support;

use App\Models\SupportConversation;
use App\Models\SupportVisitor;
use App\Services\Support\SupportConversationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Ai\Enums\MessageStatus;
use Laravel\Ai\Models\ConversationMessage;
use Tests\TestCase;

class SupportConversationServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_prunes_assistant_messages_without_content_or_tool_calls(): void
    {
        $conversation = $this->conversation();

        $user = $this->message($conversation, 'user', 'Do you have a chair?');
        $empty = $this->message($conversation, 'assistant', '');
        $reasoningOnly = $this->message($conversation, 'assistant', '', [[
            'content' => '',
            'tool_calls' => [],
            'reasoning' => 'Thinking about the request.',
            'replay_blocks' => [],
            'provider_tool_calls' => [],
        ]]);
        $toolCall = $this->message($conversation, 'assistant', '', [[
            'content' => '',
            'tool_calls' => [[
                'id' => 'call_1',
                'name' => 'SearchProducts',
                'arguments' => ['query' => 'chair'],
                'result_id' => 'call_1',
                'result' => '{}',
            ]],
            'reasoning' => '',
            'replay_blocks' => [],
            'provider_tool_calls' => [],
        ]]);
        $answer = $this->message($conversation, 'assistant', '{"outcome":"answer","answer":"Yes."}');

        $deleted = app(SupportConversationService::class)
            ->pruneEmptyAssistantMessages($conversation);

        $this->assertSame(2, $deleted);

        $this->assertDatabaseMissing('agent_conversation_messages', ['id' => $empty->id]);
        $this->assertDatabaseMissing('agent_conversation_messages', ['id' => $reasoningOnly->id]);
        $this->assertDatabaseHas('agent_conversation_messages', ['id' => $user->id]);
        $this->assertDatabaseHas('agent_conversation_messages', ['id' => $toolCall->id]);
        $this->assertDatabaseHas('agent_conversation_messages', ['id' => $answer->id]);
    }

    public function test_it_does_nothing_without_an_open_conversation(): void
    {
        $deleted = app(SupportConversationService::class)
            ->pruneEmptyAssistantMessages(null);

        $this->assertSame(0, $deleted);
    }

    private function conversation(): SupportConversation
    {
        $visitor = SupportVisitor::create([
            'token_hash' => str_repeat('a', 64),
            'locale' => 'en',
        ]);

        return SupportConversation::create([
            'conversation_id' => (string) Str::uuid(),
            'visitor_id' => $visitor->id,
            'locale' => 'en',
        ]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $steps
     */
    private function message(
        SupportConversation $conversation,
        string $role,
        string $content,
        array $steps = [],
    ): ConversationMessage {
        return ConversationMessage::create([
            'id' => (string) Str::uuid(),
            'conversation_id' => $conversation->conversation_id,
            'agent' => 'App\\Ai\\Agents\\SupportAgent',
            'role' => $role,
            'content' => $content,
            'attachments' => [],
            'steps' => $steps,
            'usage' => [],
            'meta' => [],
            'status' => MessageStatus::Completed,
        ]);
    }
}
