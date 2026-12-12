'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  Clock,
  Megaphone,
  MessageSquare,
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
} from '@/components/ui/Primitives';
import { CountdownBadge } from '@/components/ui/CountdownBadge';
import { apiPaginatedRequest, apiRequest } from '@/lib/api/client';
import type {
  AcademicGroup,
  ConversationSummary,
  NoticeCenterItem,
  PlannerViewResponse,
  UserNotificationItem,
} from '@/lib/api/types';
import { formatUtcTimestamp } from '@/lib/time/format';
import { useApp } from '@/providers/AppProviders';

export default function HomeDashboardPage() {
  const { token, user, activeUniversityId, activeMembership, t } = useApp();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [upcomingNotices, setUpcomingNotices] = useState<NoticeCenterItem[]>([]);
  const [overdueNotices, setOverdueNotices] = useState<NoticeCenterItem[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [todayPlanner, setTodayPlanner] = useState<PlannerViewResponse | null>(null);
  const [announcements, setAnnouncements] = useState<UserNotificationItem[]>([]);
  const [myGroups, setMyGroups] = useState<AcademicGroup[]>([]);

  const loadDashboard = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const opts = { token, universityId: activeUniversityId };
    const results = await Promise.allSettled([
      apiPaginatedRequest<NoticeCenterItem>('/notice-center?filter=upcoming&per_page=8', opts),
      apiPaginatedRequest<NoticeCenterItem>('/notice-center?filter=overdue&per_page=5', opts),
      apiPaginatedRequest<ConversationSummary>('/conversations?per_page=8', opts),
      apiRequest<PlannerViewResponse>(
        `/calendar/view?view=daily&timezone=${encodeURIComponent(tz)}`,
        opts,
      ),
      apiPaginatedRequest<UserNotificationItem>('/notifications?category=announcement&per_page=5', opts),
      apiRequest<AcademicGroup[]>('/groups/my', opts),
    ]);

    let failedCount = 0;
    const [upRes, ovRes, convRes, planRes, annRes, grpRes] = results;

    if (upRes.status === 'fulfilled') setUpcomingNotices(upRes.value.data);
    else failedCount++;

    if (ovRes.status === 'fulfilled') setOverdueNotices(ovRes.value.data);
    else failedCount++;

    if (convRes.status === 'fulfilled') setConversations(convRes.value.data);
    else failedCount++;

    if (planRes.status === 'fulfilled') setTodayPlanner(planRes.value.data);
    else failedCount++;

    if (annRes.status === 'fulfilled') setAnnouncements(annRes.value.data);
    else failedCount++;

    if (grpRes.status === 'fulfilled') setMyGroups(grpRes.value.data);
    else failedCount++;

    if (failedCount === results.length) {
      setError('Unable to load dashboard data. Verify your membership is approved and API is running.');
    }

    setLoading(false);
  }, [token, activeUniversityId, tz]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t.home.greetingMorning;
    if (hour < 17) return t.home.greetingAfternoon;
    return t.home.greetingEvening;
  }, [t]);

  const urgentNotices = useMemo(() => {
    const urgentUpcoming = upcomingNotices.filter(
      (n) => n.countdown.status === 'urgent' || n.countdown.status === 'due_soon',
    );
    const merged = [...overdueNotices, ...urgentUpcoming];
    const seen = new Set<string>();
    return merged.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [upcomingNotices, overdueNotices]);

  const unreadMessagesTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations],
  );

  const todayEvents = todayPlanner?.events ?? [];

  const getConversationTitle = (conv: ConversationSummary): string => {
    if (conv.type === 'group' && conv.group) return conv.group.name;
    const peer = conv.participants.find((p) => p.membership_id !== activeMembership?.id);
    return peer?.name ?? 'Direct Chat';
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Student Greeting & Academic Context Header */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--uc-text-muted)]">
              {activeMembership?.university?.name ?? t.appName}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--uc-text)]">
              {greeting}, {user?.name?.split(' ')[0] ?? 'Student'}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--uc-text-secondary)]">
              {activeMembership?.student_profile?.student_id ? (
                <Badge tone="brand">ID: {activeMembership.student_profile.student_id}</Badge>
              ) : null}
              {activeMembership?.student_profile?.batch_code ? (
                <Badge tone="neutral">Batch {activeMembership.student_profile.batch_code}</Badge>
              ) : null}
              {activeMembership?.role ? (
                <Badge tone="success" className="capitalize">
                  {activeMembership.role.replace(/_/g, ' ')}
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/notices"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--uc-brand)] px-3.5 text-xs font-medium text-white hover:bg-[var(--uc-brand-hover)]"
            >
              <Megaphone className="h-3.5 w-3.5" />
              {t.nav.notices}
            </Link>
            <Link
              href="/chats"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {t.nav.chats}
            </Link>
          </div>
        </section>

        {error ? (
          <ErrorBanner message={error} onRetry={() => void loadDashboard()} retryLabel={t.common.retry} />
        ) : null}

        {/* KPI Metric Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Link href="/notices?filter=upcoming">
            <Card className="p-4 transition-colors hover:border-[var(--uc-brand)]">
              <div className="flex items-center justify-between text-[var(--uc-text-muted)]">
                <span className="text-xs font-medium">{t.home.upcomingDeadlines}</span>
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{upcomingNotices.length}</p>
            </Card>
          </Link>

          <Link href="/notices?filter=overdue">
            <Card className="p-4 transition-colors hover:border-red-500">
              <div className="flex items-center justify-between text-[var(--uc-text-muted)]">
                <span className="text-xs font-medium">{t.home.urgentNotices}</span>
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{urgentNotices.length}</p>
            </Card>
          </Link>

          <Link href="/chats">
            <Card className="p-4 transition-colors hover:border-[var(--uc-brand)]">
              <div className="flex items-center justify-between text-[var(--uc-text-muted)]">
                <span className="text-xs font-medium">{t.home.unreadMessages}</span>
                <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{unreadMessagesTotal}</p>
            </Card>
          </Link>

          <Link href="/planner">
            <Card className="p-4 transition-colors hover:border-[var(--uc-brand)]">
              <div className="flex items-center justify-between text-[var(--uc-text-muted)]">
                <span className="text-xs font-medium">{t.home.todaysEvents}</span>
                <CalendarClock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{todayEvents.length}</p>
            </Card>
          </Link>
        </section>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Primary Left Column */}
            <div className="space-y-6 lg:col-span-8">
              {/* Urgent Notices */}
              {urgentNotices.length > 0 ? (
                <Card className="border-amber-200 p-5 dark:border-amber-900/60">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      {t.home.urgentNotices}
                    </h2>
                    <Link
                      href="/notices"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                    >
                      {t.home.viewAll}
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                  <div className="space-y-2.5">
                    {urgentNotices.slice(0, 4).map((notice) => (
                      <Link
                        key={notice.id}
                        href="/notices"
                        className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 p-3.5 transition-colors hover:border-[var(--uc-brand)] sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {notice.course ? (
                              <Badge tone="brand">{notice.course.code}</Badge>
                            ) : null}
                            <Badge tone="neutral" className="capitalize">
                              {notice.notice_type.replace(/_/g, ' ')}
                            </Badge>
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold">{notice.title}</p>
                        </div>
                        <CountdownBadge
                          deadlineAtUtc={notice.deadline_at}
                          noticeStatus={notice.status}
                          isCompleted={notice.user_state.is_completed}
                          serverNowUtc={notice.countdown.server_now_utc}
                          displayTimezone={tz}
                        />
                      </Link>
                    ))}
                  </div>
                </Card>
              ) : null}

              {/* Upcoming Deadlines */}
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{t.home.upcomingDeadlines}</h2>
                  <Link
                    href="/notices"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    {t.home.viewAll}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                {upcomingNotices.length === 0 ? (
                  <EmptyState icon={<Clock className="h-5 w-5" />} title={t.home.noDeadlines} />
                ) : (
                  <div className="divide-y divide-[var(--uc-border)]">
                    {upcomingNotices.slice(0, 5).map((notice) => (
                      <div
                        key={notice.id}
                        className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {notice.course ? (
                              <Badge tone="brand">{notice.course.code}</Badge>
                            ) : null}
                            <span className="text-xs text-[var(--uc-text-muted)]">
                              {notice.source_groups.map((g) => g.name).join(', ')}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-sm font-medium">{notice.title}</p>
                          {notice.deadline_at ? (
                            <p className="text-xs text-[var(--uc-text-muted)]">
                              {t.notices.deadline}: {formatUtcTimestamp(notice.deadline_at, tz)}
                            </p>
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
                    ))}
                  </div>
                )}
              </Card>

              {/* Today's Events */}
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{t.home.todaysEvents}</h2>
                  <Link
                    href="/planner"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    {t.home.viewAll}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                {todayEvents.length === 0 ? (
                  <EmptyState
                    icon={<CalendarClock className="h-5 w-5" />}
                    title={t.home.noEventsToday}
                  />
                ) : (
                  <div className="space-y-2.5">
                    {todayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--uc-border)] p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Badge tone={ev.source_kind === 'personal' ? 'info' : 'brand'}>
                              {ev.event_type.replace(/_/g, ' ')}
                            </Badge>
                            {ev.has_conflict ? <Badge tone="danger">Conflict</Badge> : null}
                          </div>
                          <p className="mt-1 text-sm font-medium">{ev.title}</p>
                          <p className="text-xs text-[var(--uc-text-muted)]">
                            {ev.starts_at_display}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </p>
                        </div>
                        <CountdownBadge
                          deadlineAtUtc={ev.ends_at_utc ?? ev.starts_at_utc}
                          isCompleted={ev.is_completed}
                          serverNowUtc={ev.countdown.server_now_utc}
                          displayTimezone={tz}
                          compact
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Secondary Right Column */}
            <div className="space-y-6 lg:col-span-4">
              {/* Unread / Recent Messages */}
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{t.home.unreadMessages}</h2>
                  <Link
                    href="/chats"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    {t.home.viewAll}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                {conversations.length === 0 ? (
                  <EmptyState
                    icon={<MessageSquare className="h-5 w-5" />}
                    title={t.chats.noConversations}
                  />
                ) : (
                  <div className="space-y-2">
                    {conversations.slice(0, 5).map((conv) => {
                      const title = getConversationTitle(conv);
                      return (
                        <Link
                          key={conv.conversation_id}
                          href={`/chats?conversation=${conv.conversation_id}`}
                          className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[var(--uc-surface-subtle)]"
                        >
                          <AvatarBadge name={title} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">{title}</p>
                            <p className="truncate text-xs text-[var(--uc-text-muted)]">
                              {conv.last_message?.body || conv.last_message?.message_type || '...'}
                            </p>
                          </div>
                          {conv.unread_count > 0 ? (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--uc-brand)] px-1.5 text-[11px] font-semibold text-white tabular-nums">
                              {conv.unread_count}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Recent Announcements */}
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                    <BellRing className="h-4 w-4 text-[var(--uc-brand)]" />
                    {t.home.recentAnnouncements}
                  </h2>
                </div>
                {announcements.length === 0 ? (
                  <EmptyState
                    icon={<BellRing className="h-5 w-5" />}
                    title={t.home.noAnnouncements}
                  />
                ) : (
                  <div className="space-y-3">
                    {announcements.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/40 p-3"
                      >
                        <p className="text-xs font-semibold">{item.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--uc-text-secondary)]">
                          {item.body}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[var(--uc-text-muted)]">
                          {formatUtcTimestamp(item.created_at, tz)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Quick Group Access */}
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{t.home.quickGroups}</h2>
                  <Link
                    href="/groups"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                  >
                    {t.home.viewAll}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                {myGroups.length === 0 ? (
                  <EmptyState icon={<Users className="h-5 w-5" />} title={t.home.noGroupsYet} />
                ) : (
                  <div className="space-y-2">
                    {myGroups.slice(0, 6).map((group) => (
                      <Link
                        key={group.id}
                        href={
                          group.conversation?.id
                            ? `/chats?conversation=${group.conversation.id}`
                            : '/groups'
                        }
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--uc-border)] px-3 py-2.5 text-xs transition-colors hover:border-[var(--uc-brand)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{group.name}</p>
                          <p className="truncate text-[11px] text-[var(--uc-text-muted)]">
                            {group.course_offering?.course?.code ?? group.department?.code ?? group.type} ·{' '}
                            {group.member_count} {t.groups.members}
                          </p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
