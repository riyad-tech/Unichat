<?php

declare(strict_types=1);

namespace App\Modules\Membership\Providers;

use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Membership\Models\VerificationRequest;
use App\Modules\Membership\Policies\MembershipGovernancePolicy;
use App\Modules\Membership\Policies\VerificationRequestPolicy;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Support\Facades\Gate;

final class MembershipServiceProvider extends ModuleServiceProvider
{
    public function boot(): void
    {
        parent::boot();

        Gate::policy(VerificationRequest::class, VerificationRequestPolicy::class);
        Gate::policy(UniversityMembership::class, MembershipGovernancePolicy::class);
    }

    protected function moduleName(): string
    {
        return 'Membership';
    }

    protected function modulePath(): string
    {
        return dirname(__DIR__);
    }
}
