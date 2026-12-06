<?php

namespace App\Http\Resources;

use App\Services\Support\SupportMessageContent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Laravel\Ai\Models\ConversationMessage;

/**
 * Read-only support transcript message for the admin panel.
 *
 * @mixin ConversationMessage
 */
class SupportMessageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $parsed = SupportMessageContent::parse($this->content, $this->role);

        return [
            'id' => $this->id,
            'role' => $this->role,
            'content' => $parsed['content'],
            'outcome' => $parsed['outcome'],
            'status' => $this->status instanceof \BackedEnum ? $this->status->value : $this->status,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
