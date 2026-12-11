<?php

return [

    /*
    |--------------------------------------------------------------------------
    | AI Support Chat
    |--------------------------------------------------------------------------
    |
    | Provider/model, cost caps and limits for the storefront AI assistant.
    | The feature itself is toggled by the public setting
    | `ai_support_enabled`. The daily message cap default lives here and can
    | be overridden by a super admin in the master settings; the monthly
    | budget and provider prices stay in config/env.
    |
    */

    'model' => env('AI_SUPPORT_MODEL', 'deepseek-flash'),

    /*
    | DeepSeek thinking mode. Enabled by default; set AI_SUPPORT_THINKING=false
    | to turn it off without a code change. Thinking tokens are billed as
    | output tokens and count toward max_tokens.
    */
    'thinking' => (bool) env('AI_SUPPORT_THINKING', true),

    /*
    | Models a super admin may select from the dashboard. Add a price table
    | below before adding a model here.
    */
    'allowed_models' => [
        'deepseek-flash',
        'deepseek-v4-pro',
    ],

    'timeout' => (int) env('AI_SUPPORT_TIMEOUT', 60),

    /*
    | The AI SDK does not expose per-provider Guzzle options yet, so this
    | connection timeout is applied globally to the HTTP client.
    */
    'connect_timeout' => (int) env('AI_SUPPORT_CONNECT_TIMEOUT', 20),

    'max_tokens' => (int) env('AI_SUPPORT_MAX_TOKENS', 1000),

    'max_steps' => (int) env('AI_SUPPORT_MAX_STEPS', 4),

    'monthly_budget_usd' => (float) env('AI_SUPPORT_MONTHLY_BUDGET_USD', 2.00),

    'daily_message_limit' => (int) env('AI_SUPPORT_DAILY_MESSAGE_LIMIT', 30),

    'hourly_ip_limit' => (int) env('AI_SUPPORT_HOURLY_IP_LIMIT', 20),

    'retention_days' => (int) env('AI_SUPPORT_RETENTION_DAYS', 90),

    'message_max_length' => (int) env('AI_SUPPORT_MESSAGE_MAX_LENGTH', 1000),

    /*
    | Maximum number of products returned by the catalog tools.
    */
    'product_limit' => 5,

    /*
    | Small bilingual alias map used by searchProducts. Keys are normalised
    | (case, spaces and punctuation are ignored) so an English question can
    | still find a product whose only name is in Myanmar.
    */
    'search_aliases' => [
        'tshirt' => ['တီရှပ်'],
        'shirt' => ['တီရှပ်', 'ရှပ်'],
        'chair' => ['ထိုင်ခုံ'],
        'notebook' => ['မှတ်စုစာအုပ်'],
        'notepad' => ['မှတ်စုစာအုပ်'],
        'charger' => ['အားသွင်းစက်'],
        'mouse' => ['မောက်စ်'],
        'drill' => ['တူးစက်'],
        'helmet' => ['ခေါင်းအုံး'],
        'earbuds' => ['နားကြပ်'],
        'headphone' => ['နားကြပ်'],
        'toner' => ['တိုနာကာထရစ်'],
        'cartridge' => ['တိုနာကာထရစ်'],
        'pot' => ['အိုးကြီး'],
        'paper' => ['စက္ကူ'],
        'stapler' => ['စတီးပလာ', 'စတေးပလာ', 'တစ်ရူး'],
    ],

    /*
    | Related terms used only when a product search has no exact match. Keys
    | and values are normalised before comparison, so "A4" can fall back to
    | the paper category without the model inventing a product. Keep this
    | list short and product-focused: it never replaces the exact match, it
    | only supplies alternatives.
    */
    'similar_search_terms' => [
        'a4' => ['a4 paper', 'paper', 'စာရွက်', 'စက္ကူ'],
        'a3' => ['a3 paper', 'paper', 'စာရွက်', 'စက္ကူ'],
        'letter' => ['letter paper', 'paper', 'စာရွက်', 'စက္ကူ'],
        'toner' => ['toner cartridge', 'တိုနာကာထရစ်'],
        'cartridge' => ['toner cartridge', 'တိုနာကာထရစ်'],
    ],

    /*
    | Maximum number of alternatives returned when there is no exact match.
    */
    'similar_product_limit' => 3,

    /*
    | Maximum number of follow-up suggestions the assistant may return when it
    | asks the customer a clarifying question. Rendered as chips in the widget.
    */
    'suggestion_limit' => 4,

    /*
    | Tool results and model answers are capped before they reach the model or
    | the browser.
    */
    'tool_result_max_bytes' => 2048,

    'answer_max_length' => 900,

    /*
    | DeepSeek bills peak and off-peak usage at different rates. Off-peak is
    | half the peak price. Peak hours are 01:00-04:00 and 06:00-10:00 UTC,
    | Monday to Friday, excluding Chinese public holidays. The excluded dates
    | list can be updated from config when DeepSeek publishes the next year's
    | holiday calendar.
    */
    'prices' => [
        'deepseek-flash' => [
            'peak' => [
                'input_per_million_usd' => 0.30,
                'cache_read_per_million_usd' => 0.006,
                'cache_write_per_million_usd' => 0.30,
                'output_per_million_usd' => 1.20,
            ],
            'off_peak' => [
                'input_per_million_usd' => 0.15,
                'cache_read_per_million_usd' => 0.003,
                'cache_write_per_million_usd' => 0.15,
                'output_per_million_usd' => 0.60,
            ],
        ],

        'deepseek-v4-pro' => [
            'peak' => [
                'input_per_million_usd' => 1.32,
                'cache_read_per_million_usd' => 0.044,
                'cache_write_per_million_usd' => 1.32,
                'output_per_million_usd' => 3.96,
            ],
            'off_peak' => [
                'input_per_million_usd' => 0.66,
                'cache_read_per_million_usd' => 0.022,
                'cache_write_per_million_usd' => 0.66,
                'output_per_million_usd' => 1.98,
            ],
        ],
    ],

    'peak_windows_utc' => [
        ['start' => '01:00', 'end' => '04:00'],
        ['start' => '06:00', 'end' => '10:00'],
    ],

    'peak_days' => [1, 2, 3, 4, 5],

    /*
    | Chinese public holidays are billed at the off-peak rate even when they
    | fall on a weekday. Add dates as `Y-m-d` entries when the calendar is
    | published; an empty list is safe, it only means those days are priced at
    | the peak rate.
    */
    'peak_excluded_dates' => [],

];
