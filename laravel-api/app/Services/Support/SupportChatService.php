<?php

namespace App\Services\Support;

use App\Ai\Agents\SupportAgent;
use App\Enums\ProductStatus;
use App\Models\Customer;
use App\Models\Product;
use App\Models\SupportConversation;
use App\Models\SupportVisitor;
use ArrayAccess;
use Illuminate\Support\Str;
use Laravel\Ai\Responses\AgentResponse;
use Throwable;

/**
 * Runs one support turn: limit check, agent call, structured-output
 * validation, product link building, counters and usage.
 */
class SupportChatService
{
    private const OUTCOMES = ['answer', 'answer_with_caveat', 'handoff', 'refuse'];

    private const HANDOFF_REASONS = ['sign_in', 'human', 'policy', 'unknown'];

    public function __construct(
        private readonly SupportCostGuard $costGuard,
        private readonly SupportConversationService $conversations,
        private readonly SupportAiSettings $aiSettings,
    ) {}

    /**
     * @return array<string, mixed>
     *
     * @throws SupportLimitException
     * @throws SupportUnavailableException
     */
    public function send(SupportVisitor $visitor, ?Customer $customer, string $message, string $locale, ?array $page = null): array
    {
        $conversation = $this->conversations->openFor($visitor);

        $blocked = $this->costGuard->blockReason();

        if ($blocked !== null) {
            throw new SupportLimitException($blocked);
        }

        // Use the dashboard-managed DeepSeek key for this request. The
        // provider instance is refreshed so a key change applies immediately.
        $this->aiSettings->applyProviderConfig();

        $agent = new SupportAgent(
            $visitor,
            $customer,
            $locale,
            $page,
            $visitor->last_failed_message,
        );

        // Price the turn against the time the provider was called, not the
        // time the response happened to arrive.
        $startedAt = now();

        try {
            $response = $agent
                ->continueOrStart($conversation?->conversation_id, as: $visitor)
                ->prompt($message);
        } catch (Throwable $exception) {
            report($exception);

            // The SDK does not store a turn that dies before its first step.
            // Remember the prompt so a short follow-up ("why?") still refers
            // to the right question, and return a retryable error instead of
            // pretending this was a human handoff.
            $this->conversations->recordProviderFailure($visitor, $conversation, $message);

            throw new SupportUnavailableException;
        }

        $conversationId = $response->conversationId ?? (string) Str::uuid();

        if ($conversation === null) {
            $conversation = $this->conversations->start($visitor, $customer, $locale, $conversationId);
        }

        [$outcome, $answer, $handoffReason, $productIds] = $this->readStructuredResponse($response, $locale);

        $conversation = $this->conversations->record($conversation, $outcome);
        $this->conversations->clearProviderFailure($visitor);

        $this->costGuard->record($response->usage, $startedAt, $agent->model());

        $handoff = $this->handoffPayload($outcome, $handoffReason, $conversation);

        return [
            'conversation_id' => $conversation->conversation_id,
            'outcome' => $outcome,
            'answer' => $answer,
            'products' => $this->productLinks($productIds),
            'handoff' => $handoff,
            'remaining_messages' => $this->remaining(),
        ];
    }

    /**
     * @return array{messages: array<int, array{id: string, role: string, content: string, created_at: string|null}>, conversation_id: string|null, remaining_messages: int}
     */
    public function history(SupportVisitor $visitor): array
    {
        $conversation = $this->conversations->openFor($visitor);

        if ($conversation === null) {
            return ['messages' => [], 'conversation_id' => null, 'remaining_messages' => $this->remaining()];
        }

        $messages = $conversation->messages()
            ->orderBy('created_at')
            ->get()
            ->filter(fn ($message): bool => in_array($message->role, ['user', 'assistant'], true))
            ->map(function ($message): array {
                $parsed = SupportMessageContent::parse($message->content, $message->role);

                return [
                    'id' => (string) $message->id,
                    'role' => $message->role,
                    'content' => $parsed['content'],
                    'outcome' => $parsed['outcome'],
                    'products' => $this->productLinks($parsed['product_ids']),
                    'created_at' => $message->created_at?->toIso8601String(),
                ];
            })
            ->values()
            ->all();

        return [
            'messages' => $messages,
            'conversation_id' => $conversation->conversation_id,
            'remaining_messages' => $this->remaining(),
        ];
    }

