<?php

declare(strict_types=1);

namespace App\Modules\Notices\Providers;

use App\Modules\Notices\Models\AcademicNotice;
use App\Modules\Notices\Policies\AcademicNoticePolicy;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Support\Facades\Gate;

final class NoticesServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(AcademicNotice::class, AcademicNoticePolicy::class);
    }

    protected function moduleName(): string
    {
        return 'Notices';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
