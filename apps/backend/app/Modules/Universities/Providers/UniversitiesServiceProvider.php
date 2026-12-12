<?php

declare(strict_types=1);

namespace App\Modules\Universities\Providers;

use App\Shared\Providers\ModuleServiceProvider;

final class UniversitiesServiceProvider extends ModuleServiceProvider
{
    protected function moduleName(): string
    {
        return 'Universities';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
