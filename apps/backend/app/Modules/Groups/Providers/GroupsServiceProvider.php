<?php

declare(strict_types=1);

namespace App\Modules\Groups\Providers;

use App\Modules\Groups\Models\Group;
use App\Modules\Groups\Policies\GroupPolicy;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Support\Facades\Gate;

final class GroupsServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(Group::class, GroupPolicy::class);
    }

    protected function moduleName(): string
    {
        return 'Groups';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
