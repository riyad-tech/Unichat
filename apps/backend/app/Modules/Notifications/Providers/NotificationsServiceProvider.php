<?php

declare(strict_types=1);

namespace App\Modules\Notifications\Providers;

use App\Modules\Notifications\Contracts\FcmClient;
use App\Modules\Notifications\Services\HttpFcmClient;
use App\Shared\Providers\ModuleServiceProvider;

final class NotificationsServiceProvider extends ModuleServiceProvider
{
    public function register(): void
    {
        parent::register();

        $this->app->singleton(FcmClient::class, HttpFcmClient::class);
    }

    protected function moduleName(): string
    {
        return 'Notifications';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
