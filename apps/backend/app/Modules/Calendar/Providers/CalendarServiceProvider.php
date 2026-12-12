<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Providers;

use App\Modules\Calendar\Models\AcademicCalendarEvent;
use App\Modules\Calendar\Policies\CalendarPolicy;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Support\Facades\Gate;

final class CalendarServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(AcademicCalendarEvent::class, CalendarPolicy::class);
    }

    protected function moduleName(): string
    {
        return 'Calendar';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
