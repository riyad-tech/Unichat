<?php

declare(strict_types=1);

namespace App\Modules\Files\Providers;

use App\Shared\Providers\ModuleServiceProvider;

final class FilesServiceProvider extends ModuleServiceProvider
{
    protected function moduleName(): string
    {
        return 'Files';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
