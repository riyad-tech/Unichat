'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Bookmark,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Megaphone,
  Paperclip,
  Pin,
  Search,
  ThumbsUp,
  User,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  cn,
} from '@/components/ui/Primitives';
import { CountdownBadge } from '@/components/ui/CountdownBadge';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  downloadProtectedFile,
} from '@/lib/api/client';
import type { NoticeCenterItem } from '@/lib/api/types';
import { formatUtcTimestamp } from '@/lib/time/format';
import { useApp } from '@/providers/AppProviders';

const NOTICE_FILTERS = [
  'all',
  'unread',
  'upcoming',
  'overdue',
  'quiz',
  'assignment',
  'presentation',
  'class_test',
  'exam',
  'lab_task',
  'general',
  'completed',
  'saved',
] as const;

type NoticeFilterKey = (typeof NOTICE_FILTERS)[number];

function NoticeCenterContent() {
  const searchParams = useSearchParams();
  const initialFilter = (searchParams.get('filter') as NoticeFilterKey | null) ?? 'all';
  const { token, user, activeUniversityId, t } = useApp();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [filter, setFilter] = useState<NoticeFilterKey>(
    NOTICE_FILTERS.includes(initialFilter) ? initialFilter : 'all',
  );
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [notices, setNotices] = useState<NoticeCenterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<NoticeCenterItem | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(id);
  }, [search]);

  const loadNotices = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        filter,
        per_page: '40',
      });
      if (debouncedSearch) {
        qs.set('search', debouncedSearch);
      }
      const res = await apiPaginatedRequest<NoticeCenterItem>(`/notice-center?${qs.toString()}`, {
        token,
        universityId: activeUniversityId,
      });
      setNotices(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load academic notices.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, filter, debouncedSearch]);

  useEffect(() => {
    void loadNotices();
  }, [loadNotices]);

  const mutateNoticeState = async (
    notice: NoticeCenterItem,
    action: 'read' | 'save' | 'acknowledge' | 'complete',
  ) => {
    if (!token || !activeUniversityId) return;
    setMutatingId(`${notice.id}:${action}`);
    try {
      const res = await apiRequest<{
        is_read: boolean;
        read_at: string | null;
        is_saved: boolean;
        saved_at: string | null;
        is_acknowledged: boolean;
        acknowledged_at: string | null;
        is_completed: boolean;
        completed_at: string | null;
        countdown: NoticeCenterItem['countdown'];
      }>(`/notice-center/${notice.id}/${action}`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
      });

      const applyUpdate = (item: NoticeCenterItem): NoticeCenterItem =>
        item.id === notice.id
          ? {
              ...item,
              countdown: res.data.countdown ?? item.countdown,
              user_state: {
                is_read: res.data.is_read,
                read_at: res.data.read_at,
                is_saved: res.data.is_saved,
                saved_at: res.data.saved_at,
                is_acknowledged: res.data.is_acknowledged,
                acknowledged_at: res.data.acknowledged_at,
                is_completed: res.data.is_completed,
                completed_at: res.data.completed_at,
              },
            }
          : item;

      setNotices((prev) => prev.map(applyUpdate));
      setSelectedNotice((prev) => (prev ? applyUpdate(prev) : null));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update notice status.');
    } finally {
      setMutatingId(null);
    }
  };

  const openNoticeDetails = (notice: NoticeCenterItem) => {
    setSelectedNotice(notice);
    if (!notice.user_state.is_read) {
      void mutateNoticeState(notice, 'read');
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t.notices.title}</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">{t.notices.subtitle}</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--uc-text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.notices.searchPlaceholder}
              className="pl-9"
            />
          </div>
        </div>

        {/* 13 Smart Category & State Filters */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {NOTICE_FILTERS.map((key) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--uc-brand)] bg-[var(--uc-brand)] text-white'
                    : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)]',
                )}
              >
                {t.notices.filters[key]}
              </button>
            );
          })}
        </div>

        {error ? (
          <ErrorBanner
            message={error}
            onRetry={() => void loadNotices()}
            retryLabel={t.common.retry}
          />
        ) : null}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : notices.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title={t.common.noResults}
            description="Notices published to any of your joined course, section, or department groups appear here automatically."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {notices.map((notice) => {
              const unread = !notice.user_state.is_read;
              return (
                <Card
                  key={notice.id}
                  className={cn(
                    'flex flex-col justify-between p-5 transition-colors hover:border-[var(--uc-brand)]',
                    unread && 'border-l-4 border-l-[var(--uc-brand)]',
                  )}
                >
                  <div>
                    {/* Top badges & Live Countdown */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {unread ? (
                          <span
                            title="Unread"
                            className="h-2 w-2 rounded-full bg-[var(--uc-brand)]"
                          />
                        ) : null}
                        {notice.is_pinned ? (
                          <Badge tone="brand">
                            <Pin className="h-3 w-3" />
                            Pinned
                          </Badge>
                        ) : null}
                        {notice.course ? (
                          <Badge tone="brand">{notice.course.code}</Badge>
                        ) : null}
                        <Badge tone="neutral" className="capitalize">
                          {notice.notice_type.replace(/_/g, ' ')}
                        </Badge>
                        {notice.priority === 'urgent' || notice.priority === 'high' ? (
                          <Badge tone="danger" className="capitalize">
                            {notice.priority}
                          </Badge>
                        ) : null}
                      </div>

                      <CountdownBadge
                        deadlineAtUtc={notice.deadline_at}
                        noticeStatus={notice.status}
                        isCompleted={notice.user_state.is_completed}
                        serverNowUtc={notice.countdown.server_now_utc}
                        displayTimezone={tz}
                      />
                    </div>

                    {/* Title & Body */}
                    <button
                      type="button"
                      onClick={() => openNoticeDetails(notice)}
                      className="mt-3 block w-full text-left cursor-pointer"
                    >
                      <h2 className="text-base font-semibold text-[var(--uc-text)] hover:text-[var(--uc-brand)]">
                        {notice.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--uc-text-secondary)]">
                        {notice.body}
                      </p>
                    </button>

                    {/* Metadata */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--uc-text-muted)]">
                      {notice.teacher?.name ? (
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3 w-3" />
                          {notice.teacher.name}
                        </span>
                      ) : null}
                      {notice.source_groups.length > 0 ? (
                        <span>
                          {t.notices.sourceGroup}:{' '}
                          <strong className="font-medium text-[var(--uc-text-secondary)]">
                            {notice.source_groups.map((g) => g.name).join(', ')}
                          </strong>
                        </span>
                      ) : null}
                      {notice.deadline_at ? (
                        <span>
                          {t.notices.deadline}: {formatUtcTimestamp(notice.deadline_at, tz)}
                        </span>
                      ) : null}
                      {notice.attachments.length > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3" />
                          {notice.attachments.length}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Interactive Action Footer */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--uc-border)] pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant={notice.user_state.is_completed ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={mutatingId === `${notice.id}:complete`}
                        onClick={() => void mutateNoticeState(notice, 'complete')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {notice.user_state.is_completed
                          ? t.notices.completed
                          : t.notices.markComplete}
                      </Button>

                      <Button
                        variant={notice.user_state.is_saved ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={mutatingId === `${notice.id}:save`}
                        onClick={() => void mutateNoticeState(notice, 'save')}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        {notice.user_state.is_saved ? t.notices.saved : t.notices.saveNotice}
                      </Button>

                      {notice.requires_acknowledgement ? (
                        <Button
                          variant={notice.user_state.is_acknowledged ? 'primary' : 'secondary'}
                          size="sm"
                          disabled={
                            notice.user_state.is_acknowledged ||
                            mutatingId === `${notice.id}:acknowledge`
                          }
                          onClick={() => void mutateNoticeState(notice, 'acknowledge')}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          {notice.user_state.is_acknowledged
                            ? t.notices.acknowledged
                            : t.notices.acknowledge}
                        </Button>
                      ) : null}
                    </div>

                    <Button variant="ghost" size="sm" onClick={() => openNoticeDetails(notice)}>
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Notice Detail Modal */}
      <Modal
        open={selectedNotice !== null}
        title={selectedNotice?.title ?? ''}
        onClose={() => setSelectedNotice(null)}
        maxWidth="max-w-2xl"
      >
        {selectedNotice ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {selectedNotice.course ? (
                  <Badge tone="brand">
                    {selectedNotice.course.code} — {selectedNotice.course.title}
                  </Badge>
                ) : null}
                <Badge tone="neutral" className="capitalize">
                  {selectedNotice.notice_type.replace(/_/g, ' ')}
                </Badge>
              </div>
              <CountdownBadge
                deadlineAtUtc={selectedNotice.deadline_at}
                noticeStatus={selectedNotice.status}
                isCompleted={selectedNotice.user_state.is_completed}
                serverNowUtc={selectedNotice.countdown.server_now_utc}
                displayTimezone={tz}
              />
            </div>

            {selectedNotice.status === 'cancelled' && selectedNotice.cancellation_reason ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <strong>Cancelled:</strong> {selectedNotice.cancellation_reason}
              </div>
            ) : null}

            <div className="whitespace-pre-wrap rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/40 p-4 text-sm leading-relaxed text-[var(--uc-text)]">
              {selectedNotice.body}
            </div>

            <div className="grid gap-2 text-xs text-[var(--uc-text-secondary)] sm:grid-cols-2">
              <p>
                <strong>Teacher:</strong> {selectedNotice.teacher?.name ?? 'Faculty'}
              </p>
              <p>
                <strong>{t.notices.sourceGroup}:</strong>{' '}
                {selectedNotice.source_groups.map((g) => g.name).join(', ') || 'University'}
              </p>
              {selectedNotice.published_at ? (
                <p>
                  <strong>{t.notices.published}:</strong>{' '}
                  {formatUtcTimestamp(selectedNotice.published_at, tz)}
                </p>
              ) : null}
              {selectedNotice.deadline_at ? (
                <p>
                  <strong>{t.notices.deadline}:</strong>{' '}
                  {formatUtcTimestamp(selectedNotice.deadline_at, tz)}
                </p>
              ) : null}
            </div>

            {selectedNotice.attachments.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--uc-text)]">
                  {t.notices.attachments}
                </p>
                <div className="space-y-1.5">
                  {selectedNotice.attachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => {
                        if (!token || !activeUniversityId) return;
                        void downloadProtectedFile(
                          `/notices/${selectedNotice.id}/attachments/${att.file_object_id}`,
                          att.original_name ?? 'notice-attachment',
                          { token, universityId: activeUniversityId },
                        ).catch(() => setError('Unable to download protected notice attachment.'));
                      }}
                      className="flex w-full items-center gap-2 rounded-xl border border-[var(--uc-border)] px-3 py-2 text-left text-xs hover:border-[var(--uc-brand)] cursor-pointer"
                    >
                      <FileText className="h-4 w-4 text-[var(--uc-brand)]" />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {att.original_name ?? 'Attachment'}
                      </span>
                      <Download className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}

export default function NoticesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading notice center...</div>}>
      <NoticeCenterContent />
    </Suspense>
  );
}
