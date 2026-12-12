'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  MapPin,
  Plus,
  Trash2,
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
  Select,
  Textarea,
  cn,
} from '@/components/ui/Primitives';
import { CountdownBadge } from '@/components/ui/CountdownBadge';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import type {
  PlannerEventItem,
  PlannerViewResponse,
  ReminderPreference,
} from '@/lib/api/types';
import { useApp } from '@/providers/AppProviders';

type CalendarViewMode = 'monthly' | 'weekly' | 'daily' | 'agenda';

const TIMEZONE_OPTIONS = [
  'Asia/Dhaka',
  'UTC',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
];

const OFFSET_PRESETS = [
  { label: '24 hours before', minutes: 1440 },
  { label: '3 hours before', minutes: 180 },
  { label: '30 minutes before', minutes: 30 },
  { label: 'At deadline', minutes: 0 },
];

function formatDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftAnchorDate(isoDate: string, view: CalendarViewMode, direction: -1 | 1): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  if (view === 'monthly') dt.setMonth(dt.getMonth() + direction);
  else if (view === 'weekly') dt.setDate(dt.getDate() + 7 * direction);
  else if (view === 'daily') dt.setDate(dt.getDate() + direction);
  else dt.setDate(dt.getDate() + 14 * direction);
  return formatDateIso(dt);
}