    /**
     * @return array{0: string, 1: string, 2: string|null, 3: array<int, int>}
     */
    private function readStructuredResponse(AgentResponse $response, string $locale): array
    {
        if (! $response instanceof ArrayAccess) {
            return ['answer', $this->cleanAnswer((string) $response), null, []];
        }

        $rawOutcome = $response['outcome'] ?? null;
        $outcome = in_array($rawOutcome, self::OUTCOMES, true) ? $rawOutcome : 'answer';

        $rawAnswer = $response['answer'] ?? null;
        $answer = is_string($rawAnswer) ? $this->cleanAnswer($rawAnswer) : '';

        $rawReason = $response['handoff_reason'] ?? null;
        $handoffReason = in_array($rawReason, self::HANDOFF_REASONS, true) ? $rawReason : null;

        if ($answer === '') {
            return ['handoff', $this->fallbackAnswer($locale), 'unknown', []];
        }

        $rawIds = $response['product_ids'] ?? [];
        $ids = is_array($rawIds)
            ? array_values(array_unique(array_filter(array_map('intval', $rawIds), fn (int $id): bool => $id > 0)))
            : [];

        return [$outcome, $answer, $handoffReason, array_slice($ids, 0, (int) config('ai_support.product_limit', 5))];
    }

    private function cleanAnswer(string $answer): string
    {
        $answer = strip_tags($answer);
        $answer = (string) preg_replace('~https?://\S+~i', '', $answer);
        $answer = (string) preg_replace('~\bwww\.\S+~i', '', $answer);
        $answer = (string) preg_replace('/[ \t]+/u', ' ', $answer);
        $answer = (string) preg_replace("/\n{3,}/u", "\n\n", $answer);
        $answer = trim($answer);

        return mb_substr($answer, 0, (int) config('ai_support.answer_max_length', 900));
    }

    /**
     * @param  array<int, int>  $productIds
     * @return array<int, array{id: int, name: string, url: string}>
     */
    private function productLinks(array $productIds): array
    {
        if ($productIds === []) {
            return [];
        }

        $products = Product::query()
            ->whereIn('id', $productIds)
            ->where('status', ProductStatus::PUBLISHED->value)
            ->get()
            ->keyBy('id');

        $links = [];

        foreach ($productIds as $id) {
            $product = $products->get($id);

            if ($product === null) {
                continue;
            }

            $links[] = [
                'id' => $product->id,
                'name' => (string) ($product->name_en ?: $product->name_mm),
                'url' => '/products/'.$product->id,
            ];
        }

        return $links;
    }

    /**
     * @return array{reason: string}|null
     */
    private function handoffPayload(string $outcome, ?string $handoffReason, SupportConversation $conversation): ?array
    {
        if ($conversation->consecutive_failures >= 2) {
            return ['reason' => 'repeated_failures'];
        }

        if ($outcome !== 'handoff') {
            return null;
        }

        return [
            'reason' => $handoffReason === 'sign_in' ? 'guest' : 'needs_human',
        ];
    }

    private function remaining(): int
    {
        return max(0, $this->costGuard->dailyLimit() - $this->costGuard->todayCalls());
    }

    private function fallbackAnswer(string $locale): string
    {
        return $locale === 'my'
            ? 'အခုအချိန်မှာ မဖြေနိုင်သေးပါ။ 🙏 Viber၊ Telegram သို့မဟုတ် email ကနေ ဆက်သွယ်ပါ။'
            : "I can't answer that right now. 🙏 Please contact our team on Viber, Telegram or email.";
    }
}
