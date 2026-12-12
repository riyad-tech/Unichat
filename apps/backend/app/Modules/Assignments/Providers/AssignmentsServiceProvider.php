<?php

declare(strict_types=1);

namespace App\Modules\Assignments\Providers;

use App\Shared\Providers\ModuleServiceProvider;

final class AssignmentsServiceProvider extends ModuleServiceProvider
{
    protected function moduleName(): string
    {
        return 'Assignments';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
