'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Clock,
  Coffee,
  Download,
  GraduationCap,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MapPin,
  Printer,
  Radio,
  Search,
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
  PageHeader,
  cn,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import type { RoutineEntryItem, RoutineTimetableResponse } from '@/lib/api/types';
import { useApp } from '@/providers/AppProviders';

const ORDERED_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

type ViewMode = 'weekly' | 'daily' | 'list';

function formatDayLabel(day: string): string {
  return day.charAt(0).toUpperCase() + day.slice(1);
}

function formatDurationCountdown(minutes: number | undefined): string {
  if (minutes === undefined || minutes <= 0) return 'Starting soon';
  const days = Math.floor(minutes / (24 * 60));
  const remAfterDays = minutes % (24 * 60);
  const hours = Math.floor(remAfterDays / 60);
  const mins = remAfterDays % 60;
  if (days > 0) return `In ${days}d ${hours}h`;
  if (hours > 0) return `In ${hours}h ${mins}m`;
  return `In ${mins} min`;
}

function entryTypeTone(type: string): 'brand' | 'info' | 'warning' | 'success' {
  switch (type) {
    case 'lab':
      return 'success';
    case 'tutorial':
      return 'warning';
    case 'seminar':
      return 'info';
    default:
      return 'brand';
  }
}

