'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Megaphone,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingRows,
  Modal,
  PageHeader,
  Select,
  SuccessBanner,
  Textarea,
  cn,
} from '@/components/ui/Primitives';
import {
  apiRequest,
  ApiClientError,
  downloadProtectedFile,
  formatTimestamp,
} from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface NoticeAttachmentRow {
  id: string;
  file_object_id: string;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

interface TeacherNoticeRow {
  id: string;
  title: string;
  body: string;
  notice_type: string;
  priority: string;
  status: string;
  is_pinned?: boolean;
  requires_acknowledgement?: boolean;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  course: { id: string; code: string; title: string } | null;
  target_groups: Array<{ id: string; name: string; type: string }>;
  attachments?: NoticeAttachmentRow[];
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

const NOTICE_TYPE_OPTIONS = [
  { value: 'general_notice', label: 'General Notice' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'assignment', label: 'Assignment' },
  { value: 'presentation', label: 'Presentation' },
  { value: 'class_test', label: 'Class Test' },
  { value: 'lab_task', label: 'Lab Task' },
  { value: 'midterm_exam', label: 'Midterm Exam' },
  { value: 'final_exam', label: 'Final Exam' },
] as const;

function toLocalDateTimeInput(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatBytes(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function TeacherNoticesPage() {
  const { token, activeUniversityId, user } = useAdminAuth();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [notices, setNotices] = useState<TeacherNoticeRow[]>([]);
  const [groups, setGroups] = useState<TeacherGroupOption[]>([]);
  const [offerings, setOfferings] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'scheduled' | 'cancelled'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  // Create / Edit Notice Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<TeacherNoticeRow | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [noticeType, setNoticeType] = useState('general_notice');
  const [priority, setPriority] = useState('important');
  const [courseId, setCourseId] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [publishedAt, setPublishedAt] = useState('');
  const [deadlineAt, setDeadlineAt] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [requiresAck, setRequiresAck] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  // Read Statistics Modal
  const [statsOpen, setStatsOpen] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsDetail, setStatsDetail] = useState<NoticeStatsDetail | null>(null);
  const [statsTab, setStatsTab] = useState<'all' | 'unread' | 'read' | 'acknowledged'>('all');
  const [statsSearch, setStatsSearch] = useState('');

  // Cancel Notice Modal (with custom reason)
  const [cancelTarget, setCancelTarget] = useState<TeacherNoticeRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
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

  // Deduplicate courses by course.id so teaching multiple sections doesn't repeat the same course
  const uniqueCourses = useMemo(() => {
    const map = new Map<string, { id: string; code: string; title: string }>();
    for (const o of offerings) {
      if (o.course && !map.has(o.course.id)) {
        map.set(o.course.id, o.course);
      }
    }
    return Array.from(map.values());
  }, [offerings]);

  // KPI metrics
  const metrics = useMemo(() => {
    const total = notices.length;
    const published = notices.filter((n) => n.status === 'published').length;
    const now = Date.now();
    const upcomingDeadlines = notices.filter(
      (n) =>
        n.status !== 'cancelled' &&
        n.deadline_at !== null &&
        new Date(n.deadline_at).getTime() > now,
    ).length;

    const rateSamples = notices.filter(
      (n) => n.status === 'published' && n.stats.eligible_count > 0,
    );
    const avgReadRate =
      rateSamples.length > 0
        ? Math.round(
            rateSamples.reduce(
              (acc, n) => acc + (n.stats.read_count / n.stats.eligible_count) * 100,
              0,
            ) / rateSamples.length,
          )
        : 0;

    return { total, published, upcomingDeadlines, avgReadRate };
  }, [notices]);

  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notices.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (typeFilter !== 'all' && n.notice_type !== typeFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        (n.course?.code ?? '').toLowerCase().includes(q) ||
        (n.course?.title ?? '').toLowerCase().includes(q) ||
        n.target_groups.some((g) => g.name.toLowerCase().includes(q))
      );
    });
  }, [notices, search, statusFilter, typeFilter]);

  const filteredRecipients = useMemo(() => {
    const list = statsDetail?.recipients ?? [];
    const q = statsSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (statsTab === 'unread' && r.is_read) return false;
      if (statsTab === 'read' && !r.is_read) return false;
      if (statsTab === 'acknowledged' && !r.is_acknowledged) return false;
      if (!q) return true;
      return (
        (r.name ?? '').toLowerCase().includes(q) ||
        (r.student_id ?? '').toLowerCase().includes(q) ||
        (r.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [statsDetail, statsTab, statsSearch]);

  const openCreateModal = () => {
    setEditingNotice(null);
    setModalError(null);
    setTitle('');
    setBody('');
    setNoticeType('general_notice');
    setPriority('important');
    setCourseId(uniqueCourses[0]?.id ?? '');
    setSelectedGroupIds(groups.length === 1 && groups[0] ? [groups[0].id] : []);
    setPublishedAt('');
    setDeadlineAt('');
    setIsPinned(false);
    setRequiresAck(true);
    setFiles([]);
    setModalOpen(true);
  };

  const openEditModal = (notice: TeacherNoticeRow) => {
    setEditingNotice(notice);
    setModalError(null);
    setTitle(notice.title);
    setBody(notice.body);
    setNoticeType(notice.notice_type);
    setPriority(notice.priority || 'normal');
    setCourseId(notice.course?.id ?? '');
    setSelectedGroupIds(notice.target_groups.map((g) => g.id));
    setPublishedAt(toLocalDateTimeInput(notice.published_at));
    setDeadlineAt(toLocalDateTimeInput(notice.deadline_at));
    setIsPinned(Boolean(notice.is_pinned));
    setRequiresAck(Boolean(notice.requires_acknowledgement));
    setFiles([]);
    setModalOpen(true);
  };

  const toggleGroup = (id: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllGroups = () => {
    if (selectedGroupIds.length === groups.length) {
      setSelectedGroupIds([]);
    } else {
      setSelectedGroupIds(groups.map((g) => g.id));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;

    if (title.trim().length < 3) {
      setModalError('Title must be at least 3 characters.');
      return;
    }
    if (body.trim().length < 3) {
      setModalError('Description / instructions must be at least 3 characters.');
      return;
    }
    if (selectedGroupIds.length === 0) {
      setModalError('Select at least one target group before publishing.');
      return;
    }

    setSaving(true);
    setModalError(null);
    setSuccess(null);

    try {
      if (editingNotice) {
        await apiRequest(`/notices/${editingNotice.id}`, {
          method: 'PATCH',
          token,
          universityId: activeUniversityId,
          body: {
            title: title.trim(),
            body: body.trim(),
            notice_type: noticeType,
            priority,
            course_id: courseId || null,
            target_group_ids: selectedGroupIds,
            published_at: publishedAt ? new Date(publishedAt).toISOString() : null,
            deadline_at: deadlineAt ? new Date(deadlineAt).toISOString() : null,
            is_pinned: isPinned,
            requires_acknowledgement: requiresAck,
          },
        });
        setSuccess(
          'Announcement updated. Affected student Notice Centers, calendars, and deadline reminders have been synced.',
        );
      } else if (files.length > 0) {
        const formData = new FormData();
        formData.append('title', title.trim());
        formData.append('body', body.trim());
        formData.append('notice_type', noticeType);
        formData.append('priority', priority);
        if (courseId) formData.append('course_id', courseId);
        selectedGroupIds.forEach((gid) => formData.append('target_group_ids[]', gid));
        if (publishedAt) formData.append('published_at', new Date(publishedAt).toISOString());
        if (deadlineAt) formData.append('deadline_at', new Date(deadlineAt).toISOString());
        formData.append('is_pinned', isPinned ? '1' : '0');
        formData.append('requires_acknowledgement', requiresAck ? '1' : '0');
        files.forEach((f) => formData.append('attachments[]', f));

        await apiRequest('/notices', {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: formData,
        });
        setSuccess(
          'Announcement with attachments published to target groups and synced to student Notice Centers and calendars.',
        );
      } else {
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
            published_at: publishedAt ? new Date(publishedAt).toISOString() : null,
            deadline_at: deadlineAt ? new Date(deadlineAt).toISOString() : null,
            is_pinned: isPinned,
            requires_acknowledgement: requiresAck,
          },
        });
        setSuccess(
          'Canonical notice published to target groups, synced to student Notice Centers and calendars.',
        );
      }

      setModalOpen(false);
      setEditingNotice(null);
      setFiles([]);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) {
        const firstField = Object.values(err.fields)[0]?.[0];
        setModalError(firstField ?? err.message);
      } else {
        setModalError(err instanceof ApiClientError ? err.message : 'Could not save announcement.');
      }
    } finally {
      setSaving(false);
    }
  };

  const openStats = async (noticeId: string) => {
    if (!token || !activeUniversityId) return;
    setStatsOpen(true);
    setStatsLoading(true);
    setStatsDetail(null);
    setStatsTab('all');
    setStatsSearch('');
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

  const openCancelModal = (notice: TeacherNoticeRow) => {
    setCancelTarget(notice);
    setCancelReason('');
    setCancelError(null);
  };

  const handleCancelNotice = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !cancelTarget) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 3) {
      setCancelError('Please provide a short reason (at least 3 characters) for students.');
      return;
    }
    setCancelling(true);
    setCancelError(null);
    try {
      await apiRequest(`/notices/${cancelTarget.id}/cancel`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { reason: trimmed },
      });
      setCancelTarget(null);
      setCancelReason('');
      setSuccess('Notice cancelled, reminders cleared, and students notified.');
      await load();
    } catch (err) {
      setCancelError(err instanceof ApiClientError ? err.message : 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  const handleDownloadAttachment = async (noticeId: string, att: NoticeAttachmentRow) => {
    if (!token || !activeUniversityId) return;
    try {
      await downloadProtectedFile(
        `/notices/${noticeId}/attachments/${att.file_object_id}`,
        att.original_name ?? 'attachment',
        { token, universityId: activeUniversityId },
      );
    } catch {
      setError('Unable to download protected notice attachment.');
    }
  };

  return (
    <PortalShell portal="teacher">
      <div className="space-y-5">
        <PageHeader
          title="Announcements & Academic Notices"
          subtitle="Publish one canonical announcement to multiple course groups, attach files, edit deadlines, and track live student read coverage."
          actions={
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              New Announcement
            </Button>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {/* KPI Rail */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-[var(--uc-border)] bg-[var(--uc-border)] lg:grid-cols-4 shadow-[var(--uc-shadow-sm)]">
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Total notices</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight">
              {metrics.total}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Active published</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
              {metrics.published}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Upcoming deadlines</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-[var(--uc-brand)]">
              {metrics.upcomingDeadlines}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Avg. student read rate</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight">
              {metrics.avgReadRate}%
            </p>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <Card className="flex flex-col gap-3 p-3.5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All'],
                ['published', 'Published'],
                ['scheduled', 'Scheduled'],
                ['cancelled', 'Cancelled'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  statusFilter === key
                    ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                    : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search announcements..."
                className="h-9 rounded-full pl-8 text-xs"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-full sm:w-44 text-xs"
            >
              <option value="all">All types</option>
              {NOTICE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        {/* Notices List */}
        {loading ? (
          <Card className="p-5">
            <LoadingRows rows={4} />
          </Card>
        ) : filteredNotices.length === 0 ? (
          <Card className="p-10 text-center">
            <Megaphone className="mx-auto mb-2.5 h-7 w-7 text-[var(--uc-text-muted)]" />
            <p className="text-sm font-semibold text-[var(--uc-text)]">
              {notices.length === 0
                ? 'No announcements published yet'
                : 'No announcements match your filters'}
            </p>
            <p className="mt-1 text-xs text-[var(--uc-text-muted)]">
              {notices.length === 0
                ? 'Create your first announcement to broadcast to your course groups and sync student deadlines.'
                : 'Try clearing the search query or switching the status filter.'}
            </p>
            {notices.length === 0 ? (
              <div className="mt-4">
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="h-3.5 w-3.5" />
                  New Announcement
                </Button>
              </div>
            ) : null}
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredNotices.map((n) => {
              const pct =
                n.stats.eligible_count > 0
                  ? Math.min(100, Math.round((n.stats.read_count / n.stats.eligible_count) * 100))
                  : 0;
              const isCancelled = n.status === 'cancelled';

              return (
                <Card
                  key={n.id}
                  className={cn(
                    'p-5 transition-colors',
                    isCancelled && 'opacity-75',
                  )}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      {/* Meta Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {n.is_pinned ? (
                          <Badge tone="brand">
                            <Pin className="h-3 w-3" />
                            Pinned
                          </Badge>
                        ) : null}
                        {n.course ? (
                          <Badge tone="info" className="font-mono-meta">
                            {n.course.code}
                          </Badge>
                        ) : null}
                        <Badge tone="neutral" className="capitalize">
                          {n.notice_type.replace(/_/g, ' ')}
                        </Badge>
                        {n.priority === 'urgent' ? (
                          <Badge tone="danger">Urgent</Badge>
                        ) : n.priority === 'important' ? (
                          <Badge tone="warning">Important</Badge>
                        ) : null}
                        <Badge
                          tone={
                            n.status === 'cancelled'
                              ? 'danger'
                              : n.status === 'scheduled'
                                ? 'warning'
                                : 'success'
                          }
                          className="capitalize"
                        >
                          {n.status}
                        </Badge>
                      </div>

                      {/* Title & Body */}
                      <div>
                        <h2
                          className={cn(
                            'text-[15px] font-semibold text-[var(--uc-text)]',
                            isCancelled && 'line-through text-[var(--uc-text-muted)]',
                          )}
                        >
                          {n.title}
                        </h2>
                        <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[var(--uc-text-secondary)]">
                          {n.body}
                        </p>
                      </div>

                      {/* Cancellation Reason */}
                      {isCancelled && n.cancellation_reason ? (
                        <div className="rounded-xl border border-rose-500/20 bg-rose-500/8 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                          <strong>Cancellation reason:</strong> {n.cancellation_reason}
                        </div>
                      ) : null}

                      {/* Target Groups + Timestamps */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--uc-text-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5" />
                          {n.target_groups.length > 0
                            ? n.target_groups.map((g) => g.name).join(', ')
                            : 'No target groups'}
                        </span>
                        {n.published_at ? (
                          <span className="inline-flex items-center gap-1 font-mono-meta text-[11px]">
                            <Clock className="h-3.5 w-3.5" />
                            Published {formatTimestamp(n.published_at, tz)}
                          </span>
                        ) : null}
                        {n.deadline_at ? (
                          <span className="inline-flex items-center gap-1 font-mono-meta text-[11px] font-medium text-[var(--uc-brand)]">
                            <CalendarClock className="h-3.5 w-3.5" />
                            Due {formatTimestamp(n.deadline_at, tz)}
                          </span>
                        ) : null}
                      </div>

                      {/* Attachments */}
                      {n.attachments && n.attachments.length > 0 ? (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {n.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => void handleDownloadAttachment(n.id, att)}
                              className="inline-flex items-center gap-2 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--uc-text)] hover:border-[var(--uc-brand)] cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5 text-[var(--uc-brand)]" />
                              <span className="max-w-[180px] truncate">
                                {att.original_name ?? 'Attachment'}
                              </span>
                              {att.size_bytes ? (
                                <span className="font-mono-meta text-[10px] text-[var(--uc-text-muted)]">
                                  {formatBytes(att.size_bytes)}
                                </span>
                              ) : null}
                              <Download className="h-3 w-3 text-[var(--uc-text-muted)]" />
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {/* Visual Read Coverage Bar */}
                      <div className="max-w-md pt-1">
                        <div className="mb-1 flex items-center justify-between text-[11.5px] text-[var(--uc-text-muted)]">
                          <span>
                            Read:{' '}
                            <strong className="font-mono-meta text-[var(--uc-text)]">
                              {n.stats.read_count}/{n.stats.eligible_count}
                            </strong>{' '}
                            ({pct}%)
                          </span>
                          <span className="flex items-center gap-3 font-mono-meta text-[11px]">
                            <span>Ack: {n.stats.acknowledged_count}</span>
                            <span>Done: {n.stats.completed_count}</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--uc-surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--uc-brand)] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => void openStats(n.id)}>
                        <BarChart3 className="h-3.5 w-3.5" />
                        Read Stats
                      </Button>
                      {!isCancelled ? (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => openEditModal(n)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => openCancelModal(n)}>
                            <Ban className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* ================================================================
          CREATE / EDIT ANNOUNCEMENT MODAL
          ================================================================ */}
      <Modal
        open={modalOpen}
        title={editingNotice ? 'Edit Announcement' : 'Publish New Announcement'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {modalError ? <ErrorBanner message={modalError} /> : null}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Title
            </label>
            <Input
              required
              minLength={3}
              maxLength={240}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Quiz 2 Syllabus & Room Allocation"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Notice Type
              </label>
              <Select value={noticeType} onChange={(e) => setNoticeType(e.target.value)}>
                {NOTICE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Priority
              </label>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Course (optional)
              </label>
              <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                <option value="">General / All courses</option>
                {uniqueCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Target Groups Picker */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--uc-text-secondary)]">
                Target Groups ({selectedGroupIds.length} selected)
              </label>
              {groups.length > 0 ? (
                <button
                  type="button"
                  onClick={toggleSelectAllGroups}
                  className="text-[11px] font-medium text-[var(--uc-brand)] hover:underline cursor-pointer"
                >
                  {selectedGroupIds.length === groups.length ? 'Clear all' : 'Select all groups'}
                </button>
              ) : null}
            </div>

            {groups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--uc-border-strong)] p-4 text-center text-xs text-[var(--uc-text-muted)]">
                You are not an active member of any academic group yet. Ask your University Admin to
                add you to your course groups.
              </div>
            ) : (
              <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 p-3">
                {groups.map((g) => {
                  const active = selectedGroupIds.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGroup(g.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--uc-brand)] bg-[var(--uc-brand)] text-white'
                          : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                      )}
                    >
                      {active ? <Check className="h-3 w-3" /> : null}
                      <span>{g.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Schedule & Deadline */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Publish Time (optional — leave blank for now)
              </label>
              <Input
                type="datetime-local"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Deadline (optional — syncs to calendars)
              </label>
              <Input
                type="datetime-local"
                value={deadlineAt}
                onChange={(e) => setDeadlineAt(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Description / Instructions
            </label>
            <Textarea
              required
              minLength={3}
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write clear instructions, syllabus details, room number, or submission guidelines..."
            />
          </div>

          {/* Attachments (on create) */}
          {!editingNotice ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Attachments (optional, up to 5 files — PDF, DOCX, PPTX, images, ZIP)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-3.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-bg-subtle)]">
                  <Paperclip className="h-3.5 w-3.5" />
                  Attach files
                  <input
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip"
                    className="hidden"
                    onChange={(e) => {
                      const next = Array.from(e.target.files ?? []).slice(0, 5);
                      setFiles((prev) => [...prev, ...next].slice(0, 5));
                      e.target.value = '';
                    }}
                  />
                </label>
                {files.map((f, idx) => (
                  <Badge key={`${f.name}-${idx}`} tone="brand">
                    <span className="max-w-[160px] truncate">{f.name}</span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs text-[var(--uc-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={requiresAck}
                onChange={(e) => setRequiresAck(e.target.checked)}
                className="h-4 w-4 accent-[var(--uc-brand)]"
              />
              <span>Require explicit student acknowledgement</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--uc-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-4 w-4 accent-[var(--uc-brand)]"
              />
              <span>Pin to top of Notice Center</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--uc-border)] pt-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || groups.length === 0}>
              {saving
                ? editingNotice
                  ? 'Saving changes...'
                  : 'Publishing...'
                : editingNotice
                  ? 'Save Changes'
                  : 'Publish Announcement'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ================================================================
          READ STATISTICS MODAL (With Unread Filter & Search)
          ================================================================ */}
      <Modal
        open={statsOpen}
        title={statsDetail ? `Read Coverage — ${statsDetail.notice.title}` : 'Read Statistics'}
        onClose={() => setStatsOpen(false)}
        maxWidth="max-w-2xl"
      >
        {statsLoading ? (
          <LoadingRows rows={4} />
        ) : statsDetail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-border)] sm:grid-cols-4">
              <div className="bg-[var(--uc-surface)] p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Eligible Students</p>
                <p className="mt-0.5 font-mono-meta text-lg font-semibold">
                  {statsDetail.summary.eligible_count}
                </p>
              </div>
              <div className="bg-[var(--uc-surface)] p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Read Rate</p>
                <p className="mt-0.5 font-mono-meta text-lg font-semibold text-[var(--uc-brand)]">
                  {statsDetail.summary.read_percentage}%
                </p>
              </div>
              <div className="bg-[var(--uc-surface)] p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Acknowledged</p>
                <p className="mt-0.5 font-mono-meta text-lg font-semibold">
                  {statsDetail.summary.acknowledged_count}
                </p>
              </div>
              <div className="bg-[var(--uc-surface)] p-3">
                <p className="text-[11px] text-[var(--uc-text-muted)]">Completed</p>
                <p className="mt-0.5 font-mono-meta text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                  {statsDetail.summary.completed_count}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', `All (${statsDetail.recipients.length})`],
                    ['unread', `Unread (${statsDetail.summary.unread_count})`],
                    ['read', `Read (${statsDetail.summary.read_count})`],
                    ['acknowledged', `Ack (${statsDetail.summary.acknowledged_count})`],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStatsTab(k)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors',
                      statsTab === k
                        ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                        : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)]',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-52">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                <Input
                  value={statsSearch}
                  onChange={(e) => setStatsSearch(e.target.value)}
                  placeholder="Filter student..."
                  className="h-8 rounded-full pl-8 text-xs"
                />
              </div>
            </div>

            {filteredRecipients.length === 0 ? (
              <div className="rounded-2xl bg-[var(--uc-surface-subtle)]/60 p-6 text-center text-xs text-[var(--uc-text-muted)]">
                <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-emerald-500" />
                No students match this filter.
              </div>
            ) : (
              <div className="max-h-72 overflow-x-auto overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-muted)]">
                    <tr>
                      <th className="pb-2 font-medium">Student</th>
                      <th className="pb-2 font-medium">Read</th>
                      <th className="pb-2 font-medium">Acknowledged</th>
                      <th className="pb-2 font-medium">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--uc-border)]">
                    {filteredRecipients.map((r) => (
                      <tr key={r.membership_id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-[var(--uc-text)]">{r.name ?? 'Student'}</p>
                          <p className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                            {r.student_id ?? r.email}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge tone={r.is_read ? 'success' : 'neutral'}>
                            {r.is_read ? 'Read' : 'Unread'}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge tone={r.is_acknowledged ? 'brand' : 'neutral'}>
                            {r.is_acknowledged ? 'Yes' : 'No'}
                          </Badge>
                        </td>
                        <td className="py-2.5">
                          <Badge tone={r.is_completed ? 'success' : 'neutral'}>
                            {r.is_completed ? 'Done' : 'Pending'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* ================================================================
          CANCEL ANNOUNCEMENT MODAL (With Custom Reason for Students)
          ================================================================ */}
      <Modal
        open={cancelTarget !== null}
        title={`Cancel "${cancelTarget?.title ?? ''}"`}
        onClose={() => setCancelTarget(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCancelNotice} className="space-y-4">
          {cancelError ? <ErrorBanner message={cancelError} /> : null}
          <p className="text-xs leading-relaxed text-[var(--uc-text-secondary)]">
            Cancelling marks this notice as cancelled across all students&apos; Academic Notice
            Centers, cancels pending deadline reminders, and sends them the reason below.
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Cancellation Reason
            </label>
            <Textarea
              required
              minLength={3}
              maxLength={500}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Rescheduled to next Tuesday due to campus holiday."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep Notice
            </Button>
            <Button type="submit" variant="danger" disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </form>
      </Modal>
    </PortalShell>
  );
}
