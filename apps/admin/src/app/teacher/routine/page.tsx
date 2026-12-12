'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, LayoutGrid, List, MapPin, Printer, Radio } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import { Badge, Button, Card, ErrorBanner, LoadingRows, PageHeader, cn } from '@/components/ui/Primitives';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

interface RoutineEntry {
  id: string;
  course: { id: string; code: string; title: string } | null;
  section_code: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  room_number: string;
  building: string | null;
  entry_type: string;
  remaining_minutes?: number;
  starts_in_minutes?: number;
}

interface TeacherRoutineResponse {
  display_timezone: string;
  today_day: string;
  current_time_local: string;
  current_class: RoutineEntry | null;
  next_class: RoutineEntry | null;
  today_classes: RoutineEntry[];
  weekly_grid: Record<string, RoutineEntry[]>;
  total_classes: number;
  entries: RoutineEntry[];
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fmtCountdown(mins?: number): string {
  if (!mins || mins <= 0) return 'Soon';
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `In ${d}d ${h}h`;
  if (h > 0) return `In ${h}h ${m}m`;
  return `In ${m} min`;
}

export default function TeacherRoutinePage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [data, setData] = useState<TeacherRoutineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'weekly' | 'list'>('weekly');

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<TeacherRoutineResponse>('/routines/teacher', {
        token,
        universityId: activeUniversityId,
      });
      setData(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load teaching timetable.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PortalShell portal="teacher">
      <div className="space-y-5">
        <PageHeader
          title="My Teaching Routine"
          subtitle="Your published weekly teaching schedule, today's classes, sections, and classrooms."
          actions={
            <div className="flex items-center gap-2 print:hidden">
              <Button
                variant={view === 'weekly' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setView('weekly')}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Weekly Grid
              </Button>
              <Button
                variant={view === 'list' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setView('list')}
              >
                <List className="h-3.5 w-3.5" />
                List
              </Button>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </Button>
            </div>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <Card className="p-5">
            <LoadingRows rows={4} />
          </Card>
        ) : data ? (
          <>
            {/* Summary Strip */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase text-[var(--uc-text-muted)]">
                    Today ({cap(data.today_day)})
                  </p>
                  <Badge tone="brand">{data.current_time_local}</Badge>
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {data.today_classes.length}{' '}
                  <span className="text-xs font-medium text-[var(--uc-text-secondary)]">
                    classes today
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-[var(--uc-text-muted)]">
                  Weekly total: {data.total_classes} sessions
                </p>
              </Card>

              <Card
                className={cn(
                  'p-4',
                  data.current_class &&
                    'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30',
                )}
              >
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                    <Radio className="h-3.5 w-3.5" />
                    Current Class
                  </p>
                  {data.current_class ? (
                    <Badge tone="success">{data.current_class.remaining_minutes}m left</Badge>
                  ) : null}
                </div>
                {data.current_class ? (
                  <div className="mt-2">
                    <p className="text-sm font-bold">
                      {data.current_class.course?.code} (Sec {data.current_class.section_code})
                    </p>
                    <p className="text-xs text-[var(--uc-text-secondary)]">
                      {data.current_class.start_time}–{data.current_class.end_time} · Room{' '}
                      {data.current_class.room_number}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--uc-text-muted)]">No active class right now.</p>
                )}
              </Card>

              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-[var(--uc-brand)]">
                    <Clock className="h-3.5 w-3.5" />
                    Next Class
                  </p>
                  {data.next_class ? (
                    <Badge tone="info">{fmtCountdown(data.next_class.starts_in_minutes)}</Badge>
                  ) : null}
                </div>
                {data.next_class ? (
                  <div className="mt-2">
                    <p className="text-sm font-bold">
                      {data.next_class.course?.code} (Sec {data.next_class.section_code})
                    </p>
                    <p className="text-xs text-[var(--uc-text-secondary)]">
                      {cap(data.next_class.day_of_week)} · {data.next_class.start_time}–
                      {data.next_class.end_time} · Room {data.next_class.room_number}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--uc-text-muted)]">No upcoming classes.</p>
                )}
              </Card>
            </div>

            {data.total_classes === 0 ? (
              <Card className="p-10 text-center">
                <Calendar className="mx-auto mb-2 h-6 w-6 text-[var(--uc-text-muted)]" />
                <p className="text-sm font-semibold">No teaching routine published yet</p>
                <p className="mt-1 text-xs text-[var(--uc-text-muted)]">
                  Your university administrator can assign classes in the Routine Management panel.
                </p>
              </Card>
            ) : view === 'weekly' ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {DAYS.map((day) => {
                  const list = data.weekly_grid[day] ?? [];
                  const isToday = data.today_day === day;
                  if (list.length === 0 && !isToday) return null;
                  return (
                    <Card
                      key={day}
                      className={cn('overflow-hidden', isToday && 'ring-2 ring-[var(--uc-brand)]')}
                    >
                      <div className="flex items-center justify-between border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <h2 className="text-xs font-bold uppercase">{cap(day)}</h2>
                          {isToday ? <Badge tone="brand">Today</Badge> : null}
                        </div>
                        <span className="text-[11px] text-[var(--uc-text-muted)]">
                          {list.length} sessions
                        </span>
                      </div>
                      <div className="space-y-2 p-3">
                        {list.length === 0 ? (
                          <p className="py-4 text-center text-xs text-[var(--uc-text-muted)]">
                            No classes today
                          </p>
                        ) : (
                          list.map((cls) => (
                            <div
                              key={cls.id}
                              className="rounded-xl border border-[var(--uc-border)] p-3 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-[var(--uc-brand)] tabular-nums">
                                  {cls.start_time}–{cls.end_time}
                                </span>
                                <Badge tone="info">Sec {cls.section_code}</Badge>
                              </div>
                              <p className="mt-1 font-semibold">
                                {cls.course?.code} · {cls.course?.title}
                              </p>
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--uc-text-muted)]">
                                <MapPin className="h-3 w-3" />
                                Room {cls.room_number}
                                {cls.building ? ` · ${cls.building}` : ''} ({cls.entry_type})
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card className="overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] text-[11px] uppercase text-[var(--uc-text-muted)]">
                    <tr>
                      <th className="px-4 py-3">Day</th>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Course</th>
                      <th className="px-4 py-3">Section</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--uc-border)]">
                    {data.entries.map((cls) => (
                      <tr key={cls.id}>
                        <td className="px-4 py-3 font-semibold">{cap(cls.day_of_week)}</td>
                        <td className="px-4 py-3 font-semibold text-[var(--uc-brand)] tabular-nums">
                          {cls.start_time}–{cls.end_time}
                        </td>
                        <td className="px-4 py-3">
                          {cls.course?.code} · {cls.course?.title}
                        </td>
                        <td className="px-4 py-3">{cls.section_code}</td>
                        <td className="px-4 py-3">
                          {cls.room_number}
                          {cls.building ? ` (${cls.building})` : ''}
                        </td>
                        <td className="px-4 py-3 capitalize">{cls.entry_type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </PortalShell>
  );
}
