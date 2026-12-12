<?php

declare(strict_types=1);

namespace App\Modules\Moderation\Providers;

use App\Shared\Providers\ModuleServiceProvider;

final class ModerationServiceProvider extends ModuleServiceProvider
{
    protected function moduleName(): string
    {
        return 'Moderation';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
