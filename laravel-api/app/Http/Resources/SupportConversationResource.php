<?php

namespace App\Http\Resources;

use App\Models\SupportConversation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Admin view of one AI support conversation.
 *
 * @mixin SupportConversation
 */
class SupportConversationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'conversation_id' => $this->conversation_id,
            'locale' => $this->locale,
            'message_count' => $this->message_count,
            'consecutive_failures' => $this->consecutive_failures,
            'last_outcome' => $this->last_outcome,
            'needs_handoff' => $this->needs_handoff,
            'last_activity_at' => $this->last_activity_at?->toIso8601String(),
            'closed_at' => $this->closed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'customer' => $this->whenLoaded('customer', fn (): ?array => $this->customer === null ? null : [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'phone' => $this->customer->phone,
            ]),
            'ip_address' => $this->whenLoaded('visitor', fn (): ?string => $this->visitor?->ip_address),
        ];
    }
}
