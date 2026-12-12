'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingRows,
  Modal,
  Select,
  SuccessBanner,
  Textarea,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface PlatformReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  resolution_notes: string | null;
  created_at: string;
  university?: { id: string; code: string; name: string } | null;
  reporter?: { user?: { name: string; email: string } | null } | null;
}

export default function SuperAdminReportsPage() {
  const { token } = useAdminAuth();
  const [reports, setReports] = useState<PlatformReportRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selected, setSelected] = useState<PlatformReportRow | null>(null);
  const [nextStatus, setNextStatus] = useState<'in_review' | 'resolved' | 'dismissed'>('resolved');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiPaginatedRequest<PlatformReportRow>(`/super-admin/reports${qs}`, {
        token,
      });
      setReports(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load moderation reports.');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selected) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/super-admin/reports/${selected.id}/resolve`, {
        method: 'POST',
        token,
        body: { status: nextStatus, resolution_notes: notes.trim() },
      });
      setSuccess(`Report marked as ${nextStatus}.`);
      setSelected(null);
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update report.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Platform Reports & Moderation</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Review escalated abuse reports across all universities with full audit logging.
            </p>
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-48"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_review">In Review</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
          </Select>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={4} />
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <Card key={r.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.university ? <Badge tone="brand">{r.university.code}</Badge> : null}
                      <Badge tone="warning" className="capitalize">
                        {r.reason}
                      </Badge>
                      <Badge tone="neutral">{r.target_type}</Badge>
                      <Badge
                        tone={
                          r.status === 'resolved'
                            ? 'success'
                            : r.status === 'open'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium">{r.details || 'No additional details.'}</p>
                    <p className="text-[11px] text-[var(--uc-text-muted)]">
                      Reported by {r.reporter?.user?.email ?? 'Member'} ·{' '}
                      {formatTimestamp(r.created_at)}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelected(r);
                      setNotes(r.resolution_notes ?? '');
                    }}
                  >
                    Review
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={selected !== null}
        title="Resolve Platform Moderation Report"
        onClose={() => setSelected(null)}
      >
        <form onSubmit={handleResolve} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Decision Status</label>
            <Select
              value={nextStatus}
              onChange={(e) =>
                setNextStatus(e.target.value as 'in_review' | 'resolved' | 'dismissed')
              }
            >
              <option value="in_review">In Review</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Resolution Notes</label>
            <Textarea
              required
              minLength={3}
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document moderation decision for audit trail..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Decision'}
            </Button>
          </div>
        </form>
      </Modal>
    </PortalShell>
  );
}
