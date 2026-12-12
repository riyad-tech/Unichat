<?php

use App\Modules\Academic\Providers\AcademicServiceProvider;
use App\Modules\Administration\Providers\AdministrationServiceProvider;
use App\Modules\Assignments\Providers\AssignmentsServiceProvider;
use App\Modules\Authentication\Providers\AuthenticationServiceProvider;
use App\Modules\Calendar\Providers\CalendarServiceProvider;
use App\Modules\Departments\Providers\DepartmentsServiceProvider;
use App\Modules\Files\Providers\FilesServiceProvider;
use App\Modules\Groups\Providers\GroupsServiceProvider;
use App\Modules\Membership\Providers\MembershipServiceProvider;
use App\Modules\Messaging\Providers\MessagingServiceProvider;
use App\Modules\Moderation\Providers\ModerationServiceProvider;
use App\Modules\Notices\Providers\NoticesServiceProvider;
use App\Modules\Notifications\Providers\NotificationsServiceProvider;
use App\Modules\Universities\Providers\UniversitiesServiceProvider;

return [
    'api_version' => 'v1',

    'storage_timezone' => 'UTC',

    'default_display_timezone' => env('UNICHAT_DEFAULT_TIMEZONE', 'Asia/Dhaka'),

    'headers' => [
        'university_context' => 'X-University-ID',
        'request_id' => 'X-Request-ID',
        'idempotency_key' => 'Idempotency-Key',
    ],

    'pagination' => [
        'default_per_page' => 25,
        'max_per_page' => 100,
        'messages_per_page' => 50,
    ],

    'auth' => [
        'otp_length' => 6,
        'otp_expiry_minutes' => (int) env('UNICHAT_OTP_EXPIRY_MINUTES', 10),
        'otp_resend_cooldown_seconds' => (int) env('UNICHAT_OTP_RESEND_COOLDOWN_SECONDS', 60),
        'otp_max_attempts' => (int) env('UNICHAT_OTP_MAX_ATTEMPTS', 5),
        'login_max_attempts' => (int) env('UNICHAT_LOGIN_MAX_ATTEMPTS', 5),
        'login_lockout_minutes' => (int) env('UNICHAT_LOGIN_LOCKOUT_MINUTES', 15),
        'token_expiration_minutes' => (int) env('SANCTUM_TOKEN_EXPIRATION', 10080),
        'verification_disk' => env('UNICHAT_VERIFICATION_DISK', 'local'),
        'max_id_card_kb' => 5120,
    ],

    'fcm' => [
        'project_id' => env('FCM_PROJECT_ID', ''),
        'credentials_path' => env('FCM_CREDENTIALS_PATH', ''),
        'access_token' => env('FCM_ACCESS_TOKEN', ''),
    ],

    'modules' => [
        AuthenticationServiceProvider::class,
        UniversitiesServiceProvider::class,
        DepartmentsServiceProvider::class,
        AcademicServiceProvider::class,
        MembershipServiceProvider::class,
        GroupsServiceProvider::class,
        MessagingServiceProvider::class,
        NoticesServiceProvider::class,
        AssignmentsServiceProvider::class,
        CalendarServiceProvider::class,
        NotificationsServiceProvider::class,
        FilesServiceProvider::class,
        ModerationServiceProvider::class,
        AdministrationServiceProvider::class,
    ],
];
