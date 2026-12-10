<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Crypt;
use Throwable;

class Setting extends Model
{
    use HasFactory;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'key',
        'value',
        'value_type',
        'group_name',
        'label',
        'description',
        'is_public',
        'is_secret',
        'updated_by_admin_id',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_public' => 'boolean',
            'is_secret' => 'boolean',
        ];
    }

    /**
     * Resolve settings by their key in route model binding.
     */
    public function getRouteKeyName(): string
    {
        return 'key';
    }

    /**
     * Only settings that may be exposed publicly.
     */
    #[Scope]
    protected function public(Builder $query): void
    {
        $query->where('is_public', true);
    }

    /**
     * Get the stored string value converted to its declared type.
     *
     * Secret values are decrypted here so application code can use them, but
     * SettingResource masks them before they reach an HTTP response.
     */
    public function typedValue(): mixed
    {
        $value = $this->value;

        if ($this->is_secret) {
            if ($value === null || $value === '') {
                return '';
            }

            try {
                return Crypt::decryptString($value);
            } catch (Throwable) {
                return '';
            }
        }

        return match ($this->value_type) {
            'integer' => (int) $value,
            'boolean' => filter_var($value, FILTER_VALIDATE_BOOLEAN),
            default => $value,
        };
    }

    /**
     * Whether a secret setting currently has a stored value.
     */
    public function hasStoredValue(): bool
    {
        if (! $this->is_secret) {
            return true;
        }

        $value = $this->typedValue();

        return is_string($value) && trim($value) !== '';
    }

    /**
     * A safe value for the admin list. Never returns the stored secret.
     */
    public function maskedValue(): ?string
    {
        if (! $this->is_secret) {
            return null;
        }

        $value = $this->typedValue();

        if (! is_string($value) || $value === '') {
            return null;
        }

        if (mb_strlen($value) <= 8) {
            return '••••••••';
        }

        return mb_substr($value, 0, 3).'••••'.mb_substr($value, -4);
    }

    /**
     * The admin who last updated the setting.
     */
    public function updatedByAdmin(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'updated_by_admin_id');
    }
}
