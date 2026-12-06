<?php

namespace App\Services\Support;

/**
 * Encodes tool payloads as compact JSON and keeps them under the configured
 * byte cap. Optional long fields are dropped before products are trimmed.
 */
class SupportToolResult
{
    /**
     * @param  array<string, mixed>  $payload
     */
    public static function json(array $payload): string
    {
        $json = self::encode($payload);

        if (strlen($json) <= self::maxBytes()) {
            return $json;
        }

        unset($payload['description'], $payload['specification']);

        $json = self::encode($payload);

        if (strlen($json) <= self::maxBytes()) {
            return $json;
        }

        if (isset($payload['similar_products']) && is_array($payload['similar_products'])) {
            foreach ([2, 0] as $limit) {
                $payload['similar_products'] = array_slice($payload['similar_products'], 0, $limit);
                $json = self::encode($payload);

                if (strlen($json) <= self::maxBytes()) {
                    return $json;
                }
            }
        }

        if (isset($payload['items']) && is_array($payload['items'])) {
            foreach ([3, 1] as $limit) {
                $payload['items'] = array_slice($payload['items'], 0, $limit);
                $json = self::encode($payload);

                if (strlen($json) <= self::maxBytes()) {
                    return $json;
                }
            }
        }

        if (isset($payload['products']) && is_array($payload['products'])) {
            foreach ([3, 1] as $limit) {
                $payload['products'] = array_slice($payload['products'], 0, $limit);
                $json = self::encode($payload);

                if (strlen($json) <= self::maxBytes()) {
                    return $json;
                }
            }
        }

        return self::encode(['error' => 'result_too_large']);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private static function encode(array $payload): string
    {
        return (string) json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    private static function maxBytes(): int
    {
        return (int) config('ai_support.tool_result_max_bytes', 2048);
    }

    /**
     * Trim a long free-text field to keep tool results small.
     */
    public static function clip(?string $value, int $length = 400): ?string
    {
        if ($value === null) {
            return null;
        }

        return mb_strlen($value) > $length
            ? mb_substr($value, 0, $length).'…'
            : $value;
    }
}
