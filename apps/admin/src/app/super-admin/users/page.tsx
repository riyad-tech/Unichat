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
  Select,
  SuccessBanner,
} from '@/components/ui/Primitives';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  formatTimestamp,
} from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface GlobalUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  is_super_admin: boolean;
  last_login_at: string | null;
  memberships: Array<{
    id: string;
    university_code: string | null;
    role: string | null;
    status: string;
  }>;
}

export default function SuperAdminUsersPage() {
  const { token } = useAdminAuth();
  const [users, setUsers] = useState<GlobalUserRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [targetUser, setTargetUser] = useState<GlobalUserRow | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ per_page: '40' });
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiPaginatedRequest<GlobalUserRow>(
        `/super-admin/users?${qs.toString()}`,
        { token },
      );
      setUsers(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load global users.');
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleSuspend = async () => {
    if (!token || !targetUser) return;
    setActing(true);
    setError(null);
    setSuccess(null);
    try {
      const isSuspended = targetUser.status === 'suspended';
      const path = isSuspended
        ? `/super-admin/users/${targetUser.id}/unsuspend`
        : `/super-admin/users/${targetUser.id}/suspend`;
      await apiRequest(path, {
        method: 'POST',
        token,
        body: {
          reason: isSuspended
            ? 'Reinstated by Super Administrator'
            : 'Platform-wide suspension initiated from Super Admin Console',
        },
      });
      setSuccess(
        `${targetUser.name} has been ${isSuspended ? 'reinstated' : 'suspended platform-wide'}.`,
      );
      setTargetUser(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'User status update failed.');
    } finally {
      setActing(false);
    }
  };

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Global User Management</h1>
          <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
            Search users across all universities, inspect memberships, and enforce platform-wide
            account suspensions.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or phone..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-48"
          >
            <option value="">All Statuses</option>
            <option value="approved">Approved</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="pending_email">Pending Email</option>
            <option value="suspended">Suspended</option>
          </Select>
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
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Memberships</th>
                    <th className="px-4 py-3 font-semibold">Last Login</th>
                    <th className="px-4 py-3 text-right font-semibold">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">
                          {u.name}{' '}
                          {u.is_super_admin ? <Badge tone="brand">Super Admin</Badge> : null}
                        </p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            u.status === 'approved'
                              ? 'success'
                              : u.status === 'suspended'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {u.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {u.memberships.length === 0 ? (
                            <span className="text-[var(--uc-text-muted)]">—</span>
                          ) : (
                            u.memberships.map((m) => (
                              <Badge key={m.id} tone="neutral">
                                {m.university_code}: {m.role ?? m.status}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--uc-text-secondary)]">
                        {formatTimestamp(u.last_login_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!u.is_super_admin ? (
                          <Button
                            variant={u.status === 'suspended' ? 'primary' : 'danger'}
                            size="sm"
                            onClick={() => setTargetUser(u)}
                          >
                            {u.status === 'suspended' ? (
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
                        ) : null}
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
        open={targetUser !== null}
        title={
          targetUser?.status === 'suspended'
            ? `Reinstate ${targetUser.name}?`
            : `Suspend ${targetUser?.name} platform-wide?`
        }
        description={
          targetUser?.status === 'suspended'
            ? 'This restores login access across approved university memberships.'
            : 'This immediately revokes all active API tokens and blocks platform access. This action is audit-logged.'
        }
        confirmLabel={targetUser?.status === 'suspended' ? 'Reinstate User' : 'Suspend User'}
        loading={acting}
        onCancel={() => setTargetUser(null)}
        onConfirm={() => void handleToggleSuspend()}
      />
    </PortalShell>
  );
}
