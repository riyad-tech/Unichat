'use client';

import { apiRequest } from '@/lib/api/client';

const DEVICE_STORAGE_KEY = 'unichat_web_device_id';
const CONNECTION_STORAGE_KEY = 'unichat_web_connection_id';

function randomId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getPresenceDeviceId(): string {
  if (typeof window === 'undefined') return 'web-ssr';
  let id = window.localStorage.getItem(DEVICE_STORAGE_KEY);
  if (!id) {
    id = randomId('web-dev');
    window.localStorage.setItem(DEVICE_STORAGE_KEY, id);
  }
  return id;
}

export function getPresenceConnectionId(): string {
  if (typeof window === 'undefined') return 'web-ssr-conn';
  let id = window.sessionStorage.getItem(CONNECTION_STORAGE_KEY);
  if (!id) {
    id = randomId('web-tab');
    window.sessionStorage.setItem(CONNECTION_STORAGE_KEY, id);
  }
  return id;
}

export async function sendPresenceHeartbeat(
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
      device_id: getPresenceDeviceId(),
      connection_id: getPresenceConnectionId(),
      device_label: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 110) : 'Web Browser',
    },
  });
}

export function sendPresenceDisconnectBeacon(token: string, universityId: string): void {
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
      body: JSON.stringify({
        connection_id: getPresenceConnectionId(),
      }),
    });
  } catch {
    // Best-effort disconnect on tab unload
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

  const seenDate = new Date(presence.last_seen_at);
  if (Number.isNaN(seenDate.getTime())) return 'Offline';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - seenDate.getTime()) / 1000));
  if (diffSeconds < 60) return 'Active just now';
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return mins === 1 ? 'Active 1 minute ago' : `Active ${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? 'Active 1 hour ago' : `Active ${hours} hours ago`;

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'Asia/Dhaka',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const yesterday = new Date(Date.now() - 86_400_000);
  if (fmt.format(seenDate) === fmt.format(yesterday)) {
    return 'Active yesterday';
  }
  return `Last active on ${fmt.format(seenDate)}`;
}
