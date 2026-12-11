<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Here you may configure your settings for cross-origin resource sharing
    | or "CORS". This determines what cross-origin operations may execute
    | in web browsers. You are free to adjust these settings as needed.
    |
    | To learn more: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
    |
    */

    'paths' => ['api/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_filter(array_map(
        'trim',
        explode(',', (string) env('FRONTEND_URL', 'http://localhost:5173')),
    )),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    // X-Request-ID is read by the SPA to log a copyable support reference.
    'exposed_headers' => ['Content-Disposition', 'X-Request-ID'],

    'max_age' => 0,

    // Bearer-token auth only: the SPA does not send cookies, so CORS does not
    // need to allow credentials. Set this to true only if cookie auth is added.
    'supports_credentials' => false,

];
