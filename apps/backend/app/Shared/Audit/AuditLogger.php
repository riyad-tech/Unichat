<?php

declare(strict_types=1);

namespace App\Shared\Audit;

interface AuditLogger
{
    /**
     * Record a structured audit event for compliance and security traceability.
     *
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @param  array<string, mixed>  $metadata
     */
    public function record(
        string $action,
        ?string $auditableType = null,
        ?string $auditableId = null,
        array $before = [],
        array $after = [],
        array $metadata = [],
    ): void;
}
