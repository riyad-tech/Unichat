<?php

declare(strict_types=1);

namespace App\Modules\Departments\Providers;

use App\Modules\Departments\Models\AcademicProgram;
use App\Modules\Departments\Models\Department;
use App\Modules\Departments\Policies\DepartmentManagementPolicy;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Support\Facades\Gate;

final class DepartmentsServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(Department::class, DepartmentManagementPolicy::class);
        Gate::policy(AcademicProgram::class, DepartmentManagementPolicy::class);
    }

    protected function moduleName(): string
    {
        return 'Departments';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