export default function PlannerPage() {
  const { token, user, activeUniversityId, t } = useApp();

  const [view, setView] = useState<CalendarViewMode>('monthly');
  const [anchorDate, setAnchorDate] = useState<string>(() => formatDateIso(new Date()));
  const [timezone, setTimezone] = useState<string>(user?.preferred_timezone ?? 'Asia/Dhaka');
  const [data, setData] = useState<PlannerViewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add personal event modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<'study' | 'personal' | 'deadline' | 'meeting'>('study');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newReminderOffset, setNewReminderOffset] = useState('30');
  const [savingEvent, setSavingEvent] = useState(false);

  // Reminder preferences modal
  const [prefOpen, setPrefOpen] = useState(false);
  const [reminderPref, setReminderPref] = useState<ReminderPreference>({
    default_offsets_minutes: [1440, 180, 30, 0],
    default_channel: 'push',
    reminders_enabled: true,
  });
  const [savingPref, setSavingPref] = useState(false);

  const loadPlanner = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        view,
        date: anchorDate,
        timezone,
      });
      const res = await apiRequest<PlannerViewResponse>(`/calendar/view?${qs.toString()}`, {
        token,
        universityId: activeUniversityId,
      });
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load academic planner view.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, view, anchorDate, timezone]);

  useEffect(() => {
    void loadPlanner();
  }, [loadPlanner]);

  const openReminderPreferences = async () => {
    setPrefOpen(true);
    if (!token || !activeUniversityId) return;
    try {
      const res = await apiRequest<ReminderPreference>('/calendar/reminder-preferences', {
        token,
        universityId: activeUniversityId,
      });
      setReminderPref(res.data);
    } catch {
      // keep defaults
    }
  };

  const handleSaveReminderPref = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setSavingPref(true);
    try {
      const offsets =
        reminderPref.default_offsets_minutes.length > 0
          ? reminderPref.default_offsets_minutes
          : [30];
      await apiRequest('/calendar/reminder-preferences', {
        method: 'PUT',
        token,
        universityId: activeUniversityId,
        body: {
          default_offsets_minutes: offsets,
          default_channel: reminderPref.default_channel,
          reminders_enabled: reminderPref.reminders_enabled,
        },
      });
      setPrefOpen(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not save reminder settings.');
    } finally {
      setSavingPref(false);
    }
  };

  const handleCreatePersonalEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setSavingEvent(true);
    setError(null);
    try {
      await apiRequest('/calendar/personal-events', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          title: newTitle.trim(),
          description: newDesc.trim() || null,
          category: newCategory,
          starts_at: new Date(newStart).toISOString(),
          ends_at: newEnd ? new Date(newEnd).toISOString() : null,
          reminder_offset_minutes:
            newReminderOffset === 'none' ? null : Number(newReminderOffset),
          reminder_channel: reminderPref.default_channel,
        },
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewStart('');
      setNewEnd('');
      await loadPlanner();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not create personal event.');
    } finally {
      setSavingEvent(false);
    }
  };

  const toggleItemFlag = async (item: PlannerEventItem, flag: 'complete' | 'save') => {
    if (!token || !activeUniversityId) return;
    try {
      if (item.source_kind === 'academic') {
        await apiRequest(`/calendar/events/${item.id}/${flag}`, {
          method: 'POST',
          token,
          universityId: activeUniversityId,
        });
      } else {
        await apiRequest(`/calendar/personal-events/${item.id}`, {
          method: 'PATCH',
          token,
          universityId: activeUniversityId,
          body:
            flag === 'complete'
              ? { is_completed: !item.is_completed }
              : { is_saved: !item.is_saved },
        });
      }
      await loadPlanner();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update planner item.');
    }
  };

  const deletePersonalEvent = async (id: string) => {
    if (!token || !activeUniversityId) return;
    try {
      await apiRequest(`/calendar/personal-events/${id}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      await loadPlanner();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not delete personal event.');
    }
  };

  // Monthly grid cells computed from anchorDate
  const monthGridDays = useMemo(() => {
    const [y, m] = anchorDate.split('-').map(Number);
    const year = y ?? new Date().getFullYear();
    const monthIndex = (m ?? 1) - 1;
    const firstOfMonth = new Date(year, monthIndex, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        dateStr: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        dayNum: day,
      });
    }
    return cells;
  }, [anchorDate]);

  // Weekly 7-day keys
  const weekDays = useMemo(() => {
    const [y, m, d] = anchorDate.split('-').map(Number);
    const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
    const dayOfWeek = dt.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    dt.setDate(dt.getDate() + mondayOffset);
    return Array.from({ length: 7 }).map((_, i) => {
      const cur = new Date(dt);
      cur.setDate(dt.getDate() + i);
      return {
        dateStr: formatDateIso(cur),
        label: cur.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }),
      };
    });
  }, [anchorDate]);

  const monthHeading = useMemo(() => {
    const [y, m, d] = anchorDate.split('-').map(Number);
    const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
    return dt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }, [anchorDate]);

  const renderEventCard = (item: PlannerEventItem) => (
    <div
      key={item.id}
      className={cn(
        'flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center',
        item.is_overdue
          ? 'border-red-300 bg-red-50/50 dark:border-red-900/70 dark:bg-red-950/30'
          : 'border-[var(--uc-border)] bg-[var(--uc-surface)]',
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={item.source_kind === 'personal' ? 'info' : 'brand'} className="capitalize">
            {item.event_type.replace(/_/g, ' ')}
          </Badge>
          {item.course ? <Badge tone="neutral">{item.course.code}</Badge> : null}
          {item.has_conflict ? <Badge tone="danger">Conflict</Badge> : null}
          {item.is_overdue ? <Badge tone="danger">Overdue</Badge> : null}
        </div>
        <p
          className={cn(
            'text-sm font-semibold',
            item.is_completed && 'line-through text-[var(--uc-text-muted)]',
          )}
        >
          {item.title}
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--uc-text-muted)]">
          <span>{item.starts_at_display}</span>
          {item.location ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {item.location}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <CountdownBadge
          deadlineAtUtc={item.ends_at_utc ?? item.starts_at_utc}
          isCompleted={item.is_completed}
          serverNowUtc={item.countdown.server_now_utc}
          displayTimezone={timezone}
          compact
        />
        <Button
          variant={item.is_completed ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => void toggleItemFlag(item, 'complete')}
          aria-label="Toggle completed"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant={item.is_saved ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => void toggleItemFlag(item, 'save')}
          aria-label="Toggle saved"
        >
          <Bookmark className="h-3.5 w-3.5" />
        </Button>
        {item.source_kind === 'personal' ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void deletePersonalEvent(item.id)}
            aria-label="Delete personal event"
          >
            <Trash2 className="h-3.5 w-3.5 text-red-600" />
          </Button>
        ) : null}
      </div>
    </div>
  );

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header & Primary Controls */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t.planner.title}</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">{t.planner.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void openReminderPreferences()}>
              <Bell className="h-3.5 w-3.5" />
              {t.planner.reminderSettings}
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t.planner.addPersonalEvent}
            </Button>
          </div>
        </div>

        {/* Toolbar: View Switcher, Date Nav, Timezone */}
        <Card className="flex flex-col gap-3 p-3.5 md:flex-row md:items-center md:justify-between">
          <div className="inline-flex rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 p-1">
            {(['monthly', 'weekly', 'daily', 'agenda'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  view === v
                    ? 'bg-[var(--uc-brand)] text-white'
                    : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                {t.planner[v]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAnchorDate((d) => shiftAnchorDate(d, view, -1))}
                aria-label="Previous period"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAnchorDate(formatDateIso(new Date()))}
              >
                Today
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAnchorDate((d) => shiftAnchorDate(d, view, 1))}
                aria-label="Next period"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <span className="px-1 text-sm font-semibold">{monthHeading}</span>
          </div>

          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--uc-text-muted)]" />
            <Select
              aria-label={t.planner.timezoneLabel}
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="h-8 w-44 text-xs"
            >
              {TIMEZONE_OPTIONS.map((tzOpt) => (
                <option key={tzOpt} value={tzOpt}>
                  {tzOpt}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        {/* Summary Counters */}
        {data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-3.5">
              <p className="text-xs text-[var(--uc-text-muted)]">{t.planner.upcomingTasks}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{data.summary.upcoming_count}</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xs text-red-600 dark:text-red-400">{t.planner.overdueTasks}</p>
              <p className="mt-1 text-xl font-bold text-red-600 tabular-nums dark:text-red-400">
                {data.summary.overdue_count}
              </p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xs text-[var(--uc-text-muted)]">{t.notices.completed}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{data.summary.completed_count}</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xs text-[var(--uc-text-muted)]">Conflicts</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{data.summary.conflict_count}</p>
            </Card>
          </div>
        ) : null}

        {/* Schedule Conflict Alert Banner */}
        {data && data.conflicts.length > 0 ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {t.planner.conflictsDetected} ({data.conflicts.length})
              </span>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {data.conflicts.map((c, idx) => (
                <li key={`${c.event_a_id}-${c.event_b_id}-${idx}`}>
                  <strong>{c.event_a_title}</strong> overlaps with{' '}
                  <strong>{c.event_b_title}</strong> ({c.overlap_minutes} min overlap)
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {error ? (
          <ErrorBanner
            message={error}
            onRetry={() => void loadPlanner()}
            retryLabel={t.common.retry}
          />
        ) : null}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : !data ? null : view === 'monthly' ? (
          <Card className="overflow-hidden">
            <div className="grid grid-cols-7 border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-center text-xs font-semibold text-[var(--uc-text-secondary)]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-2.5">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[var(--uc-border)]">
              {monthGridDays.map((cell, idx) => {
                const dayEvents = cell.dateStr ? data.days[cell.dateStr] ?? [] : [];
                const isToday = cell.dateStr === formatDateIso(new Date());
                return (
                  <div
                    key={cell.dateStr ?? `empty-${idx}`}
                    className={cn(
                      'min-h-[96px] p-1.5 sm:p-2',
                      !cell.dateStr && 'bg-[var(--uc-surface-subtle)]/30',
                    )}
                  >
                    {cell.dayNum ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (cell.dateStr) {
                              setAnchorDate(cell.dateStr);
                              setView('daily');
                            }
                          }}
                          className={cn(
                            'mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums cursor-pointer',
                            isToday
                              ? 'bg-[var(--uc-brand)] text-white'
                              : 'text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)]',
                          )}
                        >
                          {cell.dayNum}
                        </button>
                        <div className="space-y-1">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <div
                              key={ev.id}
                              title={ev.title}
                              className={cn(
                                'truncate rounded px-1.5 py-0.5 text-[10px] font-medium',
                                ev.is_overdue
                                  ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
                                  : ev.is_completed
                                    ? 'bg-emerald-100 text-emerald-800 line-through dark:bg-emerald-950 dark:text-emerald-200'
                                    : ev.source_kind === 'personal'
                                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                                      : 'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]',
                              )}
                            >
                              {ev.title}
                            </div>
                          ))}
                          {dayEvents.length > 3 ? (
                            <p className="text-[10px] text-[var(--uc-text-muted)]">
                              +{dayEvents.length - 3} more
                            </p>
                          ) : null}
                        </div>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>
        ) : view === 'weekly' ? (
          <div className="grid gap-3 md:grid-cols-7">
            {weekDays.map((day) => {
              const items = data.days[day.dateStr] ?? [];
              return (
                <Card key={day.dateStr} className="p-3">
                  <p className="border-b border-[var(--uc-border)] pb-2 text-xs font-semibold">
                    {day.label}
                  </p>
                  <div className="mt-2 space-y-2">
                    {items.length === 0 ? (
                      <p className="text-[11px] text-[var(--uc-text-muted)]">—</p>
                    ) : (
                      items.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 p-2 text-xs"
                        >
                          <p className="font-semibold leading-snug">{ev.title}</p>
                          <p className="mt-0.5 text-[10px] text-[var(--uc-text-muted)]">
                            {ev.event_type.replace(/_/g, ' ')}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        ) : data.events.length === 0 ? (
          <EmptyState icon={<CalendarDays className="h-5 w-5" />} title={t.planner.noEventsInRange} />
        ) : (
          <div className="space-y-3">{data.events.map(renderEventCard)}</div>
        )}
      </div>

      {/* Add Personal Reminder Modal */}
      <Modal
        open={createOpen}
        title={t.planner.addPersonalEvent}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreatePersonalEvent} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Title
            </label>
            <Input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Revise Operating Systems Ch. 4"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Category
              </label>
              <Select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as 'study' | 'personal' | 'deadline' | 'meeting')
                }
              >
                <option value="study">Study</option>
                <option value="deadline">Deadline</option>
                <option value="meeting">Meeting</option>
                <option value="personal">Personal</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Reminder Alert
              </label>
              <Select
                value={newReminderOffset}
                onChange={(e) => setNewReminderOffset(e.target.value)}
              >
                <option value="none">No reminder</option>
                <option value="0">At start time</option>
                <option value="30">30 minutes before</option>
                <option value="180">3 hours before</option>
                <option value="1440">24 hours before</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Starts At
              </label>
              <Input
                type="datetime-local"
                required
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Ends At (optional)
              </label>
              <Input
                type="datetime-local"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Notes (optional)
            </label>
            <Textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Details or study checklist..."
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={savingEvent}>
              {savingEvent ? t.common.loading : t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reminder Preferences Modal */}
      <Modal
        open={prefOpen}
        title={t.planner.reminderSettings}
        onClose={() => setPrefOpen(false)}
      >
        <form onSubmit={handleSaveReminderPref} className="space-y-4">
          <label className="flex items-center justify-between rounded-xl border border-[var(--uc-border)] p-3 text-sm">
            <span>Enable automated deadline reminders</span>
            <input
              type="checkbox"
              checked={reminderPref.reminders_enabled}
              onChange={(e) =>
                setReminderPref((p) => ({ ...p, reminders_enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-[var(--uc-brand)]"
            />
          </label>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Preferred Delivery Channel
            </label>
            <Select
              value={reminderPref.default_channel}
              onChange={(e) =>
                setReminderPref((p) => ({
                  ...p,
                  default_channel: e.target.value as 'push' | 'in_app' | 'email',
                }))
              }
            >
              <option value="push">Push Notification</option>
              <option value="in_app">In-App Notification</option>
              <option value="email">Email</option>
            </Select>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--uc-text-secondary)]">
              Default Reminder Schedule
            </p>
            {OFFSET_PRESETS.map((preset) => {
              const checked = reminderPref.default_offsets_minutes.includes(preset.minutes);
              return (
                <label
                  key={preset.minutes}
                  className="flex items-center gap-2.5 rounded-lg border border-[var(--uc-border)] px-3 py-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setReminderPref((prev) => ({
                        ...prev,
                        default_offsets_minutes: e.target.checked
                          ? [...prev.default_offsets_minutes, preset.minutes]
                          : prev.default_offsets_minutes.filter((m) => m !== preset.minutes),
                      }))
                    }
                    className="h-4 w-4 accent-[var(--uc-brand)]"
                  />
                  <span>{preset.label}</span>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPrefOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={savingPref}>
              {savingPref ? t.common.loading : t.common.save}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
