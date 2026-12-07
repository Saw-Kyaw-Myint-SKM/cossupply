<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One storefront visitor (guest or signed-in customer) that owns an AI
 * support token. The raw token never reaches this table; only its SHA-256
 * hash is stored.
 */
class SupportVisitor extends Model
{
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'token_hash',
        'ip_address',
        'locale',
        'customer_id',
        'last_failed_message',
        'last_failed_at',
        'last_seen_at',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'last_failed_at' => 'datetime',
            'last_seen_at' => 'datetime',
        ];
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function newToken(): string
    {
        return bin2hex(random_bytes(32));
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(SupportConversation::class, 'visitor_id');
    }
}
