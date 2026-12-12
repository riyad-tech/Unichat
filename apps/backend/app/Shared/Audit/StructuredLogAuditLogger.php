<?php

declare(strict_types=1);

namespace App\Shared\Audit;

use App\Shared\Context\UniversityContext;
use Illuminate\Support\Facades\Log;

/**
 * Phase 1 structured log fallback until Phase 2 persists audit_logs in MySQL.
 */
final class StructuredLogAuditLogger implements AuditLogger
{
    public function __construct(
        private readonly UniversityContext $universityContext,
    ) {}

    public function record(
        string $action,
        ?string $auditableType = null,
        ?string $auditableId = null,
        array $before = [],
        array $after = [],
        array $metadata = [],
    ): void {
        Log::info('unichat.audit', [
            'action' => $action,
            'university_id' => $this->universityContext->universityId(),
            'actor_membership_id' => $this->universityContext->membershipId(),
            'auditable_type' => $auditableType,
            'auditable_id' => $auditableId,
            'before' => $before,
            'after' => $after,
            'metadata' => $metadata,
            'timestamp_utc' => now()->utc()->toIso8601ZuluString(),
        ]);
    }
}
