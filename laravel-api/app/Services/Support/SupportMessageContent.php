<?php

namespace App\Services\Support;

/**
 * The SDK stores an assistant turn as the structured JSON string
 * (`{"outcome":...,"answer":...,"product_ids":[...],"suggestions":[...]}`).
 * Admin and customer history need the plain answer, not that JSON envelope.
 */
class SupportMessageContent
{
    /**
     * @return array{content: string, outcome: string|null, product_ids: array<int, int>, suggestions: array<int, string>}
     */
    public static function parse(?string $content, string $role): array
    {
        $raw = (string) $content;

        if ($role !== 'assistant') {
            return self::plain($raw);
        }

        $decoded = json_decode($raw, true);

        if (! is_array($decoded) || ! is_string($decoded['answer'] ?? null)) {
            return self::plain($raw);
        }

        $outcome = $decoded['outcome'] ?? null;
        $productIds = $decoded['product_ids'] ?? [];
        $suggestions = $decoded['suggestions'] ?? [];

        return [
            'content' => (string) $decoded['answer'],
            'outcome' => in_array($outcome, ['answer', 'answer_with_caveat', 'handoff', 'refuse'], true)
                ? $outcome
                : null,
            'product_ids' => is_array($productIds)
                ? array_values(array_filter(array_map('intval', $productIds), fn (int $id): bool => $id > 0))
                : [],
            'suggestions' => is_array($suggestions)
                ? array_values(array_filter(
                    array_map(
                        fn (mixed $item): string => is_string($item) ? trim($item) : '',
                        $suggestions,
                    ),
                    fn (string $item): bool => $item !== '',
                ))
                : [],
        ];
    }

    /**
     * @return array{content: string, outcome: string|null, product_ids: array<int, int>, suggestions: array<int, string>}
     */
    private static function plain(string $content): array
    {
        return [
            'content' => $content,
            'outcome' => null,
            'product_ids' => [],
            'suggestions' => [],
        ];
    }
}
