<?php

return [
    'paths' => ['api/*', 'broadcasting/auth', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_filter(explode(',', (string) env(
        'CORS_ALLOWED_ORIGINS',
        'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001',
    ))),

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-Requested-With',
        'X-University-ID',
        'X-Request-ID',
        'Idempotency-Key',
        'X-XSRF-TOKEN',
        'X-Socket-ID',
    ],

    'exposed_headers' => ['X-Request-ID', 'Retry-After'],

    'max_age' => 3600,

    'supports_credentials' => true,
];
