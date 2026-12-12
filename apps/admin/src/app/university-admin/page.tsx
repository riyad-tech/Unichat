'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  CalendarDays,
  FileWarning,
  GraduationCap,
  Layers,
  Megaphone,
  UserCheck,
  Users,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import { Card, ErrorBanner, LoadingRows } from '@/components/ui/Primitives';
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

  const cards = data
    ? [
        {
          label: 'Pending Verifications',
          value: data.metrics.pending_verifications,
          href: '/university-admin/verifications',
          icon: UserCheck,
        },
        {
          label: 'Students',
          value: data.metrics.students,
          href: '/university-admin/people',
          icon: Users,
        },
        {
          label: 'Teachers',
          value: data.metrics.teachers,
          href: '/university-admin/people',
          icon: GraduationCap,
        },
        {
          label: 'Departments & Programs',
          value: `${data.metrics.departments} / ${data.metrics.programs}`,
          href: '/university-admin/academics',
          icon: Layers,
        },
        {
          label: 'Courses & Offerings',
          value: `${data.metrics.courses} / ${data.metrics.course_offerings}`,
          href: '/university-admin/academics',
          icon: BookOpen,
        },
        {
          label: 'Academic Groups',
          value: data.metrics.groups,
          href: '/university-admin/groups',
          icon: GraduationCap,
        },
        {
          label: 'Published Notices',
          value: data.metrics.published_notices,
          href: '/university-admin/communications',
          icon: Megaphone,
        },
        {
          label: 'Upcoming Events / Open Reports',
          value: `${data.metrics.upcoming_events} / ${data.metrics.open_reports}`,
          href: '/university-admin/communications',
          icon: data.metrics.open_reports > 0 ? FileWarning : CalendarDays,
        },
      ]
    : [];

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {activeMembership?.university?.name ?? 'University'} Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
            All metrics, records, and actions are strictly isolated to your active university
            tenant.
          </p>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {cards.map((c) => {
                const Icon = c.icon;
                return (
                  <Link key={c.label} href={c.href}>
                    <Card className="p-4 transition-colors hover:border-[var(--uc-brand)]">
                      <div className="flex items-center justify-between text-[var(--uc-text-muted)]">
                        <span className="text-xs font-medium">{c.label}</span>
                        <Icon className="h-4 w-4 text-[var(--uc-brand)]" />
                      </div>
                      <p className="mt-2 text-2xl font-bold tabular-nums">{c.value}</p>
                    </Card>
                  </Link>
                );
              })}
            </div>

            <Card className="overflow-hidden">
              <div className="border-b border-[var(--uc-border)] px-5 py-3.5">
                <h2 className="text-sm font-semibold">Recent University Audit Activity</h2>
              </div>
              <div className="divide-y divide-[var(--uc-border)] text-xs">
                {data.recent_activity.length === 0 ? (
                  <p className="p-5 text-[var(--uc-text-muted)]">No recent audit logs yet.</p>
                ) : (
                  data.recent_activity.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                    >
                      <div>
                        <p className="font-mono font-semibold">{item.action}</p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">
                          {item.actor?.name ?? 'System'} ({item.actor?.email ?? '—'})
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--uc-text-muted)] tabular-nums">
                        {formatTimestamp(item.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </>
        ) : null}
      </div>
    </PortalShell>
  );
}
