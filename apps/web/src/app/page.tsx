'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  MapPin,
  Megaphone,
  MessageSquare,
  Radio,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  AvatarBadge,
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionHeader,
  Tabs,
  cn,
} from '@/components/ui/Primitives';
import { CountdownBadge } from '@/components/ui/CountdownBadge';
import { apiPaginatedRequest, apiRequest } from '@/lib/api/client';
import type {
  AcademicGroup,
  ConversationSummary,
  NoticeCenterItem,
  PlannerViewResponse,
  RoutineTimetableResponse,
  UserNotificationItem,
} from '@/lib/api/types';
import { formatUtcTimestamp } from '@/lib/time/format';
import { useApp } from '@/providers/AppProviders';

function formatCountdownMins(mins?: number): string {
  if (!mins || mins <= 0) return 'Starting soon';
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `in ${d}d ${h}h`;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${m} min`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function HomeDashboardPage() {
  const { token, user, activeUniversityId, activeMembership, t } = useApp();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [allNotices, setAllNotices] = useState<NoticeCenterItem[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [routine, setRoutine] = useState<RoutineTimetableResponse | null>(null);
  const [todayPlanner, setTodayPlanner] = useState<PlannerViewResponse | null>(null);
  const [announcements, setAnnouncements] = useState<UserNotificationItem[]>([]);
  const [myGroups, setMyGroups] = useState<AcademicGroup[]>([]);
  const [noticeTab, setNoticeTab] = useState<'all' | 'urgent' | 'assignment' | 'quiz'>('all');

  const loadDashboard = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const opts = { token, universityId: activeUniversityId };
    const results = await Promise.allSettled([
      apiPaginatedRequest<NoticeCenterItem>('/notice-center?per_page=25', opts),
      apiPaginatedRequest<ConversationSummary>('/conversations?per_page=8', opts),
      apiRequest<RoutineTimetableResponse>('/routines/student', opts),
      apiRequest<PlannerViewResponse>(
        `/calendar/view?view=daily&timezone=${encodeURIComponent(tz)}`,
        opts,
      ),
      apiPaginatedRequest<UserNotificationItem>(
        '/notifications?category=announcement&per_page=4',
        opts,
      ),
      apiRequest<AcademicGroup[]>('/groups/my', opts),
    ]);

    let failedCount = 0;
    const [noticeRes, convRes, routineRes, planRes, annRes, grpRes] = results;

    if (noticeRes.status === 'fulfilled') setAllNotices(noticeRes.value.data);
    else failedCount++;

    if (convRes.status === 'fulfilled') setConversations(convRes.value.data);
    else failedCount++;

    if (routineRes.status === 'fulfilled') setRoutine(routineRes.value.data);
    else failedCount++;

    if (planRes.status === 'fulfilled') setTodayPlanner(planRes.value.data);
    else failedCount++;

    if (annRes.status === 'fulfilled') setAnnouncements(annRes.value.data);
    else failedCount++;

    if (grpRes.status === 'fulfilled') setMyGroups(grpRes.value.data);
    else failedCount++;

    if (failedCount === results.length) {
      setError('Unable to load workspace data. Verify your membership is approved.');
    }

    setLoading(false);
  }, [token, activeUniversityId, tz]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const urgentNotices = useMemo(
    () =>
      allNotices.filter(
        (n) =>
          !n.user_state.is_completed &&
          ['overdue', 'urgent', 'due_soon'].includes(n.countdown.status),
      ),
    [allNotices],
  );

  const assignmentNotices = useMemo(
    () => allNotices.filter((n) => n.notice_type === 'assignment' && !n.user_state.is_completed),
    [allNotices],
  );

  const quizNotices = useMemo(
    () =>
      allNotices.filter(
        (n) =>
          (n.notice_type === 'quiz' || n.notice_type === 'class_test') &&
          !n.user_state.is_completed,
      ),
    [allNotices],
  );

  const displayedNotices = useMemo(() => {
    if (noticeTab === 'urgent') return urgentNotices;
    if (noticeTab === 'assignment') return assignmentNotices;
    if (noticeTab === 'quiz') return quizNotices;
    return allNotices.filter((n) => !n.user_state.is_completed);
  }, [noticeTab, allNotices, urgentNotices, assignmentNotices, quizNotices]);

  const progressStats = useMemo(() => {
    const total = allNotices.length;
    const completed = allNotices.filter((n) => n.user_state.is_completed).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pct };
  }, [allNotices]);

  const unreadMessagesTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations],
  );

  const getConversationTitle = (conv: ConversationSummary): string => {
    if (conv.type === 'group' && conv.group) return conv.group.name;
    const peer = conv.participants.find((p) => p.membership_id !== activeMembership?.id);
    return peer?.name ?? 'Direct chat';
  };

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(new Date()),
    [tz],
  );

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Quiet Editorial Workspace Header */}
        <PageHeader
          meta={
            <>
              <span>{todayFormatted}</span>
              {activeMembership?.university?.name ? (
                <>
                  <span>·</span>
                  <span>{activeMembership.university.name}</span>
                </>
              ) : null}
              {activeMembership?.student_profile?.student_id ? (
                <span className="font-mono-meta rounded border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--uc-text-secondary)]">
                  {activeMembership.student_profile.student_id}
                </span>
              ) : null}
              {activeMembership?.student_profile?.batch_code ? (
                <span className="font-mono-meta text-[11px]">
                  Batch {activeMembership.student_profile.batch_code}
                </span>
              ) : null}
            </>
          }
          title={user?.name ?? 'Academic Workspace'}
          subtitle="Today's classes, active academic tasks, and unread university conversations."
          actions={
            <>
              <Link
                href="/chats"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium text-[var(--uc-text)] transition-colors hover:bg-[var(--uc-surface-subtle)]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {t.nav.chats}
              </Link>
              <Link
                href="/notices"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--uc-brand)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--uc-brand-hover)]"
              >
                <Megaphone className="h-3.5 w-3.5" />
                {t.nav.notices}
              </Link>
            </>
          }
        />

        {error ? (
          <ErrorBanner message={error} onRetry={() => void loadDashboard()} retryLabel={t.common.retry} />
        ) : null}

        {/* Unified Hairline Metric Strip (Linear-style, zero noisy boxes) */}
        <section className="grid grid-cols-2 divide-y divide-[var(--uc-border)] overflow-hidden rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <Link
            href="/routine"
            className="flex flex-col justify-between p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Today&apos;s classes</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums">
                {routine?.today_classes.length ?? 0}
              </span>
              <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                {routine?.total_classes ?? 0} / wk
              </span>
            </div>
          </Link>

          <Link
            href="/notices?filter=overdue"
            className="flex flex-col justify-between p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Urgent &amp; due soon</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span
                className={cn(
                  'text-2xl font-semibold tabular-nums',
                  urgentNotices.length > 0 && 'text-red-600 dark:text-red-400',
                )}
              >
                {urgentNotices.length}
              </span>
              <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                {assignmentNotices.length} asgn · {quizNotices.length} quiz
              </span>
            </div>
          </Link>

          <Link
            href="/chats"
            className="flex flex-col justify-between p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Unread messages</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span
                className={cn(
                  'text-2xl font-semibold tabular-nums',
                  unreadMessagesTotal > 0 && 'text-[var(--uc-brand)]',
                )}
              >
                {unreadMessagesTotal}
              </span>
              <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                {conversations.length} threads
              </span>
            </div>
          </Link>

          <Link
            href="/planner"
            className="flex flex-col justify-between p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Task completion</span>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums">{progressStats.pct}%</span>
              <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                {progressStats.completed}/{progressStats.total} done
              </span>
            </div>
          </Link>
        </section>

        {/* Main Balanced 8 / 4 Asymmetric Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT PRIMARY COLUMN (8 cols): Academic Schedule + Active Notice Queue */}
          <div className="space-y-6 lg:col-span-8">
            {/* Moment 1: Live Class & Today's Schedule */}
            <section>
              <SectionHeader
                title="Today's academic schedule"
                count={routine?.today_classes.length ?? 0}
                action={
                  <Link
                    href="/routine"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    Full timetable <ArrowRight className="h-3 w-3" />
                  </Link>
                }
              />

              {loading ? (
                <LoadingSkeleton rows={2} />
              ) : (
                <Card className="overflow-hidden">
                  {/* Live Current / Next Class Highlight Strip */}
                  {routine?.current_class || routine?.next_class ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--uc-border)] bg-[var(--uc-brand-soft)]/55 px-4 py-3">
                      {routine.current_class ? (
                        <div className="flex items-center gap-2.5 text-xs">
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                            <Radio className="h-3.5 w-3.5" />
                            In progress
                          </span>
                          <span className="font-mono-meta font-semibold text-[var(--uc-text)]">
                            {routine.current_class.course?.code}
                          </span>
                          <span className="text-[var(--uc-text-secondary)]">
                            Room {routine.current_class.room_number}
                          </span>
                        </div>
                      ) : routine.next_class ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--uc-brand)]">
                            <Clock className="h-3.5 w-3.5" />
                            Next class {formatCountdownMins(routine.next_class.starts_in_minutes)}
                          </span>
                          <span className="font-mono-meta font-semibold text-[var(--uc-text)]">
                            {routine.next_class.course?.code}
                          </span>
                          <span className="text-[var(--uc-text-secondary)]">
                            {cap(routine.next_class.day_of_week)} · {routine.next_class.start_time}–
                            {routine.next_class.end_time} · Room {routine.next_class.room_number}
                          </span>
                        </div>
                      ) : null}

                      {routine.current_class ? (
                        <Badge tone="success">{routine.current_class.remaining_minutes}m left</Badge>
                      ) : routine.next_class ? (
                        <Badge tone="brand">Sec {routine.next_class.section_code}</Badge>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Today's Class Rows + Today's Planner Events */}
                  {(routine?.today_classes.length ?? 0) === 0 &&
                  (todayPlanner?.events.length ?? 0) === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[var(--uc-text-muted)]">
                      No classes or planner deadlines scheduled for today.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--uc-border)]">
                      {(routine?.today_classes ?? []).map((cls) => (
                        <div
                          key={cls.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[var(--uc-surface-subtle)]/40"
                        >
                          <div className="flex items-center gap-3.5">
                            <span className="font-mono-meta w-24 shrink-0 text-[12px] font-medium text-[var(--uc-brand)]">
                              {cls.start_time}–{cls.end_time}
                            </span>
                            <div>
                              <p className="font-medium text-[var(--uc-text)]">
                                <span className="font-mono-meta mr-1.5 text-[var(--uc-text-secondary)]">
                                  {cls.course?.code}
                                </span>
                                {cls.course?.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[var(--uc-text-muted)]">
                                {cls.teacher.name ?? 'Faculty TBA'} · Sec {cls.section_code}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 font-mono-meta text-[11px] text-[var(--uc-text-secondary)]">
                            <MapPin className="h-3 w-3 text-[var(--uc-text-muted)]" />
                            {cls.room_number}
                          </span>
                        </div>
                      ))}

                      {(todayPlanner?.events ?? []).slice(0, 4).map((ev) => (
                        <Link
                          key={ev.id}
                          href="/planner"
                          className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[var(--uc-surface-subtle)]/40"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span className="font-mono-meta w-24 shrink-0 text-[11px] text-[var(--uc-text-muted)]">
                              {ev.event_type.replace(/_/g, ' ')}
                            </span>
                            <span className="truncate font-medium text-[var(--uc-text)]">
                              {ev.title}
                            </span>
                          </div>
                          <Badge tone={ev.is_overdue ? 'danger' : 'info'}>
                            {ev.is_overdue ? 'Overdue' : 'Today'}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </section>

            {/* Academic Task & Notice Queue (Tabbed: All / Urgent / Assignments / Quizzes) */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Tabs
                  active={noticeTab}
                  onChange={setNoticeTab}
                  items={[
                    { key: 'all', label: 'Upcoming', count: allNotices.filter((n) => !n.user_state.is_completed).length },
                    { key: 'urgent', label: 'Urgent', count: urgentNotices.length },
                    { key: 'assignment', label: 'Assignments', count: assignmentNotices.length },
                    { key: 'quiz', label: 'Quizzes', count: quizNotices.length },
                  ]}
                />
                <Link
                  href="/notices"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                >
                  Notice Center <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {loading ? (
                <LoadingSkeleton rows={3} />
              ) : displayedNotices.length === 0 ? (
                <EmptyState
                  icon={<Megaphone className="h-5 w-5" />}
                  title="All clear in this queue"
                  description="No pending academic notices match this filter right now."
                />
              ) : (
                <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                  {displayedNotices.slice(0, 6).map((notice) => (
                    <Link
                      key={notice.id}
                      href={`/notices?highlight=${notice.id}`}
                      className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--uc-surface-subtle)]/45 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'h-2 w-2 shrink-0 rounded-full',
                              notice.countdown.status === 'overdue' ||
                                notice.countdown.status === 'urgent'
                                ? 'bg-red-500'
                                : notice.countdown.status === 'due_soon'
                                  ? 'bg-amber-500'
                                  : 'bg-[var(--uc-brand)]',
                            )}
                          />
                          {notice.course ? (
                            <span className="font-mono-meta text-[11px] font-medium text-[var(--uc-brand)]">
                              {notice.course.code}
                            </span>
                          ) : null}
                          <p className="truncate text-[13px] font-medium text-[var(--uc-text)]">
                            {notice.title}
                          </p>
                        </div>
                        <p className="mt-1 pl-4 text-xs text-[var(--uc-text-muted)]">
                          {notice.notice_type.replace(/_/g, ' ')} · {notice.teacher.name ?? 'Faculty'}
                          {notice.source_groups[0] ? ` · ${notice.source_groups[0].name}` : ''}
                        </p>
                      </div>

                      <div className="shrink-0 pl-4 sm:pl-0">
                        <CountdownBadge
                          deadlineAtUtc={notice.deadline_at}
                          noticeStatus={notice.status}
                          isCompleted={notice.user_state.is_completed}
                          serverNowUtc={notice.countdown.server_now_utc}
                          compact
                        />
                      </div>
                    </Link>
                  ))}
                </Card>
              )}
            </section>
          </div>

          {/* RIGHT SECONDARY COLUMN (4 cols): Progress, Unread Messages, Groups & Announcements */}
          <div className="space-y-6 lg:col-span-4">
            {/* Academic Progress Overview */}
            <section>
              <SectionHeader title="Academic progress" />
              <Card className="p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[var(--uc-text-secondary)]">
                    Completed academic notices
                  </span>
                  <span className="font-mono-meta text-sm font-semibold text-[var(--uc-text)]">
                    {progressStats.pct}%
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--uc-surface-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--uc-brand)] transition-[width] duration-300"
                    style={{ width: `${progressStats.pct}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[var(--uc-text-muted)]">
                  {progressStats.completed} of {progressStats.total} tracked academic tasks completed
                </p>
              </Card>
            </section>

            {/* Unread & Recent Messages */}
            <section>
              <SectionHeader
                title="Messages"
                count={unreadMessagesTotal > 0 ? `${unreadMessagesTotal} unread` : undefined}
                action={
                  <Link
                    href="/chats"
                    className="text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    Open inbox
                  </Link>
                }
              />
              <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                {loading ? (
                  <div className="p-3">
                    <LoadingSkeleton rows={2} />
                  </div>
                ) : conversations.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[var(--uc-text-muted)]">
                    No active conversations yet.
                  </p>
                ) : (
                  conversations.slice(0, 4).map((conv) => {
                    const title = getConversationTitle(conv);
                    const peer =
                      conv.type === 'direct'
                        ? conv.participants.find((p) => p.membership_id !== activeMembership?.id)
                        : null;
                    return (
                      <Link
                        key={conv.conversation_id}
                        href={`/chats?conversation=${conv.conversation_id}`}
                        className="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
                      >
                        <div className="relative shrink-0">
                          <AvatarBadge name={title} size="sm" />
                          {peer?.presence?.is_online ? (
                            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--uc-surface)]" />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[var(--uc-text)]">
                            {title}
                          </p>
                          <p className="truncate text-[11px] text-[var(--uc-text-muted)]">
                            {conv.last_message?.body || 'No messages yet'}
                          </p>
                        </div>
                        {conv.unread_count > 0 ? (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--uc-brand)] px-1.5 font-mono-meta text-[10px] font-semibold text-white">
                            {conv.unread_count}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })
                )}
              </Card>
            </section>

            {/* Quick Academic Groups */}
            <section>
              <SectionHeader
                title="My groups"
                count={myGroups.length}
                action={
                  <Link
                    href="/groups"
                    className="text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    Browse
                  </Link>
                }
              />
              <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                {myGroups.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[var(--uc-text-muted)]">
                    Join your course and department groups to receive academic notices.
                  </p>
                ) : (
                  myGroups.slice(0, 4).map((g) => (
                    <Link
                      key={g.id}
                      href={g.conversation ? `/chats?conversation=${g.conversation.id}` : '/groups'}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Users className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                        <span className="truncate font-medium text-[var(--uc-text)]">{g.name}</span>
                      </div>
                      <span className="font-mono-meta shrink-0 text-[11px] text-[var(--uc-text-muted)]">
                        {g.member_count}
                      </span>
                    </Link>
                  ))
                )}
              </Card>
            </section>

            {/* University Announcements */}
            {announcements.length > 0 ? (
              <section>
                <SectionHeader title="Announcements" />
                <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                  {announcements.slice(0, 3).map((ann) => (
                    <div key={ann.id} className="px-3.5 py-3 text-xs">
                      <p className="font-medium text-[var(--uc-text)]">{ann.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--uc-text-secondary)]">
                        {ann.body}
                      </p>
                      <p className="mt-1 font-mono-meta text-[10px] text-[var(--uc-text-muted)]">
                        {formatUtcTimestamp(ann.created_at, tz)}
                      </p>
                    </div>
                  ))}
                </Card>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
