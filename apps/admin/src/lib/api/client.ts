import type { ApiErrorResponse, ApiResponse, PaginatedResponse } from '@unichat/api-types';
import { UNICHAT_CONFIG } from '@unichat/shared-config/constants';
import { handleDemoAdminRequest, triggerAdminDemoDownload } from './demoApi';

export const IS_DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export interface ApiRequestOptions extends Omit<RequestInit, 'headers' | 'body'> {
  universityId?: string | null;
  token?: string | null;
  headers?: Record<string, string>;
  body?: BodyInit | Record<string, unknown> | null;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string[]>,
    public readonly rawError?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? `http://localhost:8000${UNICHAT_CONFIG.apiPrefix}`;

function resolveApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL;
  }
  if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
    return `http://127.0.0.1:8000${UNICHAT_CONFIG.apiPrefix}`;
  }
  return API_BASE_URL;
}

function resolveApiOrigin(): string {
  return resolveApiBaseUrl().replace(/\/api\/v1\/?$/, '');
}

function readXsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('XSRF-TOKEN='));
  if (!match) return null;
  const raw = match.slice('XSRF-TOKEN='.length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function ensureCsrfCookie(force = false): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const existing = readXsrfCookie();
  if (existing && !force) return existing;
  try {
    await fetch(`${resolveApiOrigin()}/sanctum/csrf-cookie`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
  } catch {
    // Non-fatal; actual request surfaces connectivity error
  }
  return readXsrfCookie();
}

function buildHeaders(
  options: ApiRequestOptions,
  isFormData: boolean,
  xsrfToken?: string | null,
): Record<string, string> {
  const { universityId, token, headers = {} } = options;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    [UNICHAT_CONFIG.requestIdHeader]:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    ...headers,
  };

  if (!isFormData) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (xsrfToken) {
    requestHeaders['X-XSRF-TOKEN'] = xsrfToken;
  }

  if (universityId) {
    requestHeaders[UNICHAT_CONFIG.universityContextHeader] = universityId;
  }

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  return requestHeaders;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  if (IS_DEMO_MODE) {
    return handleDemoAdminRequest<T>(path, options);
  }

  const { universityId: _u, token: _t, headers: _h, body, ...init } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const method = (init.method ?? 'GET').toUpperCase();
  const isMutating = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

  let xsrfToken: string | null = isMutating ? await ensureCsrfCookie(false) : readXsrfCookie();

  const normalizedBody: BodyInit | null | undefined =
    body === null || body === undefined
      ? body
      : isFormData || typeof body === 'string' || body instanceof Blob
        ? (body as BodyInit)
        : JSON.stringify(body);

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const executeFetch = (csrf: string | null) =>
    fetch(`${resolveApiBaseUrl()}${normalizedPath}`, {
      ...init,
      credentials: 'include',
      body: normalizedBody,
      headers: buildHeaders(options, isFormData, csrf),
    });

  let response = await executeFetch(xsrfToken);

  if (response.status === 419 && isMutating) {
    xsrfToken = await ensureCsrfCookie(true);
    response = await executeFetch(xsrfToken);
  }

  const payload = (await response.json()) as ApiResponse<T> | ApiErrorResponse;

  if (!response.ok || !payload.success) {
    const err = payload as ApiErrorResponse & { error?: Record<string, unknown> };
    throw new ApiClientError(
      response.status,
      err.error?.code ?? 'UNKNOWN_ERROR',
      err.error?.message ?? 'Unexpected API error.',
      err.error?.fields,
      err.error as Record<string, unknown> | undefined,
    );
  }

  return payload;
}

export async function apiPaginatedRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<PaginatedResponse<T>> {
  const res = await apiRequest<T[]>(path, options);
  return res as unknown as PaginatedResponse<T>;
}

export async function downloadProtectedFile(
  path: string,
  filename: string,
  options: Pick<ApiRequestOptions, 'token' | 'universityId'>,
): Promise<void> {
  if (IS_DEMO_MODE) {
    triggerAdminDemoDownload(filename);
    return;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = buildHeaders(options, true);
  const res = await fetch(`${resolveApiBaseUrl()}${normalizedPath}`, {
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ApiClientError(res.status, 'DOWNLOAD_FAILED', 'Unable to download private file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatTimestamp(
  iso: string | null | undefined,
  timeZone: string = UNICHAT_CONFIG.defaultDisplayTimezone,
): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}
