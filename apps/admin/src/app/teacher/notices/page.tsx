'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BarChart3, Ban, Plus } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Input,
  LoadingRows,
  Modal,
  Select,
  SuccessBanner,
  Textarea,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface TeacherNoticeRow {
  id: string;
  title: string;
  body: string;
  notice_type: string;
  priority: string;
  status: string;
  course: { id: string; code: string; title: string } | null;
  target_groups: Array<{ id: string; name: string; type: string }>;
  published_at: string | null;
  deadline_at: string | null;
  stats: {
    eligible_count: number;
    read_count: number;
    acknowledged_count: number;
    completed_count: number;
  };
}

interface NoticeStatsDetail {
  notice: { id: string; title: string; notice_type: string; status: string };
  summary: {
    eligible_count: number;
    read_count: number;
    unread_count: number;
    read_percentage: number;
    acknowledged_count: number;
    completed_count: number;
  };
  recipients: Array<{
    membership_id: string;
    name: string | null;
    email: string | null;
    student_id: string | null;
    is_read: boolean;
    read_at: string | null;
    is_acknowledged: boolean;
    is_completed: boolean;
  }>;
}

interface TeacherGroupOption {
  id: string;
  name: string;
  type: string;
}

interface CourseOption {
  id: string;
  course: { id: string; code: string; title: string } | null;
}

