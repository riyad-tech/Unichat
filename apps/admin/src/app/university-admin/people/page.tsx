'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Search } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Input,
  LoadingRows,
  PageHeader,
  SuccessBanner,
  cn,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface PersonMembershipRow {
  id: string;
  status: string;
  institutional_email: string | null;
  user?: { id: string; name: string; email: string; phone: string | null } | null;
  teacher_profile?: {
    employee_id: string;
    designation: string;
    department?: { code: string; name: string } | null;
  } | null;
  student_profile?: {
    student_id: string;
    batch_code: string | null;
    section_code: string | null;
    department?: { code: string; name: string } | null;
  } | null;
}

export default function UniversityAdminPeoplePage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [tab, setTab] = useState<'teachers' | 'students'>('teachers');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<PersonMembershipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [target, setTarget] = useState<PersonMembershipRow | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ per_page: '50' });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiPaginatedRequest<PersonMembershipRow>(
        `/admin/${tab}?${qs.toString()}`,
        { token, universityId: activeUniversityId },
      );
      setRows(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : `Unable to load ${tab}.`);
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, tab, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleSuspend = async () => {
    if (!token || !activeUniversityId || !target) return;
    setActing(true);
    setError(null);
    setSuccess(null);
    try {
      const isSuspended = target.status === 'suspended';
      await apiRequest(
        `/admin/memberships/${target.id}/${isSuspended ? 'unsuspend' : 'suspend'}`,
        {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: {
            reason: isSuspended
              ? 'Reinstated by University Admin'
              : 'Suspended by University Admin',
          },
        },
      );
      setSuccess(
        `Membership for ${target.user?.name} is now ${isSuspended ? 'approved' : 'suspended'}.`,
      );
      setTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed.');
    } finally {
      setActing(false);
    }
  };

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-5">
        <PageHeader
          title="Teacher & Student Management"
          subtitle="Manage faculty and student memberships scoped strictly to your university."
          actions={
            <div className="inline-flex rounded-[var(--uc-radius-md)] border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setTab('teachers')}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors',
                  tab === 'teachers'
                    ? 'bg-[var(--uc-surface)] text-[var(--uc-text)] shadow-2xs'
                    : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                Teachers
              </button>
              <button
                type="button"
                onClick={() => setTab('students')}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors',
                  tab === 'students'
                    ? 'bg-[var(--uc-surface)] text-[var(--uc-text)] shadow-2xs'
                    : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                Students
              </button>
            </div>
          }
        />

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab} by name, email, or ID...`}
            className="pl-9"
          />
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Name & Email</th>
                    <th className="px-4 py-3 font-semibold">
                      {tab === 'teachers' ? 'Employee ID & Title' : 'Student ID & Batch'}
                    </th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{r.user?.name}</p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">
                          {r.institutional_email ?? r.user?.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[var(--uc-text-secondary)]">
                        {tab === 'teachers' ? (
                          <>
                            <span className="font-mono font-semibold">
                              {r.teacher_profile?.employee_id ?? '—'}
                            </span>
                            {r.teacher_profile?.designation
                              ? ` · ${r.teacher_profile.designation}`
                              : ''}
                          </>
                        ) : (
                          <>
                            <span className="font-mono font-semibold">
                              {r.student_profile?.student_id ?? '—'}
                            </span>
                            {r.student_profile?.batch_code
                              ? ` · Batch ${r.student_profile.batch_code}`
                              : ''}
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            r.status === 'approved'
                              ? 'success'
                              : r.status === 'suspended'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant={r.status === 'suspended' ? 'primary' : 'danger'}
                          size="sm"
                          onClick={() => setTarget(r)}
                        >
                          {r.status === 'suspended' ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Reinstate
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5" />
                              Suspend
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={target !== null}
        title={
          target?.status === 'suspended'
            ? `Reinstate ${target.user?.name}?`
            : `Suspend ${target?.user?.name} in this university?`
        }
        description="Suspending a membership restricts access to this university without exposing or altering other university memberships."
        confirmLabel={target?.status === 'suspended' ? 'Reinstate' : 'Suspend Membership'}
        loading={acting}
        onCancel={() => setTarget(null)}
        onConfirm={() => void handleToggleSuspend()}
      />
    </PortalShell>
  );
}
