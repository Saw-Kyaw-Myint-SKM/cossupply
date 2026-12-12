<?php

namespace App\Services\Support;

use App\Models\Customer;
use App\Models\SupportConversation;
use App\Models\SupportVisitor;
use Laravel\Ai\Models\ConversationMessage;

/**
 * Owns the sidecar row that tracks one SDK conversation.
 */
class SupportConversationService
{
    /**
     * The visitor's open conversation, if any.
     */
    public function openFor(SupportVisitor $visitor): ?SupportConversation
    {
        return SupportConversation::query()
            ->where('visitor_id', $visitor->id)
            ->whereNull('closed_at')
            ->latest('id')
            ->first();
    }

    /**
     * The visitor's most recent conversation, open or closed (history view).
     */
    public function latestFor(SupportVisitor $visitor): ?SupportConversation
    {
        return SupportConversation::query()
            ->where('visitor_id', $visitor->id)
            ->latest('id')
            ->first();
    }

    /**
     * Authorize a conversation id against the visitor.
     */
    public function authorize(SupportVisitor $visitor, string $conversationId): ?SupportConversation
    {
        return SupportConversation::query()
            ->where('conversation_id', $conversationId)
            ->where('visitor_id', $visitor->id)
            ->first();
    }

    public function start(SupportVisitor $visitor, ?Customer $customer, string $locale, string $conversationId): SupportConversation
    {
        return SupportConversation::create([
            'conversation_id' => $conversationId,
            'visitor_id' => $visitor->id,
            'customer_id' => $customer?->id,
            'locale' => $locale,
            'message_count' => 0,
            'consecutive_failures' => 0,
            'needs_handoff' => false,
            'last_activity_at' => now(),
        ]);
    }

    /**
     * Record one completed turn on the conversation counters.
     */
    public function record(SupportConversation $conversation, string $outcome): SupportConversation
    {
        $failed = in_array($outcome, ['handoff', 'refuse'], true);

        $conversation->forceFill([
            'message_count' => $conversation->message_count + 1,
            'consecutive_failures' => $failed ? $conversation->consecutive_failures + 1 : 0,
            'last_outcome' => $outcome,
            'needs_handoff' => $failed || $conversation->needs_handoff,
            'last_activity_at' => now(),
        ])->save();

        return $conversation->refresh();
    }

    /**
     * Remember a prompt the provider could not answer. This is not a model
     * refusal, so it must not escalate the conversation to a human handoff.
     */
    public function recordProviderFailure(SupportVisitor $visitor, ?SupportConversation $conversation, string $message): void
    {
        $visitor->forceFill([
            'last_failed_message' => mb_substr($message, 0, 1000),
            'last_failed_at' => now(),
        ])->save();

        $conversation?->forceFill([
            'last_outcome' => 'provider_error',
            'last_activity_at' => now(),
        ])->save();
    }

    /**
     * Delete assistant turns that have neither content nor tool calls.
     *
     * DeepSeek rejects an assistant message unless `content`, `tool_calls` or
     * `reasoning_content` is present. A failed turn can leave such a row in
     * the SDK history, and every later turn in that conversation then fails
     * with HTTP 400. Removing the row lets the next turn start cleanly.
     */
    public function pruneEmptyAssistantMessages(?SupportConversation $conversation): int
    {
        if ($conversation === null) {
            return 0;
        }

        $deleted = 0;

        $conversation->messages()
            ->where('role', 'assistant')
            ->get()
            ->each(function (ConversationMessage $message) use (&$deleted): void {
                if (trim((string) $message->content) !== '') {
                    return;
                }

                if ($message->tool_calls !== []) {
                    return;
                }

                $message->delete();
                $deleted++;
            });

        return $deleted;
    }

    /**
     * Clear the remembered prompt after any successful turn.
     */
    public function clearProviderFailure(SupportVisitor $visitor): void
    {
        if ($visitor->last_failed_message === null && $visitor->last_failed_at === null) {
            return;
        }

        $visitor->forceFill([
            'last_failed_message' => null,
            'last_failed_at' => null,
        ])->save();
    }

    /**
     * Close the visitor's open conversation so the next message starts fresh.
     */
    public function closeOpen(SupportVisitor $visitor): void
    {
        SupportConversation::query()
            ->where('visitor_id', $visitor->id)
            ->whereNull('closed_at')
            ->update(['closed_at' => now()]);

        $this->clearProviderFailure($visitor);
    }
}
