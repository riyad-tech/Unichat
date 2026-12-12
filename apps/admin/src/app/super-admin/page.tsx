'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, Search, Shield } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Card,
  ErrorBanner,
  Input,
  LoadingRows,
  PageHeader,
  SectionHeader,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface PlatformAnalytics {
  totals: {
    universities_total: number;
    universities_active: number;
    users_total: number;
    users_last_7_days: number;
    memberships_approved: number;
    memberships_pending: number;
    memberships_suspended: number;
    departments_total: number;
    programs_total: number;
    courses_total: number;
    course_offerings_total: number;
    course_enrollments_total: number;
    groups_total: number;
    pending_verifications: number;
  };
  universities: Array<{
    id: string;
    code: string;
    name: string;
    is_active: boolean;
    departments_count: number;
    memberships_count: number;
    groups_count: number;
  }>;
}

export default function SuperAdminOverviewPage() {
  const { token } = useAdminAuth();
  const [data, setData] = useState<PlatformAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PlatformAnalytics>('/super-admin/analytics', { token });
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load platform analytics.',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredUniversities = useMemo(() => {
    const list = data?.universities ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) => u.name.toLowerCase().includes(q) || u.code.toLowerCase().includes(q),
    );
  }, [data, search]);

  const maxMemberships = useMemo(
    () => Math.max(1, ...(data?.universities ?? []).map((u) => u.memberships_count)),
    [data],
  );

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-6">
        <PageHeader
          meta={<span>Platform control plane</span>}
          title="Platform overview"
          subtitle="Live multi-university telemetry, membership distribution, and governance status across all tenants."
          actions={
            <>
              <Link
                href="/super-admin/universities"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--uc-brand)] px-3.5 text-xs font-medium text-white hover:bg-[var(--uc-brand-hover)]"
              >
                <Building2 className="h-3.5 w-3.5" />
                Manage universities
              </Link>
              <Link
                href="/super-admin/logs"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium hover:bg-[var(--uc-surface-subtle)]"
              >
                <Shield className="h-3.5 w-3.5" />
                Security logs
              </Link>
            </>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : data ? (
          <>
            {/* Hairline SaaS KPI Rail (100% real API data) */}
            <section className="grid grid-cols-2 divide-y divide-[var(--uc-border)] overflow-hidden rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface)] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <Link
                href="/super-admin/universities"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                  Active universities
                </span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {data.totals.universities_active}{' '}
                  <span className="text-sm font-normal text-[var(--uc-text-muted)]">
                    / {data.totals.universities_total}
                  </span>
                </p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  {data.totals.departments_total} departments
                </p>
              </Link>

              <Link
                href="/super-admin/users"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">Global users</span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {data.totals.users_total}
                </p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-emerald-700 dark:text-emerald-400">
                  +{data.totals.users_last_7_days} in last 7 days
                </p>
              </Link>

              <Link
                href="/super-admin/users"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                  Approved memberships
                </span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {data.totals.memberships_approved}
                </p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  {data.totals.pending_verifications} pending · {data.totals.memberships_suspended}{' '}
                  suspended
                </p>
              </Link>

              <div className="p-4">
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                  Academic volume
                </span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {data.totals.courses_total}{' '}
                  <span className="text-sm font-normal text-[var(--uc-text-muted)]">courses</span>
                </p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  {data.totals.groups_total} groups · {data.totals.course_enrollments_total}{' '}
                  enrollments
                </p>
              </div>
            </section>

            {/* Tenant Breakdown Table with Clean Proportional Share Bar */}
            <section>
              <SectionHeader
                title="University tenants"
                count={filteredUniversities.length}
                action={
                  <div className="flex items-center gap-3">
                    <div className="relative w-52">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter universities..."
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                    <Link
                      href="/super-admin/universities"
                      className="hidden items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline sm:inline-flex"
                    >
                      All tenants <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                }
              />

              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/60 text-[11px] text-[var(--uc-text-muted)]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">University</th>
                        <th className="px-4 py-2.5 font-medium">Code</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium">Memberships</th>
                        <th className="px-4 py-2.5 font-medium text-right">Departments</th>
                        <th className="px-4 py-2.5 font-medium text-right">Groups</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--uc-border)]">
                      {filteredUniversities.map((u) => {
                        const pct = Math.max(8, Math.round((u.memberships_count / maxMemberships) * 100));
                        return (
                          <tr
                            key={u.id}
                            className="transition-colors hover:bg-[var(--uc-surface-subtle)]/40"
                          >
                            <td className="px-4 py-3 font-medium text-[var(--uc-text)]">{u.name}</td>
                            <td className="px-4 py-3 font-mono-meta text-[var(--uc-text-secondary)]">
                              {u.code}
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone={u.is_active ? 'success' : 'neutral'}>
                                {u.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--uc-surface-subtle)]">
                                  <div
                                    className="h-full rounded-full bg-[var(--uc-brand)]"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono-meta text-[11px] text-[var(--uc-text-secondary)]">
                                  {u.memberships_count}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono-meta text-[var(--uc-text-secondary)]">
                              {u.departments_count}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-meta text-[var(--uc-text-secondary)]">
                              {u.groups_count}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </section>
          </>
        ) : null}
      </div>
    </PortalShell>
  );
}
