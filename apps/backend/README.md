# UniChat Backend (`apps/backend`)

Laravel 13 modular monolith powering the `/api/v1/` REST API, Laravel Sanctum authentication, Laravel Reverb private WebSocket channels, queued reminders/notifications, and multi-university tenant isolation.

## Domain Modules (`app/Modules/`)

`Authentication` · `Universities` · `Departments` · `Academic` · `Membership` · `Groups` · `Messaging` · `Notices` · `Assignments` · `Calendar` · `Notifications` · `Files` · `Moderation` · `Administration`

## Local Setup

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan db:seed --class=CoreRbacSeeder
php artisan db:seed --class=GlobalSettingSeeder
php artisan db:seed --class=DiuDemoSeeder
php artisan serve --host=127.0.0.1 --port=8000
```

## Running Tests

```bash
php artisan test
```

See [docs/architecture/backend-modules.md](../../docs/architecture/backend-modules.md) and [docs/api/api-standards.md](../../docs/api/api-standards.md) for full details.
