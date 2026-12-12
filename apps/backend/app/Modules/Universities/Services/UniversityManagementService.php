<?php

declare(strict_types=1);

namespace App\Modules\Universities\Services;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Membership\Models\Role;
use App\Modules\Membership\Models\UniversityMembership;
use App\Modules\Universities\Models\University;
use App\Modules\Universities\Models\UniversityDomain;
use App\Shared\Enums\AccountStatus;
use App\Shared\Enums\MembershipStatus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class UniversityManagementService
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function create(User $actor, array $data, ?string $ip = null, ?string $userAgent = null): University
    {
        return DB::transaction(function () use ($actor, $data, $ip, $userAgent): University {
            $slug = isset($data['slug']) && is_string($data['slug']) && trim($data['slug']) !== ''
                ? Str::slug($data['slug'])
                : Str::slug((string) $data['name']);

            $university = University::create([
                'code' => strtoupper(trim((string) $data['code'])),
                'slug' => $slug,
                'name' => trim((string) $data['name']),
                'short_name' => isset($data['short_name']) ? trim((string) $data['short_name']) : null,
                'primary_domain' => isset($data['primary_domain']) ? strtolower(trim((string) $data['primary_domain'])) : null,
                'student_id_pattern' => $data['student_id_pattern'] ?? null,
                'default_timezone' => (string) ($data['default_timezone'] ?? config('unichat.default_display_timezone', 'Asia/Dhaka')),
                'branding_json' => $data['branding_json'] ?? null,
                'settings_json' => $data['settings_json'] ?? ['allow_self_registration' => true, 'require_verification' => true],
                'is_active' => (bool) ($data['is_active'] ?? true),
            ]);

            /** @var list<string> $domains */
            $domains = $data['domains'] ?? [];
            if ($university->primary_domain !== null && ! in_array($university->primary_domain, $domains, true)) {
                $domains[] = $university->primary_domain;
            }

            foreach (array_values(array_unique(array_map('strtolower', array_map('trim', $domains)))) as $domain) {
                if ($domain === '') {
                    continue;
                }

                UniversityDomain::create([
                    'university_id' => $university->id,
                    'domain' => $domain,
                    'allowed_role_hint' => 'any',
                    'is_verified' => true,
                    'verified_at' => now()->utc(),
                ]);
            }

            AuditLog::create([
                'university_id' => $university->id,
                'actor_user_id' => $actor->id,
                'action' => 'university.created',
                'auditable_type' => University::class,
                'auditable_id' => $university->id,
                'after_json' => $university->only(['code', 'slug', 'name', 'primary_domain', 'is_active']),
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $university->load('domains');
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(User $actor, University $university, array $data, ?string $ip = null, ?string $userAgent = null): University
    {
        return DB::transaction(function () use ($actor, $university, $data, $ip, $userAgent): University {
            $before = $university->only(['code', 'slug', 'name', 'short_name', 'primary_domain', 'student_id_pattern', 'default_timezone', 'is_active']);

            $updates = [];
            foreach (['name', 'short_name', 'student_id_pattern', 'default_timezone', 'branding_json', 'settings_json'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }
            if (array_key_exists('code', $data)) {
                $updates['code'] = strtoupper(trim((string) $data['code']));
            }
            if (array_key_exists('slug', $data)) {
                $updates['slug'] = Str::slug((string) $data['slug']);
            }
            if (array_key_exists('primary_domain', $data)) {
                $updates['primary_domain'] = $data['primary_domain'] !== null ? strtolower(trim((string) $data['primary_domain'])) : null;
            }

            $university->update($updates);
            Cache::forget("tenant:active:{$university->id}");

            AuditLog::create([
                'university_id' => $university->id,
                'actor_user_id' => $actor->id,
                'action' => 'university.updated',
                'auditable_type' => University::class,
                'auditable_id' => $university->id,
                'before_json' => $before,
                'after_json' => $university->fresh()?->only(['code', 'slug', 'name', 'short_name', 'primary_domain', 'student_id_pattern', 'default_timezone', 'is_active']),
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $university->fresh(['domains']);
        });
    }

    public function setStatus(User $actor, University $university, bool $isActive, ?string $reason = null, ?string $ip = null, ?string $userAgent = null): University
    {
        return DB::transaction(function () use ($actor, $university, $isActive, $reason, $ip, $userAgent): University {
            $previous = $university->is_active;
            $university->update(['is_active' => $isActive]);
            Cache::forget("tenant:active:{$university->id}");

            AuditLog::create([
                'university_id' => $university->id,
                'actor_user_id' => $actor->id,
                'action' => $isActive ? 'university.activated' : 'university.deactivated',
                'auditable_type' => University::class,
                'auditable_id' => $university->id,
                'before_json' => ['is_active' => $previous],
                'after_json' => ['is_active' => $isActive],
                'metadata_json' => ['reason' => $reason],
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $university->fresh();
        });
    }

    public function assignUniversityAdmin(
        User $actor,
        University $university,
        User $targetUser,
        ?string $institutionalEmail = null,
        ?string $ip = null,
        ?string $userAgent = null,
    ): UniversityMembership {
        return DB::transaction(function () use ($actor, $university, $targetUser, $institutionalEmail, $ip, $userAgent): UniversityMembership {
            $adminRole = Role::query()
                ->where('scope_key', 'global')
                ->where('slug', 'university_admin')
                ->firstOrFail();

            $membership = UniversityMembership::query()
                ->withoutGlobalScope('university')
                ->updateOrCreate(
                    [
                        'university_id' => $university->id,
                        'user_id' => $targetUser->id,
                    ],
                    [
                        'primary_role_id' => $adminRole->id,
                        'status' => MembershipStatus::Approved,
                        'institutional_email' => $institutionalEmail ? strtolower(trim($institutionalEmail)) : $targetUser->email,
                        'joined_at' => now()->utc(),
                        'verified_by_user_id' => $actor->id,
                        'verified_at' => now()->utc(),
                    ],
                );

            if ($targetUser->status !== AccountStatus::Approved->value && $targetUser->status !== AccountStatus::Suspended->value) {
                $targetUser->update([
                    'status' => AccountStatus::Approved->value,
                    'email_verified_at' => $targetUser->email_verified_at ?? now()->utc(),
                ]);
            }

            AuditLog::create([
                'university_id' => $university->id,
                'actor_user_id' => $actor->id,
                'action' => 'university.admin.assigned',
                'auditable_type' => UniversityMembership::class,
                'auditable_id' => $membership->id,
                'after_json' => [
                    'user_id' => $targetUser->id,
                    'role' => 'university_admin',
                    'status' => MembershipStatus::Approved->value,
                ],
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'created_at' => now()->utc(),
            ]);

            return $membership->load(['user:id,name,email,status', 'primaryRole:id,slug,name']);
        });
    }
}
