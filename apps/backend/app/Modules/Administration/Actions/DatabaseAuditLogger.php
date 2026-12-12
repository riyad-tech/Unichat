<?php

declare(strict_types=1);

namespace App\Modules\Administration\Actions;

use App\Modules\Administration\Models\AuditLog;
use App\Shared\Audit\AuditLogger;
use App\Shared\Context\UniversityContext;

final class DatabaseAuditLogger implements AuditLogger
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
        $request = request();

        AuditLog::create([
            'university_id' => $this->universityContext->universityId(),
            'actor_user_id' => auth()->id(),
            'actor_membership_id' => $this->universityContext->membershipId(),
            'action' => $action,
            'auditable_type' => $auditableType,
            'auditable_id' => $auditableId,
            'before_json' => $before !== [] ? $before : null,
            'after_json' => $after !== [] ? $after : null,
            'metadata_json' => $metadata !== [] ? $metadata : null,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'request_id' => is_string($request?->attributes->get('request_id'))
                ? $request->attributes->get('request_id')
                : null,
            'created_at' => now()->utc(),
        ]);
    }
}
