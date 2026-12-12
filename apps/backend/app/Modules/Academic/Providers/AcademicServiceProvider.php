<?php

declare(strict_types=1);

namespace App\Modules\Academic\Providers;

use App\Modules\Academic\Models\AcademicRoutine;
use App\Modules\Academic\Models\AcademicSection;
use App\Modules\Academic\Models\AcademicYear;
use App\Modules\Academic\Models\Course;
use App\Modules\Academic\Models\CourseEnrollment;
use App\Modules\Academic\Models\CourseOffering;
use App\Modules\Academic\Models\RoutineEntry;
use App\Modules\Academic\Models\Semester;
use App\Modules\Academic\Policies\AcademicManagementPolicy;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Support\Facades\Gate;

final class AcademicServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(AcademicYear::class, AcademicManagementPolicy::class);
        Gate::policy(Semester::class, AcademicManagementPolicy::class);
        Gate::policy(AcademicSection::class, AcademicManagementPolicy::class);
        Gate::policy(Course::class, AcademicManagementPolicy::class);
        Gate::policy(CourseOffering::class, AcademicManagementPolicy::class);
        Gate::policy(CourseEnrollment::class, AcademicManagementPolicy::class);
        Gate::policy(AcademicRoutine::class, AcademicManagementPolicy::class);
        Gate::policy(RoutineEntry::class, AcademicManagementPolicy::class);
    }

    protected function moduleName(): string
    {
        return 'Academic';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