export default function StudentRoutinePage() {
  const { token, activeUniversityId, user, activeMembership } = useApp();
  const [data, setData] = useState<RoutineTimetableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<ViewMode>('weekly');
  const [selectedDay, setSelectedDay] = useState<string>('sunday');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const loadRoutine = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<RoutineTimetableResponse>('/routines/student', {
        token,
        universityId: activeUniversityId,
      });
      setData(res.data);
      if (res.data.today_day) {
        setSelectedDay(res.data.today_day);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load academic routine.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void loadRoutine();
  }, [loadRoutine]);

  const filterEntry = useCallback(
    (entry: RoutineEntryItem): boolean => {
      if (typeFilter !== 'all' && entry.entry_type !== typeFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        (entry.course?.code ?? '').toLowerCase().includes(q) ||
        (entry.course?.title ?? '').toLowerCase().includes(q) ||
        (entry.teacher.name ?? '').toLowerCase().includes(q) ||
        entry.room_number.toLowerCase().includes(q) ||
        (entry.building ?? '').toLowerCase().includes(q) ||
        entry.section_code.toLowerCase().includes(q)
      );
    },
    [search, typeFilter],
  );

  const filteredEntries = useMemo(
    () => (data?.entries ?? []).filter(filterEntry),
    [data, filterEntry],
  );

  const filteredByDay = useMemo(() => {
    const map: Record<string, RoutineEntryItem[]> = {};
    for (const day of ORDERED_DAYS) {
      map[day] = (data?.weekly_grid?.[day] ?? []).filter(filterEntry);
    }
    return map;
  }, [data, filterEntry]);

  const handleDownloadPng = () => {
    if (!data) return;
    const activeDays = ORDERED_DAYS.filter((d) => (filteredByDay[d]?.length ?? 0) > 0);
    const daysToDraw = activeDays.length > 0 ? activeDays : ORDERED_DAYS.slice(0, 5);
    const width = 1240;
    const rowHeight = 84;
    const totalRows = daysToDraw.reduce((sum, d) => sum + Math.max(1, filteredByDay[d]?.length ?? 0) + 1, 0);
    const height = Math.max(460, 140 + totalRows * rowHeight);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#2557D6';
    ctx.fillRect(0, 0, width, 96);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('UniChat — Academic Class Routine', 40, 46);
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#DBEAFE';
    ctx.fillText(
      `${activeMembership?.university?.name ?? 'University'} · ${user?.name ?? 'Student'} · Timezone: ${data.display_timezone}`,
      40,
      74,
    );

    let y = 128;
    for (const day of daysToDraw) {
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatDayLabel(day).toUpperCase(), 40, y);
      y += 14;

      const list = filteredByDay[day] ?? [];
      if (list.length === 0) {
        ctx.fillStyle = '#64748B';
        ctx.font = '14px system-ui, -apple-system, sans-serif';
        ctx.fillText('No classes scheduled', 48, y + 24);
        y += 52;
      } else {
        for (const cls of list) {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 1;
          ctx.fillRect(40, y, width - 80, 62);
          ctx.strokeRect(40, y, width - 80, 62);

          ctx.fillStyle = '#2563EB';
          ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
          ctx.fillText(`${cls.start_time} – ${cls.end_time}`, 58, y + 28);

          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
          ctx.fillText(
            `${cls.course?.code ?? 'Course'} — ${cls.course?.title ?? ''} (Sec ${cls.section_code})`,
            210,
            y + 28,
          );

          ctx.fillStyle = '#475569';
          ctx.font = '13px system-ui, -apple-system, sans-serif';
          ctx.fillText(
            `Teacher: ${cls.teacher.name ?? 'TBA'}   |   Room: ${cls.room_number}${cls.building ? ` (${cls.building})` : ''}   |   ${cls.entry_type.toUpperCase()}`,
            210,
            y + 49,
          );

          y += 74;
        }
      }
      y += 16;
    }

    const link = document.createElement('a');
    link.download = `unichat-routine-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header + Export Controls */}
        <PageHeader
          title="Academic Class Routine"
          subtitle={`Your weekly and daily class timetable with live class tracking, breaks, and room locations${data ? ` · ${data.display_timezone}` : ''}.`}
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!data || data.total_classes === 0}
                onClick={handleDownloadPng}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Download PNG
              </Button>
            </div>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void loadRoutine()} /> : null}

        {/* Live Current & Next Class Status Rail */}
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : data ? (
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[var(--uc-radius-lg)] border border-[var(--uc-border)] bg-[var(--uc-border)] md:grid-cols-3">
            <div className="bg-[var(--uc-surface)] p-4">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-medium text-[var(--uc-text-muted)]">
                  Today ({formatDayLabel(data.today_day)})
                </p>
                <Badge tone="brand" className="font-mono-meta">
                  {data.current_time_local}
                </Badge>
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                {data.today_classes.length}{' '}
                <span className="text-[13px] font-normal text-[var(--uc-text-secondary)]">
                  {data.today_classes.length === 1 ? 'class scheduled' : 'classes scheduled'}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[var(--uc-text-muted)]">
                Total weekly sessions: {data.total_classes}
              </p>
            </div>

            <div
              className={cn(
                'bg-[var(--uc-surface)] p-4',
                data.current_class && 'bg-emerald-50/40 dark:bg-emerald-950/20',
              )}
            >
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                  <Radio className="h-3.5 w-3.5" />
                  Current class
                </p>
                {data.current_class ? (
                  <Badge tone="success" className="font-mono-meta">
                    {data.current_class.remaining_minutes}m left
                  </Badge>
                ) : null}
              </div>
              {data.current_class ? (
                <div className="mt-2">
                  <p className="text-[13.5px] font-semibold">
                    <span className="font-mono-meta text-[var(--uc-brand)]">
                      {data.current_class.course?.code}
                    </span>{' '}
                    · {data.current_class.course?.title}
                  </p>
                  <p className="mt-1 font-mono-meta text-[11.5px] text-[var(--uc-text-secondary)]">
                    {data.current_class.start_time}–{data.current_class.end_time} · Room{' '}
                    {data.current_class.room_number}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-[12px] text-[var(--uc-text-muted)]">
                  No class in progress right now.
                </p>
              )}
            </div>

            <div className="bg-[var(--uc-surface)] p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--uc-brand)]">
                  <Clock className="h-3.5 w-3.5" />
                  Next upcoming class
                </p>
                {data.next_class ? (
                  <Badge tone="info" className="font-mono-meta">
                    {formatDurationCountdown(data.next_class.starts_in_minutes)}
                  </Badge>
                ) : null}
              </div>
              {data.next_class ? (
                <div className="mt-2">
                  <p className="text-[13.5px] font-semibold">
                    <span className="font-mono-meta text-[var(--uc-brand)]">
                      {data.next_class.course?.code}
                    </span>{' '}
                    · {data.next_class.course?.title}
                  </p>
                  <p className="mt-1 font-mono-meta text-[11.5px] text-[var(--uc-text-secondary)]">
                    {formatDayLabel(data.next_class.day_of_week)} · {data.next_class.start_time}–
                    {data.next_class.end_time} · Room {data.next_class.room_number}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-[12px] text-[var(--uc-text-muted)]">
                  No upcoming classes found for your enrolled courses.
                </p>
              )}
            </div>
          </div>
        ) : null}

        {/* Toolbar: View Switcher + Search + Filter */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] p-3.5 md:flex-row md:items-center md:justify-between print:hidden">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['weekly', 'Weekly Grid', LayoutGrid],
                ['daily', 'Daily View', Calendar],
                ['list', 'List View', List],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  view === key
                    ? 'bg-[var(--uc-brand)] text-white'
                    : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search course, room, teacher..."
                className="h-9 pl-9 text-xs"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface)] px-3 text-xs font-medium"
            >
              <option value="all">All Types</option>
              <option value="lecture">Lecture</option>
              <option value="lab">Lab</option>
              <option value="tutorial">Tutorial</option>
              <option value="seminar">Seminar</option>
            </select>
          </div>
        </div>

        {/* Empty State */}
        {!loading && data && filteredEntries.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-6 w-6" />}
            title="No routine classes found"
            description="Once your university administrator publishes the semester routine for your enrolled courses, your timetable will appear here automatically."
          />
        ) : null}

        {/* WEEKLY TIMETABLE GRID */}
        {!loading && data && view === 'weekly' && filteredEntries.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ORDERED_DAYS.map((day) => {
              const list = filteredByDay[day] ?? [];
              const breaks = data.breaks_by_day?.[day] ?? [];
              const isToday = data.today_day === day;
              if (list.length === 0 && !isToday) return null;

              return (
                <Card
                  key={day}
                  className={cn(
                    'flex flex-col overflow-hidden',
                    isToday && 'ring-2 ring-[var(--uc-brand)]',
                  )}
                >
                  <div
                    className={cn(
                      'flex items-center justify-between border-b border-[var(--uc-border)] px-4 py-3',
                      isToday
                        ? 'bg-[var(--uc-brand-soft)]/70'
                        : 'bg-[var(--uc-surface-subtle)]/60',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <h2 className="text-[13.5px] font-semibold">
                        {formatDayLabel(day)}
                      </h2>
                      {isToday ? <Badge tone="brand">Today</Badge> : null}
                    </div>
                    <span className="text-xs font-medium text-[var(--uc-text-muted)]">
                      {list.length} {list.length === 1 ? 'class' : 'classes'}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5 p-3.5">
                    {list.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
                        No classes scheduled today.
                      </p>
                    ) : (
                      list.map((cls) => {
                        const isLive = data.current_class?.id === cls.id;
                        const isNext = data.next_class?.id === cls.id;
                        const breakAfter = breaks.find((b) => b.after_entry_id === cls.id);

                        return (
                          <div key={cls.id} className="space-y-2">
                            <div
                              className={cn(
                                'rounded-xl border p-3 transition-all',
                                isLive
                                  ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/40'
                                  : isNext
                                    ? 'border-blue-300 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/30'
                                    : 'border-[var(--uc-border)] bg-[var(--uc-surface)]',
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--uc-brand)] tabular-nums">
                                  <Clock className="h-3.5 w-3.5" />
                                  {cls.start_time}–{cls.end_time}
                                </span>
                                <div className="flex items-center gap-1">
                                  {isLive ? <Badge tone="success">Live</Badge> : null}
                                  {isNext ? <Badge tone="info">Next</Badge> : null}
                                  <Badge tone={entryTypeTone(cls.entry_type)}>
                                    {cls.entry_type}
                                  </Badge>
                                </div>
                              </div>

                              <p className="mt-1.5 text-sm font-bold text-[var(--uc-text)]">
                                {cls.course?.code} · {cls.course?.title}
                              </p>

                              <div className="mt-2 space-y-1 text-xs text-[var(--uc-text-secondary)]">
                                <p className="flex items-center gap-1.5">
                                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                                  <span>{cls.teacher.name ?? 'Faculty TBA'}</span>
                                  <span className="text-[var(--uc-text-muted)]">
                                    · Sec {cls.section_code}
                                  </span>
                                </p>
                                <p className="flex items-center gap-1.5">
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                                  <span>
                                    Room {cls.room_number}
                                    {cls.building ? ` · ${cls.building}` : ''}
                                  </span>
                                </p>
                              </div>
                            </div>

                            {breakAfter ? (
                              <div className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 py-1.5 text-[11px] font-medium text-[var(--uc-text-muted)]">
                                <Coffee className="h-3.5 w-3.5" />
                                Break · {breakAfter.start_time}–{breakAfter.end_time} (
                                {breakAfter.duration_minutes} min)
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        ) : null}

        {/* DAILY VIEW */}
        {!loading && data && view === 'daily' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {ORDERED_DAYS.map((day) => {
                const count = filteredByDay[day]?.length ?? 0;
                const isToday = data.today_day === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer',
                      selectedDay === day
                        ? 'border-[var(--uc-brand)] bg-[var(--uc-brand)] text-white'
                        : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                    )}
                  >
                    <span>{formatDayLabel(day)}</span>
                    {isToday ? <span className="text-[10px] opacity-85">(Today)</span> : null}
                    <span className="rounded-full bg-black/10 px-1.5 text-[10px]">{count}</span>
                  </button>
                );
              })}
            </div>

            <Card className="p-5">
              <h2 className="mb-4 text-base font-bold">{formatDayLabel(selectedDay)} Schedule</h2>
              {(filteredByDay[selectedDay] ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--uc-text-muted)]">
                  No classes scheduled on {formatDayLabel(selectedDay)}.
                </p>
              ) : (
                <div className="space-y-3">
                  {(filteredByDay[selectedDay] ?? []).map((cls) => {
                    const breakAfter = (data.breaks_by_day?.[selectedDay] ?? []).find(
                      (b) => b.after_entry_id === cls.id,
                    );
                    return (
                      <div key={cls.id} className="space-y-2.5">
                        <div className="flex flex-col gap-3 rounded-xl border border-[var(--uc-border)] p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-4">
                            <div className="rounded-xl bg-[var(--uc-brand-soft)] px-3 py-2 text-center">
                              <p className="text-xs font-bold text-[var(--uc-brand)] tabular-nums">
                                {cls.start_time}
                              </p>
                              <p className="text-[10px] text-[var(--uc-text-muted)] tabular-nums">
                                {cls.end_time}
                              </p>
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold">
                                  {cls.course?.code} — {cls.course?.title}
                                </span>
                                <Badge tone={entryTypeTone(cls.entry_type)}>{cls.entry_type}</Badge>
                                <Badge tone="neutral">Sec {cls.section_code}</Badge>
                              </div>
                              <p className="mt-1 text-xs text-[var(--uc-text-secondary)]">
                                {cls.teacher.name ?? 'TBA'}
                                {cls.teacher.designation ? ` · ${cls.teacher.designation}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--uc-text-secondary)]">
                            <Building2 className="h-4 w-4 text-[var(--uc-text-muted)]" />
                            <span>
                              Room {cls.room_number}
                              {cls.building ? `, ${cls.building}` : ''}
                            </span>
                          </div>
                        </div>

                        {breakAfter ? (
                          <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 py-2 text-xs text-[var(--uc-text-muted)]">
                            <Coffee className="h-4 w-4" />
                            Break: {breakAfter.start_time}–{breakAfter.end_time} (
                            {breakAfter.duration_minutes} minutes)
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        ) : null}

        {/* LIST VIEW */}
        {!loading && data && view === 'list' && filteredEntries.length > 0 ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] text-[11.5px] font-medium text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3">Day</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Course</th>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Room / Building</th>
                    <th className="px-4 py-3">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {filteredEntries.map((cls) => (
                    <tr key={cls.id} className="hover:bg-[var(--uc-surface-subtle)]/40">
                      <td className="px-4 py-3 font-semibold">{formatDayLabel(cls.day_of_week)}</td>
                      <td className="px-4 py-3 font-semibold text-[var(--uc-brand)] tabular-nums">
                        {cls.start_time}–{cls.end_time}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{cls.course?.code}</p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">{cls.course?.title}</p>
                      </td>
                      <td className="px-4 py-3">{cls.section_code}</td>
                      <td className="px-4 py-3">{cls.teacher.name ?? 'TBA'}</td>
                      <td className="px-4 py-3">
                        {cls.room_number}
                        {cls.building ? ` · ${cls.building}` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={entryTypeTone(cls.entry_type)}>{cls.entry_type}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}
      </div>
    </AppShell>
  );
}
