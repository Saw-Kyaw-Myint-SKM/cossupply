<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Setting;
use App\Services\Setting\SettingService;
use Illuminate\Foundation\Http\FormRequest;

class UpdateSettingRequest extends FormRequest
{
    /**
     * Route access is enforced by the auth:sanctum + admin middleware.
     * Cost/usage caps are restricted to the super-admin role.
     */
    public function authorize(): bool
    {
        $setting = $this->route('setting');

        if ($setting instanceof Setting && SettingService::isSuperAdminOnly($setting->key)) {
            return $this->user()?->isSuperAdmin() === true;
        }

        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * The value rules depend on the requested setting key; unknown keys
     * are rejected by route model binding before validation runs.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $setting = $this->route('setting');

        if (! $setting instanceof Setting) {
            $setting = Setting::query()->where('key', $setting)->first();
        }

        $rules = $setting instanceof Setting
            ? SettingService::validationRules($setting->key)
            : ['string'];

        // A secret may be cleared by sending an empty string so the app can
        // fall back to the environment value.
        $presence = $setting instanceof Setting && SettingService::isSecretKey($setting->key)
            ? ['present', 'nullable']
            : ['required'];

        return [
            'value' => array_merge($presence, $rules),
        ];
    }
}
