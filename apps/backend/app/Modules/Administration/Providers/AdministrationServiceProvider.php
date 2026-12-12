<?php

declare(strict_types=1);

namespace App\Modules\Administration\Providers;

use App\Shared\Providers\ModuleServiceProvider;

final class AdministrationServiceProvider extends ModuleServiceProvider
{
    protected function moduleName(): string
    {
        return 'Administration';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
