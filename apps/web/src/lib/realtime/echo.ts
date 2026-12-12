import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { API_BASE_URL } from '../api/client';

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

export function createUniChatEcho(token: string, universityId: string): Echo<'reverb'> | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const key = process.env.NEXT_PUBLIC_REVERB_APP_KEY;
  const wsHost = process.env.NEXT_PUBLIC_REVERB_HOST;

  if (!key || !wsHost) {
    return null;
  }

  window.Pusher = Pusher;

  const scheme = process.env.NEXT_PUBLIC_REVERB_SCHEME ?? 'http';
  const port = Number(process.env.NEXT_PUBLIC_REVERB_PORT ?? (scheme === 'https' ? 443 : 8080));
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

  return new Echo({
    broadcaster: 'reverb',
    key,
    wsHost,
    wsPort: port,
    wssPort: port,
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${origin}/broadcasting/auth`,
    auth: {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-University-ID': universityId,
        Accept: 'application/json',
      },
    },
  });
}
