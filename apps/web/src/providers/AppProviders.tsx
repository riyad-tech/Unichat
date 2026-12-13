'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, ApiClientError, IS_DEMO_MODE } from '@/lib/api/client';
import { DEMO_WEB_TOKEN } from '@/lib/api/demoApi';
import { MESSAGES, type Locale, type TranslationDictionary } from '@/lib/i18n/messages';
import { sendPresenceDisconnectBeacon, sendPresenceHeartbeat } from '@/lib/realtime/presence';

export type ThemeMode = 'light' | 'dark';

export interface AuthMembership {
  id: string;
  university_id: string;
  university?: {
    id: string;
    code: string;
    slug: string;
    name: string;
    short_name: string | null;
    default_timezone?: string;
  };
  role: string | null;
  additional_roles?: string[];
  status: string;
  student_profile?: {
    student_id: string;
    department_id: string;
    program_id: string | null;
    batch_code: string | null;
    section_code: string | null;
  } | null;
  teacher_profile?: {
    employee_id: string;
    department_id: string;
    designation: string;
    office_room: string | null;
  } | null;
  latest_verification_request?: {
    id: string;
    status: string;
    requested_role_slug: string;
    review_notes: string | null;
    reviewed_at: string | null;
  } | null;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  is_super_admin: boolean;
  preferred_timezone: string;
  email_verified_at?: string | null;
  last_login_at?: string | null;
}

interface AppContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TranslationDictionary;
  token: string | null;
  user: AuthUser | null;
  memberships: AuthMembership[];
  activeUniversityId: string | null;
  activeMembership: AuthMembership | null;
  setActiveUniversityId: (id: string) => void;
  isLoadingAuth: boolean;
  unreadNotifications: number;
  refreshUnreadNotifications: () => Promise<void>;
  loginWithToken: (token: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const TOKEN_STORAGE_KEY = 'unichat_auth_token';
const UNIV_STORAGE_KEY = 'unichat_active_university_id';
const THEME_STORAGE_KEY = 'unichat_theme';
const LOCALE_STORAGE_KEY = 'unichat_locale';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [theme, setThemeState] = useState<ThemeMode>('light');

  useEffect(() => {
    setMounted(true);
  }, []);
  const [locale, setLocaleState] = useState<Locale>('en');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [memberships, setMemberships] = useState<AuthMembership[]>([]);
  const [activeUniversityId, setActiveUniversityIdState] = useState<string | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const applyTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    }
  }, []);

  const setActiveUniversityId = useCallback((id: string) => {
    setActiveUniversityIdState(id);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(UNIV_STORAGE_KEY, id);
    }
  }, []);

  const fetchProfile = useCallback(
    async (authToken: string) => {
      try {
        const res = await apiRequest<{ user: AuthUser; memberships: AuthMembership[] }>('/auth/me', {
          token: authToken,
        });
        setUser(res.data.user);
        setMemberships(res.data.memberships);

        const storedUniv =
          typeof window !== 'undefined' ? window.localStorage.getItem(UNIV_STORAGE_KEY) : null;
        const approved = res.data.memberships.filter((m) => m.status === 'approved');
        const chosen =
          approved.find((m) => m.university_id === storedUniv) ??
          approved[0] ??
          res.data.memberships[0] ??
          null;

        if (chosen) {
          setActiveUniversityId(chosen.university_id);
        }
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem(TOKEN_STORAGE_KEY);
          }
          setToken(null);
          setUser(null);
          setMemberships([]);
        }
      } finally {
        setIsLoadingAuth(false);
      }
    },
    [setActiveUniversityId],
  );

  const refreshUnreadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ total_unread: number }>('/notifications/unread-count', {
        token,
        universityId: activeUniversityId,
      });
      setUnreadNotifications(res.data.total_unread);
    } catch {
      // Non-blocking badge update
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    if (savedTheme === 'dark' || savedTheme === 'light') {
      applyTheme(savedTheme);
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      applyTheme('dark');
    }

    const savedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY) as Locale | null;
    if (savedLocale === 'en' || savedLocale === 'bn') {
      setLocale(savedLocale);
    }

    const savedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (savedToken) {
      setToken(savedToken);
      void fetchProfile(savedToken);
    } else if (IS_DEMO_MODE && window.sessionStorage.getItem('unichat_demo_signed_out') !== '1') {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, DEMO_WEB_TOKEN);
      setToken(DEMO_WEB_TOKEN);
      void fetchProfile(DEMO_WEB_TOKEN);
    } else {
      setIsLoadingAuth(false);
    }
  }, [applyTheme, fetchProfile, setLocale]);

  useEffect(() => {
    if (token && user) {
      void refreshUnreadNotifications();
    }
  }, [token, user, activeUniversityId, refreshUnreadNotifications]);

  // Global multi-device connection-backed presence heartbeat (foreground/background/network/unload)
  useEffect(() => {
    if (!token || !activeUniversityId || !user) return;
    let active = true;

    const ping = (status: 'online' | 'away') => {
      if (!active) return;
      void sendPresenceHeartbeat(token, activeUniversityId, status).catch(() => {});
    };

    ping(document.hidden ? 'away' : 'online');
    const intervalId = window.setInterval(() => {
      if (navigator.onLine) {
        ping(document.hidden ? 'away' : 'online');
      }
    }, 25_000);

    const handleVisibility = () => {
      if (navigator.onLine) {
        ping(document.hidden ? 'away' : 'online');
      }
    };
    const handleOnline = () => ping(document.hidden ? 'away' : 'online');
    const handleUnload = () => sendPresenceDisconnectBeacon(token, activeUniversityId);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [token, activeUniversityId, user]);

  const loginWithToken = useCallback(
    async (newToken: string) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
      }
      setToken(newToken);
      setIsLoadingAuth(true);
      await fetchProfile(newToken);
    },
    [fetchProfile],
  );

  const refreshProfile = useCallback(async () => {
    if (token) {
      await fetchProfile(token);
    }
  }, [token, fetchProfile]);

  const signOut = useCallback(async () => {
    if (token && activeUniversityId) {
      sendPresenceDisconnectBeacon(token, activeUniversityId);
    }
    if (token) {
      try {
        await apiRequest('/auth/logout', { method: 'POST', token });
      } catch {
        // Proceed with local session clear
      }
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(UNIV_STORAGE_KEY);
    }
    setToken(null);
    setUser(null);
    setMemberships([]);
    setActiveUniversityIdState(null);
    setUnreadNotifications(0);
  }, [token, activeUniversityId]);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.university_id === activeUniversityId) ?? null,
    [memberships, activeUniversityId],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      setTheme: applyTheme,
      toggleTheme: () => applyTheme(theme === 'dark' ? 'light' : 'dark'),
      locale,
      setLocale,
      t: MESSAGES[locale],
      token,
      user,
      memberships,
      activeUniversityId,
      activeMembership,
      setActiveUniversityId,
      isLoadingAuth,
      unreadNotifications,
      refreshUnreadNotifications,
      loginWithToken,
      refreshProfile,
      signOut,
    }),
    [
      theme,
      applyTheme,
      locale,
      setLocale,
      token,
      user,
      memberships,
      activeUniversityId,
      activeMembership,
      setActiveUniversityId,
      isLoadingAuth,
      unreadNotifications,
      refreshUnreadNotifications,
      loginWithToken,
      refreshProfile,
      signOut,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {mounted ? children : null}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProviders');
  }
  return ctx;
}
