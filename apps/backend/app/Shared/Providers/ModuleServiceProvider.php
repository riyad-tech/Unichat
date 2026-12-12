<?php

declare(strict_types=1);

namespace App\Shared\Providers;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

abstract class ModuleServiceProvider extends ServiceProvider
{
    abstract protected function moduleName(): string;

    abstract protected function modulePath(): string;

    public function boot(): void
    {
        $routesFile = $this->modulePath().'/Routes/api_v1.php';

        if (is_file($routesFile)) {
            Route::middleware('api')
                ->prefix('api/v1')
                ->group($routesFile);
        }
    }
}
