import { UNICHAT_CONFIG } from '@unichat/shared-config/constants';

export type CountdownStatus =
  | 'upcoming'
  | 'due_soon'
  | 'urgent'
  | 'overdue'
  | 'completed'
  | 'cancelled';

export interface LocalCountdownState {
  status: CountdownStatus;
  remainingSeconds: number | null;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
  deadlineDisplay: string | null;
}

/**
 * Computes live countdown locally on the client from UTC deadline + optional server clock offset,
 * eliminating per-second backend/database polling.
 */
export function computeLocalCountdown(params: {
  deadlineAtUtc: string | null;
  noticeStatus: string;
  isCompleted: boolean;
  serverOffsetMs?: number;
  displayTimezone?: string;
}): LocalCountdownState {
  const {
    deadlineAtUtc,
    noticeStatus,
    isCompleted,
    serverOffsetMs = 0,
    displayTimezone = UNICHAT_CONFIG.defaultDisplayTimezone,
  } = params;

  const deadlineDisplay = deadlineAtUtc
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: displayTimezone,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(deadlineAtUtc))
    : null;

  if (noticeStatus === 'cancelled') {
    return {
      status: 'cancelled',
      remainingSeconds: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: 'Cancelled',
      deadlineDisplay,
    };
  }

  if (isCompleted) {
    return {
      status: 'completed',
      remainingSeconds: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: 'Completed',
      deadlineDisplay,
    };
  }

  if (!deadlineAtUtc) {
    return {
      status: 'upcoming',
      remainingSeconds: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: 'No deadline',
      deadlineDisplay: null,
    };
  }

  const nowMs = Date.now() + serverOffsetMs;
  const remainingSeconds = Math.floor((Date.parse(deadlineAtUtc) - nowMs) / 1000);

  if (remainingSeconds <= 0) {
    return {
      status: 'overdue',
      remainingSeconds,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: 'Overdue',
      deadlineDisplay,
    };
  }

  const days = Math.floor(remainingSeconds / 86400);
  const hours = Math.floor((remainingSeconds % 86400) / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;

  let status: CountdownStatus = 'upcoming';
  if (remainingSeconds <= 3 * 3600) {
    status = 'urgent';
  } else if (remainingSeconds <= 24 * 3600) {
    status = 'due_soon';
  }

  const label =
    days > 0 ? `${days}d ${hours}h ${minutes}m` : `${hours}h ${minutes}m ${seconds}s`;

  return {
    status,
    remainingSeconds,
    days,
    hours,
    minutes,
    seconds,
    label,
    deadlineDisplay,
  };
}
