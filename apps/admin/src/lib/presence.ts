'use client';

import { apiRequest } from '@/lib/api/client';

const DEVICE_KEY = 'unichat_admin_device_id';
const CONN_KEY = 'unichat_admin_connection_id';

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getAdminDeviceId(): string {
  if (typeof window === 'undefined') return 'admin-ssr';
  let id = window.localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = uid('admin-dev');
    window.localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export function getAdminConnectionId(): string {
  if (typeof window === 'undefined') return 'admin-ssr-conn';
  let id = window.sessionStorage.getItem(CONN_KEY);
  if (!id) {
    id = uid('admin-tab');
    window.sessionStorage.setItem(CONN_KEY, id);
  }
  return id;
}

export async function sendAdminPresenceHeartbeat(
  token: string,
  universityId: string,
  status: 'online' | 'away' | 'offline' = 'online',
): Promise<void> {
  await apiRequest('/presence/heartbeat', {
    method: 'POST',
    token,
    universityId,
    body: {
      status,
      device_id: getAdminDeviceId(),
      connection_id: getAdminConnectionId(),
      device_label: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 110) : 'Admin Portal',
    },
  });
}

export function sendAdminPresenceDisconnectBeacon(token: string, universityId: string): void {
  if (typeof window === 'undefined' || process.env.NEXT_PUBLIC_DEMO_MODE === 'true') return;
  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    (window.location.hostname === 'localhost'
      ? 'http://localhost:8000/api/v1'
      : 'http://127.0.0.1:8000/api/v1');

  const xsrfCookie = document.cookie
    .split('; ')
    .find((r) => r.startsWith('XSRF-TOKEN='))
    ?.split('=')[1];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    'X-University-ID': universityId,
  };
  if (xsrfCookie) {
    headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrfCookie);
  }

  try {
    void fetch(`${apiBase}/presence/disconnect`, {
      method: 'POST',
      headers,
      credentials: 'include',
      keepalive: true,
      body: JSON.stringify({ connection_id: getAdminConnectionId() }),
    });
  } catch {
    // Best-effort beacon on tab close
  }
}

export function formatLastSeenLabel(
  presence:
    | {
        is_online?: boolean;
        status?: string;
        last_seen_at?: string | null;
        last_seen_label?: string | null;
        hidden_by_privacy?: boolean;
      }
    | null
    | undefined,
  timezone = 'Asia/Dhaka',
): string {
  if (!presence) return 'Offline';
  if (presence.hidden_by_privacy) return 'Last seen hidden';
  if (presence.is_online || presence.status === 'online') return 'Active now';
  if (presence.status === 'away') return 'Away';
  if (presence.last_seen_label && presence.last_seen_label !== 'Offline') {
    return presence.last_seen_label;
  }
  if (!presence.last_seen_at) return 'Offline';
  const d = new Date(presence.last_seen_at);
  if (Number.isNaN(d.getTime())) return 'Offline';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return 'Active just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins === 1 ? 'Active 1 minute ago' : `Active ${mins} minutes ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs === 1 ? 'Active 1 hour ago' : `Active ${hrs} hours ago`;

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'Asia/Dhaka',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const yesterday = new Date(Date.now() - 86_400_000);
  if (fmt.format(d) === fmt.format(yesterday)) return 'Active yesterday';
  return `Last active on ${fmt.format(d)}`;
}
