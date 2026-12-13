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
import { DEMO_ADMIN_TOKEN } from '@/lib/api/demoApi';
import {
  sendAdminPresenceDisconnectBeacon,
  sendAdminPresenceHeartbeat,
} from '@/lib/presence';

export type ThemeMode = 'light' | 'dark';

export interface AdminMembership {
  id: string;
  university_id: string;
  university?: {
    id: string;
    code: string;
    slug: string;
    name: string;
    short_name: string | null;
  };
  role: string | null;
  additional_roles?: string[];
  status: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  is_super_admin: boolean;
  preferred_timezone: string;
}

interface AdminAuthContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  token: string | null;
  user: AdminUser | null;
  memberships: AdminMembership[];
  activeUniversityId: string | null;
  activeMembership: AdminMembership | null;
  setActiveUniversityId: (id: string) => void;
  isLoading: boolean;
  canAccessSuperAdmin: boolean;
  canAccessUniversityAdmin: boolean;
  canAccessTeacher: boolean;
  loginWithToken: (token: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const TOKEN_KEY = 'unichat_admin_token';
const UNIV_KEY = 'unichat_admin_university_id';
const THEME_KEY = 'unichat_admin_theme';

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>('light');

  useEffect(() => {
    setMounted(true);
  }, []);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [memberships, setMemberships] = useState<AdminMembership[]>([]);
  const [activeUniversityId, setActiveUniversityIdState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applyTheme = useCallback((next: ThemeMode) => {
    setTheme(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_KEY, next);
    }
  }, []);

  const setActiveUniversityId = useCallback((id: string) => {
    setActiveUniversityIdState(id);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(UNIV_KEY, id);
    }
  }, []);

  const fetchMe = useCallback(
    async (authToken: string) => {
      try {
        const res = await apiRequest<{ user: AdminUser; memberships: AdminMembership[] }>(
          '/auth/me',
          { token: authToken },
        );
        setUser(res.data.user);
        setMemberships(res.data.memberships);

        const storedUniv =
          typeof window !== 'undefined' ? window.localStorage.getItem(UNIV_KEY) : null;
        const staffMemberships = res.data.memberships.filter(
          (m) =>
            m.status === 'approved' &&
            ['university_admin', 'department_admin', 'teacher'].includes(m.role ?? ''),
        );
        const chosen =
          staffMemberships.find((m) => m.university_id === storedUniv) ??
          staffMemberships[0] ??
          res.data.memberships[0] ??
          null;

        if (chosen) {
          setActiveUniversityId(chosen.university_id);
        }
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem(TOKEN_KEY);
          }
          setToken(null);
          setUser(null);
          setMemberships([]);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [setActiveUniversityId],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = window.localStorage.getItem(THEME_KEY) as ThemeMode | null;
    if (savedTheme === 'dark' || savedTheme === 'light') {
      applyTheme(savedTheme);
    }
    const savedToken = window.localStorage.getItem(TOKEN_KEY);
    if (savedToken) {
      setToken(savedToken);
      void fetchMe(savedToken);
    } else if (IS_DEMO_MODE && window.sessionStorage.getItem('unichat_admin_demo_signed_out') !== '1') {
      window.localStorage.setItem(TOKEN_KEY, DEMO_ADMIN_TOKEN);
      setToken(DEMO_ADMIN_TOKEN);
      void fetchMe(DEMO_ADMIN_TOKEN);
    } else {
      setIsLoading(false);
    }
  }, [applyTheme, fetchMe]);

  // Multi-device real presence heartbeat for Teacher & Admin portals
  useEffect(() => {
    if (!token || !activeUniversityId || !user) return;
    let active = true;

    const ping = (status: 'online' | 'away') => {
      if (!active) return;
      void sendAdminPresenceHeartbeat(token, activeUniversityId, status).catch(() => {});
    };

    ping(document.hidden ? 'away' : 'online');
    const intervalId = window.setInterval(() => {
      if (navigator.onLine) {
        ping(document.hidden ? 'away' : 'online');
      }
    }, 25_000);

    const handleVisibility = () => {
      if (navigator.onLine) ping(document.hidden ? 'away' : 'online');
    };
    const handleOnline = () => ping(document.hidden ? 'away' : 'online');
    const handleUnload = () => sendAdminPresenceDisconnectBeacon(token, activeUniversityId);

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
        window.localStorage.setItem(TOKEN_KEY, newToken);
      }
      setToken(newToken);
      setIsLoading(true);
      await fetchMe(newToken);
    },
    [fetchMe],
  );

  const refreshProfile = useCallback(async () => {
    if (token) await fetchMe(token);
  }, [token, fetchMe]);

  const signOut = useCallback(async () => {
    if (token && activeUniversityId) {
      sendAdminPresenceDisconnectBeacon(token, activeUniversityId);
    }
    if (token) {
      try {
        await apiRequest('/auth/logout', { method: 'POST', token });
      } catch {
        // continue local cleanup
      }
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(UNIV_KEY);
    }
    setToken(null);
    setUser(null);
    setMemberships([]);
    setActiveUniversityIdState(null);
  }, [token, activeUniversityId]);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.university_id === activeUniversityId) ?? null,
    [memberships, activeUniversityId],
  );

  const canAccessSuperAdmin = Boolean(user?.is_super_admin);

  const canAccessUniversityAdmin = useMemo(() => {
    if (user?.is_super_admin) return true;
    return memberships.some(
      (m) =>
        m.status === 'approved' &&
        (m.role === 'university_admin' || m.role === 'department_admin'),
    );
  }, [user, memberships]);

  const canAccessTeacher = useMemo(() => {
    if (user?.is_super_admin) return true;
    return memberships.some(
      (m) =>
        m.status === 'approved' &&
        (m.role === 'teacher' || m.role === 'university_admin' || m.role === 'department_admin'),
    );
  }, [user, memberships]);

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      theme,
      toggleTheme: () => applyTheme(theme === 'dark' ? 'light' : 'dark'),
      token,
      user,
      memberships,
      activeUniversityId,
      activeMembership,
      setActiveUniversityId,
      isLoading,
      canAccessSuperAdmin,
      canAccessUniversityAdmin,
      canAccessTeacher,
      loginWithToken,
      refreshProfile,
      signOut,
    }),
    [
      theme,
      applyTheme,
      token,
      user,
      memberships,
      activeUniversityId,
      activeMembership,
      setActiveUniversityId,
      isLoading,
      canAccessSuperAdmin,
      canAccessUniversityAdmin,
      canAccessTeacher,
      loginWithToken,
      refreshProfile,
      signOut,
    ],
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {mounted ? children : null}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
