<?php

namespace App\Http\Resources;

use App\Models\Setting;
use App\Services\Setting\SettingService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Setting
 */
class SettingResource extends JsonResource
{
    /**
     * Transform the setting into a typed API representation.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $isSecret = (bool) $this->is_secret;

        return [
            'key' => $this->key,
            // A secret is never returned in plain text; the admin UI uses
            // masked_value as a placeholder and only sends a replacement.
            'value' => $isSecret ? null : $this->typedValue(),
            'masked_value' => $this->maskedValue(),
            'has_value' => $this->hasStoredValue(),
            'is_secret' => $isSecret,
            'value_type' => $this->value_type,
            'group_name' => $this->group_name,
            'label' => $this->label,
            'description' => $this->description,
            'is_public' => (bool) $this->is_public,
            'super_admin_only' => SettingService::isSuperAdminOnly($this->key),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
