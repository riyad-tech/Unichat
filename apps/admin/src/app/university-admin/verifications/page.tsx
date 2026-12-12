'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, XCircle } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  LoadingRows,
  Select,
  SuccessBanner,
  Textarea,
} from '@/components/ui/Primitives';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  downloadProtectedFile,
  formatTimestamp,
} from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface VerificationRow {
  id: string;
  requested_role_slug: string;
  submitted_identifier: string | null;
  status: string;
  id_card_file_id: string | null;
  review_notes: string | null;
  created_at: string;
  membership?: {
    user?: { name: string; email: string; phone: string | null } | null;
    student_profile?: { student_id: string; batch_code: string | null } | null;
    teacher_profile?: { employee_id: string; designation: string } | null;
  } | null;
}

export default function UniversityAdminVerificationsPage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState('pending');
  const [items, setItems] = useState<VerificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<VerificationRow | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiPaginatedRequest<VerificationRow>(
        `/admin/verification-requests${qs}`,
        { token, universityId: activeUniversityId },
      );
      setItems(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load verification requests.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleApprove = async (row: VerificationRow) => {
    if (!token || !activeUniversityId) return;
    setActing(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/admin/verification-requests/${row.id}/approve`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { review_notes: reviewNotes[row.id] || 'Verified by University Admin' },
      });
      setSuccess(`Approved verification for ${row.membership?.user?.name}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Approval failed.');
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    if (!token || !activeUniversityId || !rejectTarget) return;
    setActing(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/admin/verification-requests/${rejectTarget.id}/reject`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          review_notes:
            reviewNotes[rejectTarget.id]?.trim() ||
            'Student/Employee credentials could not be verified.',
        },
      });
      setSuccess(`Rejected verification for ${rejectTarget.membership?.user?.name}.`);
      setRejectTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Rejection failed.');
    } finally {
      setActing(false);
    }
  };

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Verification Requests Queue</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Review university student IDs, teacher employee IDs, and private uploaded ID cards.
            </p>
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-48"
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="">All</option>
          </Select>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={4} />
        ) : items.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--uc-text-muted)]">
            No verification requests in this filter.
          </Card>
        ) : (
          <div className="space-y-3">
            {items.map((row) => (
              <Card key={row.id} className="p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="brand" className="capitalize">
                        {row.requested_role_slug}
                      </Badge>
                      <Badge
                        tone={
                          row.status === 'approved'
                            ? 'success'
                            : row.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {row.status}
                      </Badge>
                      {row.submitted_identifier ? (
                        <Badge tone="neutral">ID: {row.submitted_identifier}</Badge>
                      ) : null}
                    </div>
                    <p className="text-sm font-semibold">{row.membership?.user?.name}</p>
                    <p className="text-xs text-[var(--uc-text-secondary)]">
                      {row.membership?.user?.email} · Submitted {formatTimestamp(row.created_at)}
                    </p>
                    {row.id_card_file_id ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="mt-1"
                        onClick={() => {
                          if (!token || !activeUniversityId) return;
                          void downloadProtectedFile(
                            `/admin/verification-requests/${row.id}/id-card`,
                            `id-card-${row.id}`,
                            { token, universityId: activeUniversityId },
                          ).catch(() => setError('Could not download private ID card.'));
                        }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Private ID Card
                      </Button>
                    ) : null}
                  </div>

                  {row.status === 'pending' ? (
                    <div className="flex w-full flex-col gap-2 lg:w-80">
                      <Textarea
                        rows={2}
                        value={reviewNotes[row.id] ?? ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [row.id]: e.target.value }))
                        }
                        placeholder="Optional review note (required on rejection)..."
                        className="text-xs"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={acting}
                          onClick={() => void handleApprove(row)}
                          className="flex-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={acting}
                          onClick={() => setRejectTarget(row)}
                          className="flex-1"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  ) : row.review_notes ? (
                    <p className="text-xs text-[var(--uc-text-muted)]">Note: {row.review_notes}</p>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={rejectTarget !== null}
        title={`Reject verification for ${rejectTarget?.membership?.user?.name}?`}
        description="The applicant will be notified of the rejection and their membership will remain unapproved."
        confirmLabel="Reject Application"
        loading={acting}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => void handleReject()}
      />
    </PortalShell>
  );
}
