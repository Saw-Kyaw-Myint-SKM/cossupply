<?php

namespace App\Services\Support;

use App\Models\SupportConversation;
use App\Models\SupportUsageDaily;
use App\Models\SupportVisitor;
use Illuminate\Support\Facades\DB;
use Laravel\Ai\Models\Conversation;
use Laravel\Ai\Models\ConversationMessage;

/**
 * Deletes conversations, messages and usage past the retention window.
 *
 * The SDK tables have no foreign key between conversations and messages, so
 * the messages are removed explicitly before the conversation rows.
 */
class SupportRetentionService
{
    /**
     * @return array{conversations: int, messages: int, usage_days: int}
     */
    public function purge(?int $days = null, int $limit = 100): array
    {
        $days ??= (int) config('ai_support.retention_days', 90);
        $cutoff = now()->subDays($days);

        $ids = Conversation::query()
            ->where('updated_at', '<', $cutoff)
            ->limit($limit)
            ->pluck('id')
            ->all();

        $messages = 0;

        if ($ids !== []) {
            $messages = ConversationMessage::query()
                ->whereIn('conversation_id', $ids)
                ->delete();

            Conversation::query()->whereIn('id', $ids)->delete();

            SupportConversation::query()
                ->whereIn('conversation_id', $ids)
                ->delete();
        }

        // Sidecars whose SDK row was already removed, and conversations that
        // were closed long ago.
        $staleSidecars = SupportConversation::query()
            ->where('updated_at', '<', $cutoff)
            ->limit($limit)
            ->delete();

        // The failed-prompt hint is user text; it must not outlive the
        // retention window just because the visitor row is reused.
        SupportVisitor::query()
            ->where('last_failed_at', '<', $cutoff)
            ->update([
                'last_failed_message' => null,
                'last_failed_at' => null,
            ]);

        $usageDays = SupportUsageDaily::query()
            ->where('date', '<', $cutoff->toDateString())
            ->delete();

        return [
            'conversations' => count($ids) + $staleSidecars,
            'messages' => $messages,
            'usage_days' => $usageDays,
        ];
    }

    /**
     * Bounded, opportunistic cleanup used between cron runs.
     */
    public function maybePurge(): void
    {
        if (random_int(1, 100) !== 1) {
            return;
        }

        DB::transaction(fn () => $this->purge(limit: 25));
    }
}
