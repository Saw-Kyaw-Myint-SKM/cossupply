<?php

namespace App\Services\Support;

/**
 * The SDK stores an assistant turn as the structured JSON string
 * (`{"outcome":...,"answer":...,"product_ids":[...]}`). Admin and customer
 * history need the plain answer, not that JSON envelope.
 */
class SupportMessageContent
{
    /**
     * @return array{content: string, outcome: string|null, product_ids: array<int, int>}
     */
    public static function parse(?string $content, string $role): array
    {
        $raw = (string) $content;

        if ($role !== 'assistant') {
            return ['content' => $raw, 'outcome' => null, 'product_ids' => []];
        }

        $decoded = json_decode($raw, true);

        if (! is_array($decoded) || ! is_string($decoded['answer'] ?? null)) {
            return ['content' => $raw, 'outcome' => null, 'product_ids' => []];
        }

        $outcome = $decoded['outcome'] ?? null;
        $productIds = $decoded['product_ids'] ?? [];

        return [
            'content' => (string) $decoded['answer'],
            'outcome' => in_array($outcome, ['answer', 'answer_with_caveat', 'handoff', 'refuse'], true)
                ? $outcome
                : null,
            'product_ids' => is_array($productIds)
                ? array_values(array_filter(array_map('intval', $productIds), fn (int $id): bool => $id > 0))
                : [],
        ];
    }
}
