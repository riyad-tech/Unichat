<?php

declare(strict_types=1);

namespace App\Shared\Context;

use App\Modules\Membership\Models\UniversityMembership;
use App\Shared\Enums\UniversityRole;
use LogicException;

final class UniversityContext
{
    private ?string $universityId = null;

    private ?string $membershipId = null;

    private ?UniversityRole $role = null;

    private ?UniversityMembership $membership = null;

    /** @var list<string> */
    private array $permissions = [];

    /**
     * @param  list<string>  $permissions
     */
    public function set(
        string $universityId,
        ?string $membershipId = null,
        ?UniversityRole $role = null,
        ?UniversityMembership $membership = null,
        array $permissions = [],
    ): void {
        $this->universityId = $universityId;
        $this->membershipId = $membershipId;
        $this->role = $role;
        $this->membership = $membership;
        $this->permissions = array_values(array_unique($permissions));
    }

    public function hasUniversity(): bool
    {
        return $this->universityId !== null && $this->universityId !== '';
    }

    public function universityId(): ?string
    {
        return $this->universityId;
    }

    public function requireUniversityId(): string
    {
        if (! $this->hasUniversity()) {
            throw new LogicException('UniversityContext has not been resolved for the current request.');
        }

        return (string) $this->universityId;
    }

    public function membershipId(): ?string
    {
        return $this->membershipId;
    }

    public function membership(): ?UniversityMembership
    {
        return $this->membership;
    }

    public function role(): ?UniversityRole
    {
        return $this->role;
    }

    /** @return list<string> */
    public function permissions(): array
    {
        return $this->permissions;
    }

    public function hasPermission(string $permissionSlug): bool
    {
        return in_array($permissionSlug, $this->permissions, true);
    }

    public function reset(): void
    {
        $this->universityId = null;
        $this->membershipId = null;
        $this->role = null;
        $this->membership = null;
        $this->permissions = [];
    }
}
