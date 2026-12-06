<?php

namespace App\Http\Requests\Api\V1;

use App\Services\Support\SupportPageContext;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SendSupportMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'message' => ['required', 'string', 'max:'.(int) config('ai_support.message_max_length', 1000)],
            'client_message_id' => ['nullable', 'string', 'max:64'],
            'locale' => ['nullable', 'string', 'in:en,my'],
            'page' => ['nullable', 'array'],
            'page.key' => ['required_with:page', 'string', Rule::in(SupportPageContext::KEYS)],
            'page.entity_id' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
