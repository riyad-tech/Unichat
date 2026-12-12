'use client';

import { useEffect, useMemo, useState } from 'react';
import { Clock, CheckCircle2, AlertTriangle, Ban } from 'lucide-react';
import { computeLocalCountdown, type CountdownStatus } from '@/lib/time/countdown';
import { Badge, type BadgeTone } from './Primitives';
import { useApp } from '@/providers/AppProviders';

interface CountdownBadgeProps {
  deadlineAtUtc: string | null;
  noticeStatus?: string;
  isCompleted?: boolean;
  serverNowUtc?: string;
  displayTimezone?: string;
  compact?: boolean;
}

const TONE_BY_STATUS: Record<CountdownStatus, BadgeTone> = {
  upcoming: 'info',
  due_soon: 'warning',
  urgent: 'danger',
  overdue: 'danger',
  completed: 'success',
  cancelled: 'neutral',
};

export function CountdownBadge({
  deadlineAtUtc,
  noticeStatus = 'published',
  isCompleted = false,
  serverNowUtc,
  displayTimezone,
  compact = false,
}: CountdownBadgeProps) {
  const { t, user } = useApp();
  const tz = displayTimezone ?? user?.preferred_timezone ?? 'Asia/Dhaka';

  const serverOffsetMs = useMemo(() => {
    if (!serverNowUtc) return 0;
    const parsed = Date.parse(serverNowUtc);
    return Number.isNaN(parsed) ? 0 : parsed - Date.now();
  }, [serverNowUtc]);

  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!deadlineAtUtc || isCompleted || noticeStatus === 'cancelled') {
      return;
    }
    const id = window.setInterval(() => {
      setTick((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [deadlineAtUtc, isCompleted, noticeStatus]);

  const state = useMemo(() => {
    void tick;
    return computeLocalCountdown({
      deadlineAtUtc,
      noticeStatus,
      isCompleted,
      serverOffsetMs,
      displayTimezone: tz,
    });
  }, [deadlineAtUtc, noticeStatus, isCompleted, serverOffsetMs, tz, tick]);

  const statusText = t.notices.countdown[state.status];
  const Icon =
    state.status === 'completed'
      ? CheckCircle2
      : state.status === 'cancelled'
        ? Ban
        : state.status === 'urgent' || state.status === 'overdue'
          ? AlertTriangle
          : Clock;

  const showTimer =
    deadlineAtUtc &&
    state.status !== 'completed' &&
    state.status !== 'cancelled' &&
    state.status !== 'overdue';

  return (
    <Badge tone={TONE_BY_STATUS[state.status]} className="tabular-nums">
      <Icon className="h-3 w-3 shrink-0" />
      <span>{statusText}</span>
      {showTimer && !compact ? (
        <span className="font-semibold">· {state.label}</span>
      ) : null}
    </Badge>
  );
}
