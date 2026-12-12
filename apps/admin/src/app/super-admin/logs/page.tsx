'use client';

import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Card,
  ErrorBanner,
  Input,
  LoadingRows,
  PageHeader,
  cn,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface AuditRow {
  id: string;
  action: string;
  auditable_type: string | null;
  university: { code: string; name: string } | null;
  actor: { name: string; email: string } | null;
  ip_address: string | null;
  created_at: string;
}

interface SecurityRow {
  id: string;
  event_type: string;
  identifier_attempted: string;
  succeeded: boolean;
  failure_reason: string | null;
  ip_address: string | null;
  created_at: string;
}

export default function SuperAdminLogsPage() {
  const { token } = useAdminAuth();
  const [tab, setTab] = useState<'audit' | 'security'>('audit');
  const [search, setSearch] = useState('');
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [securityLogs, setSecurityLogs] = useState<SecurityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ per_page: '40' });
      if (search.trim()) qs.set('search', search.trim());
      if (tab === 'audit') {
        const res = await apiPaginatedRequest<AuditRow>(
          `/super-admin/audit-logs?${qs.toString()}`,
          { token },
        );
        setAuditLogs(res.data);
      } else {
        const res = await apiPaginatedRequest<SecurityRow>(
          `/super-admin/security-logs?${qs.toString()}`,
          { token },
        );
        setSecurityLogs(res.data);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load logs.');
    } finally {
      setLoading(false);
    }
  }, [token, tab, search]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-5">
        <PageHeader
          title="Activity & Security Logs"
          subtitle="Append-only operational audit trail and authentication security event stream."
          actions={
            <div className="inline-flex rounded-[var(--uc-radius-md)] border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors',
                  tab === 'audit'
                    ? 'bg-[var(--uc-surface)] text-[var(--uc-text)] shadow-2xs'
                    : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                Activity Audit Logs
              </button>
              <button
                type="button"
                onClick={() => setTab('security')}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors',
                  tab === 'security'
                    ? 'bg-[var(--uc-surface)] text-[var(--uc-text)] shadow-2xs'
                    : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                Security Login Logs
              </button>
            </div>
          }
        />

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action, identifier, or IP..."
            className="pl-9"
          />
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <LoadingRows rows={6} />
        ) : tab === 'audit' ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp (Asia/Dhaka)</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Actor</th>
                    <th className="px-4 py-3 font-semibold">Tenant</th>
                    <th className="px-4 py-3 font-semibold">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {auditLogs.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 tabular-nums text-[var(--uc-text-muted)]">
                        {formatTimestamp(row.created_at)}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold">{row.action}</td>
                      <td className="px-4 py-2.5">{row.actor?.email ?? 'System'}</td>
                      <td className="px-4 py-2.5">
                        {row.university ? <Badge tone="neutral">{row.university.code}</Badge> : 'Platform'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--uc-text-muted)]">
                        {row.ip_address ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Event</th>
                    <th className="px-4 py-3 font-semibold">Identifier</th>
                    <th className="px-4 py-3 font-semibold">Outcome</th>
                    <th className="px-4 py-3 font-semibold">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {securityLogs.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5 tabular-nums text-[var(--uc-text-muted)]">
                        {formatTimestamp(row.created_at)}
                      </td>
                      <td className="px-4 py-2.5 font-mono">{row.event_type}</td>
                      <td className="px-4 py-2.5 font-medium">{row.identifier_attempted}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={row.succeeded ? 'success' : 'danger'}>
                          {row.succeeded ? 'Succeeded' : row.failure_reason || 'Failed'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--uc-text-muted)]">
                        {row.ip_address ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </PortalShell>
  );
}