export default function TeacherNoticesPage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [notices, setNotices] = useState<TeacherNoticeRow[]>([]);
  const [groups, setGroups] = useState<TeacherGroupOption[]>([]);
  const [offerings, setOfferings] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create Notice Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [noticeType, setNoticeType] = useState('quiz');
  const [priority, setPriority] = useState('important');
  const [courseId, setCourseId] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [deadlineAt, setDeadlineAt] = useState('');
  const [requiresAck, setRequiresAck] = useState(true);
  const [publishing, setPublishing] = useState(false);

  // Read Statistics Modal
  const [statsOpen, setStatsOpen] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsDetail, setStatsDetail] = useState<NoticeStatsDetail | null>(null);

  // Cancel Notice Confirm
  const [cancelTarget, setCancelTarget] = useState<TeacherNoticeRow | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const opts = { token, universityId: activeUniversityId };
    try {
      const [noticeRes, groupRes, courseRes] = await Promise.all([
        apiRequest<TeacherNoticeRow[]>('/teacher/notices', opts),
        apiRequest<TeacherGroupOption[]>('/groups/my', opts),
        apiRequest<CourseOption[]>('/teacher/courses', opts),
      ]);
      setNotices(noticeRes.data);
      setGroups(groupRes.data);
      setOfferings(courseRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load notices.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleGroup = (id: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || selectedGroupIds.length === 0) {
      setError('Select at least one target group.');
      return;
    }
    setPublishing(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest('/notices', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          title: title.trim(),
          body: body.trim(),
          notice_type: noticeType,
          priority,
          course_id: courseId || null,
          target_group_ids: selectedGroupIds,
          deadline_at: deadlineAt ? new Date(deadlineAt).toISOString() : null,
          requires_acknowledgement: requiresAck,
        },
      });
      setCreateOpen(false);
      setTitle('');
      setBody('');
      setDeadlineAt('');
      setSelectedGroupIds([]);
      setSuccess(
        'Canonical notice published to target groups, synced to student Notice Centers and calendars.',
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not publish notice.');
    } finally {
      setPublishing(false);
    }
  };

  const openStats = async (noticeId: string) => {
    if (!token || !activeUniversityId) return;
    setStatsOpen(true);
    setStatsLoading(true);
    setStatsDetail(null);
    try {
      const res = await apiRequest<NoticeStatsDetail>(`/teacher/notices/${noticeId}/stats`, {
        token,
        universityId: activeUniversityId,
      });
      setStatsDetail(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load read statistics.');
      setStatsOpen(false);
    } finally {
      setStatsLoading(false);
    }
  };

  const handleCancelNotice = async () => {
    if (!token || !activeUniversityId || !cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/notices/${cancelTarget.id}/cancel`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { reason: 'Cancelled by instructor via Teacher Dashboard' },
      });
      setCancelTarget(null);
      setSuccess('Notice cancelled and students notified.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <PortalShell portal="teacher">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Academic Notices & Read Statistics</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Publish one canonical notice to multiple groups and monitor real-time student read &
              acknowledgement coverage.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Academic Notice
          </Button>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={4} />
        ) : notices.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--uc-text-muted)]">
            No notices published yet. Click &ldquo;Create Academic Notice&rdquo; to publish to your
            course groups.
          </Card>
        ) : (
          <div className="space-y-3">
            {notices.map((n) => {
              const pct =
                n.stats.eligible_count > 0
                  ? Math.round((n.stats.read_count / n.stats.eligible_count) * 100)
                  : 0;
              return (
                <Card key={n.id} className="p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {n.course ? <Badge tone="brand">{n.course.code}</Badge> : null}
                        <Badge tone="neutral" className="capitalize">
                          {n.notice_type.replace(/_/g, ' ')}
                        </Badge>
                        <Badge tone={n.status === 'cancelled' ? 'danger' : 'success'}>
                          {n.status}
                        </Badge>
                      </div>
                      <h2 className="text-sm font-semibold">{n.title}</h2>
                      <p className="text-xs text-[var(--uc-text-secondary)]">
                        Target groups: {n.target_groups.map((g) => g.name).join(', ')}
                        {n.deadline_at ? ` · Deadline: ${formatTimestamp(n.deadline_at)}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1 text-xs tabular-nums text-[var(--uc-text-muted)]">
                        <span>
                          Read: <strong>{n.stats.read_count}</strong> / {n.stats.eligible_count} (
                          {pct}%)
                        </span>
                        <span>Acknowledged: {n.stats.acknowledged_count}</span>
                        <span>Completed: {n.stats.completed_count}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => void openStats(n.id)}>
                        <BarChart3 className="h-3.5 w-3.5" />
                        Read Stats
                      </Button>
                      {n.status !== 'cancelled' ? (
                        <Button variant="danger" size="sm" onClick={() => setCancelTarget(n)}>
                          <Ban className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Notice Modal */}
      <Modal
        open={createOpen}
        title="Publish Canonical Academic Notice"
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Notice Title</label>
            <Input required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Notice Type</label>
              <Select value={noticeType} onChange={(e) => setNoticeType(e.target.value)}>
                <option value="quiz">Quiz</option>
                <option value="assignment">Assignment</option>
                <option value="presentation">Presentation</option>
                <option value="class_test">Class Test</option>
                <option value="lab_task">Lab Task</option>
                <option value="midterm_exam">Midterm Exam</option>
                <option value="final_exam">Final Exam</option>
                <option value="general_notice">General Notice</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Course (optional)</label>
              <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                <option value="">None</option>
                {offerings.map((o) =>
                  o.course ? (
                    <option key={o.id} value={o.course.id}>
                      {o.course.code} — {o.course.title}
                    </option>
                  ) : null,
                )}
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Target Groups (select 1 or more)
            </label>
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--uc-border)] p-2.5">
              {groups.map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={selectedGroupIds.includes(g.id)}
                    onChange={() => toggleGroup(g.id)}
                    className="h-4 w-4 accent-[var(--uc-brand)]"
                  />
                  <span>{g.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Deadline (optional, synced to calendar)</label>
            <Input
              type="datetime-local"
              value={deadlineAt}
              onChange={(e) => setDeadlineAt(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Description / Instructions</label>
            <Textarea
              required
              minLength={3}
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={requiresAck}
              onChange={(e) => setRequiresAck(e.target.checked)}
              className="h-4 w-4 accent-[var(--uc-brand)]"
            />
            <span>Require explicit student acknowledgement</span>
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={publishing}>
              {publishing ? 'Publishing...' : 'Publish Notice'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Read Statistics Modal */}
      <Modal
        open={statsOpen}
        title={statsDetail ? `Read Statistics: ${statsDetail.notice.title}` : 'Read Statistics'}
        onClose={() => setStatsOpen(false)}
        maxWidth="max-w-2xl"
      >
        {statsLoading ? (
          <LoadingRows rows={4} />
        ) : statsDetail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card className="p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Eligible</p>
                <p className="text-lg font-bold tabular-nums">{statsDetail.summary.eligible_count}</p>
              </Card>
              <Card className="p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Read Rate</p>
                <p className="text-lg font-bold tabular-nums">
                  {statsDetail.summary.read_percentage}%
                </p>
              </Card>
              <Card className="p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Acknowledged</p>
                <p className="text-lg font-bold tabular-nums">
                  {statsDetail.summary.acknowledged_count}
                </p>
              </Card>
              <Card className="p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Completed</p>
                <p className="text-lg font-bold tabular-nums">
                  {statsDetail.summary.completed_count}
                </p>
              </Card>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="pb-2 font-semibold">Student</th>
                    <th className="pb-2 font-semibold">Read</th>
                    <th className="pb-2 font-semibold">Acknowledged</th>
                    <th className="pb-2 font-semibold">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {statsDetail.recipients.map((r) => (
                    <tr key={r.membership_id}>
                      <td className="py-2">
                        <p className="font-medium">{r.name}</p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">
                          {r.student_id ?? r.email}
                        </p>
                      </td>
                      <td className="py-2">
                        <Badge tone={r.is_read ? 'success' : 'neutral'}>
                          {r.is_read ? 'Read' : 'Unread'}
                        </Badge>
                      </td>
                      <td className="py-2">
                        <Badge tone={r.is_acknowledged ? 'brand' : 'neutral'}>
                          {r.is_acknowledged ? 'Yes' : 'No'}
                        </Badge>
                      </td>
                      <td className="py-2">
                        <Badge tone={r.is_completed ? 'success' : 'neutral'}>
                          {r.is_completed ? 'Done' : 'Pending'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={cancelTarget !== null}
        title={`Cancel "${cancelTarget?.title}"?`}
        description="This marks the notice as cancelled across all students' Academic Notice Centers and cancels pending deadline reminders."
        confirmLabel="Cancel Notice"
        loading={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleCancelNotice()}
      />
    </PortalShell>
  );
}
