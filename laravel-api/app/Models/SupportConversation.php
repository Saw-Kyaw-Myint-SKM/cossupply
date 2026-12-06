<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Laravel\Ai\Models\ConversationMessage;

/**
 * Sidecar for one SDK conversation: counters, ownership and lifecycle that
 * the SDK tables do not carry.
 */
class SupportConversation extends Model
{
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'conversation_id',
        'visitor_id',
        'customer_id',
        'locale',
        'message_count',
        'consecutive_failures',
        'last_outcome',
        'needs_handoff',
        'last_activity_at',
        'closed_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'message_count' => 'integer',
            'consecutive_failures' => 'integer',
            'needs_handoff' => 'boolean',
            'last_activity_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function visitor(): BelongsTo
    {
        return $this->belongsTo(SupportVisitor::class, 'visitor_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /**
     * SDK messages for this conversation.
     */
    public function messages(): HasMany
    {
        return $this->hasMany(ConversationMessage::class, 'conversation_id', 'conversation_id');
    }

    public function scopeOpen(Builder $query): void
    {
        $query->whereNull('closed_at');
    }
}
