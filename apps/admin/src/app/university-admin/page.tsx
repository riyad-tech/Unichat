'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock3, Layers, UserCheck } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingRows,
  PageHeader,
  SectionHeader,
  cn,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface UniversityDashboardData {
  university_id: string;
  metrics: {
    departments: number;
    programs: number;
    semesters: number;
    courses: number;
    course_offerings: number;
    teachers: number;
    students: number;
    pending_verifications: number;
    groups: number;
    published_notices: number;
    upcoming_events: number;
    open_reports: number;
  };
  recent_activity: Array<{
    id: string;
    action: string;
    actor: { name: string; email: string } | null;
    ip_address: string | null;
    created_at: string;
  }>;
}

export default function UniversityAdminDashboardPage() {
  const { token, activeUniversityId, activeMembership } = useAdminAuth();
  const [data, setData] = useState<UniversityDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<UniversityDashboardData>('/admin/dashboard', {
        token,
        universityId: activeUniversityId,
      });
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load university dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-6">
        <PageHeader
          meta={<span>Tenant-isolated governance</span>}
          title={activeMembership?.university?.name ?? 'University Overview'}
          subtitle="Manage academic structure, student verifications, class routines, groups, and announcements."
          actions={
            <>
              <Link
                href="/university-admin/verifications"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--uc-brand)] px-3.5 text-xs font-medium text-white hover:bg-[var(--uc-brand-hover)]"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Verification queue
              </Link>
              <Link
                href="/university-admin/routines"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium hover:bg-[var(--uc-surface-subtle)]"
              >
                <Clock3 className="h-3.5 w-3.5" />
                Class routines
              </Link>
              <Link
                href="/university-admin/academics"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium hover:bg-[var(--uc-surface-subtle)]"
              >
                <Layers className="h-3.5 w-3.5" />
                Academics
              </Link>
            </>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : data ? (
          <>
            {/* Primary 4-Metric Hairline Rail */}
            <section className="grid grid-cols-2 divide-y divide-[var(--uc-border)] overflow-hidden rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <Link
                href="/university-admin/verifications"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                  Pending verifications
                </span>
                <p
                  className={cn(
                    'mt-2 text-2xl font-semibold tabular-nums',
                    data.metrics.pending_verifications > 0 && 'text-amber-600 dark:text-amber-400',
                  )}
                >
                  {data.metrics.pending_verifications}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--uc-text-muted)]">Awaiting review</p>
              </Link>

              <Link
                href="/university-admin/people"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">Students</span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{data.metrics.students}</p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  {data.metrics.teachers} teachers
                </p>
              </Link>

              <Link
                href="/university-admin/academics"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                  Courses &amp; offerings
                </span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {data.metrics.courses}{' '}
                  <span className="text-sm font-normal text-[var(--uc-text-muted)]">
                    / {data.metrics.course_offerings}
                  </span>
                </p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  {data.metrics.departments} depts · {data.metrics.programs} programs
                </p>
              </Link>

              <Link
                href="/university-admin/communications"
                className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
              >
                <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                  Notices &amp; open reports
                </span>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {data.metrics.published_notices}{' '}
                  <span className="text-sm font-normal text-[var(--uc-text-muted)]">
                    / {data.metrics.open_reports}
                  </span>
                </p>
                <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  {data.metrics.groups} groups · {data.metrics.upcoming_events} events
                </p>
              </Link>
            </section>

            {/* Recent Tenant Audit Log Table */}
            <section>
              <SectionHeader
                title="Recent university activity"
                count={data.recent_activity.length}
              />
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/60 text-[11px] text-[var(--uc-text-muted)]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Action</th>
                        <th className="px-4 py-2.5 font-medium">Actor</th>
                        <th className="px-4 py-2.5 font-medium">IP address</th>
                        <th className="px-4 py-2.5 font-medium text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--uc-border)]">
                      {data.recent_activity.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4 py-8 text-center text-[var(--uc-text-muted)]"
                          >
                            No recent audit activity recorded for this university.
                          </td>
                        </tr>
                      ) : (
                        data.recent_activity.map((item) => (
                          <tr
                            key={item.id}
                            className="transition-colors hover:bg-[var(--uc-surface-subtle)]/40"
                          >
                            <td className="px-4 py-3">
                              <Badge tone="neutral" className="font-mono-meta">
                                {item.action}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[var(--uc-text)]">
                                {item.actor?.name ?? 'System'}
                              </p>
                              <p className="text-[11px] text-[var(--uc-text-muted)]">
                                {item.actor?.email ?? '—'}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                              {item.ip_address ?? '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                              {formatTimestamp(item.created_at)}
                            </td>
                          </tr>
                        ))
                      )}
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
