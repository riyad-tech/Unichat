<?php

declare(strict_types=1);

namespace App\Shared\Providers;

use App\Modules\Administration\Actions\DatabaseAuditLogger;
use App\Shared\Audit\AuditLogger;
use App\Shared\Context\UniversityContext;
use Illuminate\Support\ServiceProvider;

final class ModuleRegistryServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(UniversityContext::class, static fn (): UniversityContext => new UniversityContext);
        $this->app->scoped(AuditLogger::class, DatabaseAuditLogger::class);

        /** @var array<int, class-string<ServiceProvider>> $modules */
        $modules = config('unichat.modules', []);

        foreach ($modules as $providerClass) {
            $this->app->register($providerClass);
        }
    }
}
