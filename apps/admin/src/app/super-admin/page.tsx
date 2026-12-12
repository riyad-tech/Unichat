'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  GraduationCap,
  Layers,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import { Badge, Card, ErrorBanner, LoadingRows } from '@/components/ui/Primitives';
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

  const metrics = data
    ? [
        {
          label: 'Active Universities',
          value: `${data.totals.universities_active} / ${data.totals.universities_total}`,
          icon: Building2,
          href: '/super-admin/universities',
        },
        {
          label: 'Global Users',
          value: data.totals.users_total,
          sub: `+${data.totals.users_last_7_days} last 7d`,
          icon: Users,
          href: '/super-admin/users',
        },
        {
          label: 'Approved Memberships',
          value: data.totals.memberships_approved,
          sub: `${data.totals.memberships_suspended} suspended`,
          icon: ShieldCheck,
          href: '/super-admin/users',
        },
        {
          label: 'Pending Verifications',
          value: data.totals.pending_verifications,
          icon: UserCheck,
          href: '/super-admin/universities',
        },
        {
          label: 'Departments & Courses',
          value: `${data.totals.departments_total} / ${data.totals.courses_total}`,
          sub: `${data.totals.course_offerings_total} offerings`,
          icon: Layers,
          href: '/super-admin/universities',
        },
        {
          label: 'Academic Groups',
          value: data.totals.groups_total,
          sub: `${data.totals.course_enrollments_total} enrollments`,
          icon: GraduationCap,
          href: '/super-admin/universities',
        },
      ]
    : [];

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Platform Overview & Analytics</h1>
          <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
            Real-time multi-university telemetry across all onboarded institutions.
          </p>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {metrics.map((m) => {
                const Icon = m.icon;
                return (
                  <Link key={m.label} href={m.href}>
                    <Card className="p-4 transition-colors hover:border-[var(--uc-brand)]">
                      <div className="flex items-center justify-between text-[var(--uc-text-muted)]">
                        <span className="text-xs font-medium">{m.label}</span>
                        <Icon className="h-4 w-4 text-[var(--uc-brand)]" />
                      </div>
                      <p className="mt-2 text-2xl font-bold tabular-nums">{m.value}</p>
                      {m.sub ? (
                        <p className="mt-0.5 text-xs text-[var(--uc-text-muted)]">{m.sub}</p>
                      ) : null}
                    </Card>
                  </Link>
                );
              })}
            </div>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--uc-border)] px-5 py-3.5">
                <h2 className="text-sm font-semibold">Tenant Breakdown by University</h2>
                <Link
                  href="/super-admin/universities"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                >
                  Manage universities
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Code</th>
                      <th className="px-5 py-2.5 font-semibold">University</th>
                      <th className="px-5 py-2.5 font-semibold">Status</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Departments</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Memberships</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Groups</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--uc-border)]">
                    {data.universities.map((u) => (
                      <tr key={u.id} className="hover:bg-[var(--uc-surface-subtle)]/40">
                        <td className="px-5 py-3 font-mono font-semibold">{u.code}</td>
                        <td className="px-5 py-3 font-medium">{u.name}</td>
                        <td className="px-5 py-3">
                          <Badge tone={u.is_active ? 'success' : 'warning'}>
                            {u.is_active ? 'Approved / Active' : 'Pending / Suspended'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums">{u.departments_count}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{u.memberships_count}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{u.groups_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        ) : null}
      </div>
    </PortalShell>
  );
}
