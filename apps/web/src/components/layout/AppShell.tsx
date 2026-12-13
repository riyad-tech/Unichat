'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  Clock3,
  Home,
  Languages,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '@/providers/AppProviders';
import { apiPaginatedRequest, apiRequest, IS_DEMO_MODE } from '@/lib/api/client';
import type { UserNotificationItem } from '@/lib/api/types';
import { AvatarBadge, Badge, Button, Keycap, cn } from '@/components/ui/Primitives';
import { UniChatLogo } from '@/components/ui/UniChatLogo';
import { formatUtcTimestamp } from '@/lib/time/format';
import { createUniChatEcho } from '@/lib/realtime/echo';

interface AppShellProps {
  children: ReactNode;
  fullBleed?: boolean;
}

export function AppShell({ children, fullBleed = false }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    locale,
    setLocale,
    t,
    token,
    user,
    memberships,
    activeUniversityId,
    activeMembership,
    setActiveUniversityId,
    isLoadingAuth,
    unreadNotifications,
    refreshUnreadNotifications,
    signOut,
  } = useApp();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const [notifLoading, setNotifLoading] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isLoadingAuth && !token) {
      router.replace('/login');
    }
  }, [isLoadingAuth, token, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((p) => !p);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!token || !user || !activeUniversityId) return;
    const echo = createUniChatEcho(token, activeUniversityId);
    if (!echo) return;

    const channelName = `university.${activeUniversityId}.user.${user.id}`;
    const channel = echo.private(channelName);
    channel.listen('.notification.created', () => {
      void refreshUnreadNotifications();
    });

    return () => {
      echo.leave(channelName);
      echo.disconnect();
    };
  }, [token, user, activeUniversityId, refreshUnreadNotifications]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    setNotifLoading(true);
    try {
      const res = await apiPaginatedRequest<UserNotificationItem>('/notifications?per_page=10', {
        token,
        universityId: activeUniversityId,
      });
      setNotifications(res.data);
    } catch {
      // keep previous list
    } finally {
      setNotifLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    if (notifOpen) void loadNotifications();
  }, [notifOpen, loadNotifications]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleMarkAllRead = async () => {
    if (!token) return;
    try {
      await apiRequest('/notifications/read-all', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
      });
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })),
      );
      await refreshUnreadNotifications();
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = async (item: UserNotificationItem) => {
    if (!item.read_at && token) {
      try {
        await apiRequest(`/notifications/${item.id}/read`, {
          method: 'POST',
          token,
          universityId: activeUniversityId,
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n)),
        );
        void refreshUnreadNotifications();
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    const data = item.data_json ?? {};
    const nType = item.notification_type ?? '';
    if (typeof data.conversation_id === 'string') {
      router.push(`/chats?conversation=${data.conversation_id}`);
    } else if (nType.includes('notice') || typeof data.notice_id === 'string') {
      router.push('/notices');
    } else if (nType.includes('routine')) {
      router.push('/routine');
    } else if (nType.includes('deadline') || nType.includes('reminder')) {
      router.push('/planner');
    } else if (nType.includes('group')) {
      router.push('/groups');
    }
  };

  const navItems = useMemo(
    () => [
      { href: '/', label: t.nav.home, icon: Home, keywords: 'home dashboard overview' },
      { href: '/routine', label: t.nav.routine, icon: Clock3, keywords: 'routine timetable class schedule' },
      { href: '/chats', label: t.nav.chats, icon: MessageSquare, keywords: 'chats messages inbox teachers' },
      { href: '/notices', label: t.nav.notices, icon: Megaphone, keywords: 'notices announcements exams' },
      { href: '/tasks', label: t.nav.tasks, icon: ClipboardCheck, keywords: 'tasks assignments quizzes presentations grading submit' },
      { href: '/groups', label: t.nav.groups, icon: Users, keywords: 'groups courses sections communities' },
      { href: '/planner', label: t.nav.planner, icon: CalendarDays, keywords: 'planner calendar deadlines' },
    ],
    [t],
  );

  const mobilePrimaryTabs = useMemo(
    () => [
      { href: '/', label: t.nav.home, icon: Home },
      { href: '/chats', label: t.nav.chats, icon: MessageSquare },
      { href: '/notices', label: t.nav.notices, icon: Megaphone },
      { href: '/routine', label: t.nav.routine, icon: Clock3 },
    ],
    [t],
  );

  const filteredCmdItems = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const list = [
      ...navItems,
      { href: '/profile', label: t.nav.profile, icon: UserCircle2, keywords: 'profile settings privacy' },
    ];
    if (!q) return list;
    return list.filter(
      (item) => item.label.toLowerCase().includes(q) || item.keywords.includes(q),
    );
  }, [navItems, cmdQuery, t.nav.profile]);

  if (isLoadingAuth || (!token && !isLoadingAuth)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)]">
        <div className="flex items-center gap-3 text-[13px] text-[var(--uc-text-secondary)]">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--uc-brand)] border-t-transparent" />
          <span>{t.common.loading}</span>
        </div>
      </div>
    );
  }

  const membershipPending = activeMembership && activeMembership.status !== 'approved';

  return (
    <div className="flex min-h-screen bg-[var(--uc-bg)] text-[var(--uc-text)] lg:h-screen lg:overflow-hidden lg:p-3 lg:gap-3">
      {/* ================================================================
          COLUMN 1 (DESKTOP): SLIM FLOATING WHITE ICON RAIL (Reference UI)
          ================================================================ */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:w-[68px] lg:shrink-0 lg:flex-col lg:items-center lg:justify-between rounded-[24px] bg-[var(--uc-surface)] py-4 shadow-[var(--uc-shadow-sm)] border border-[var(--uc-border)]/70"
      >
        {/* Top Brand Circle */}
        <Link
          href="/"
          title="UniChat"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)] shadow-xs transition-transform hover:scale-105"
        >
          <UniChatLogo size={24} />
        </Link>

        {/* Middle Centered Circular Navigation Stack */}
        <nav className="flex flex-col items-center gap-2.5 w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <div key={item.href} className="group relative flex w-full items-center justify-center">
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 h-5 w-[3px] rounded-r-full bg-[var(--uc-ink-solid)]"
                  />
                ) : null}
                <Link
                  href={item.href}
                  aria-label={item.label}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-full transition-all duration-150',
                    active
                      ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)] shadow-sm'
                      : 'text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)]',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2 : 1.75} />
                </Link>
                {/* Hover Label Tooltip */}
                <span className="pointer-events-none absolute left-[64px] z-50 whitespace-nowrap rounded-lg bg-[var(--uc-ink-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--uc-ink-solid-text)] opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                  {item.label}
                </span>
              </div>
            );
          })}
        </nav>

        {/* Bottom Utility Stack: Notifications, Theme, Settings, Profile Avatar */}
        <div className="flex flex-col items-center gap-2.5">
          {/* Quick Search Trigger */}
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            title="Quick Jump (⌘K)"
            aria-label="Quick Jump"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] transition-colors cursor-pointer"
          >
            <Search className="h-[17px] w-[17px]" />
          </button>

          {/* Notifications Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((p) => !p)}
              title="Notifications"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] transition-colors cursor-pointer"
            >
              <Bell className="h-[17px] w-[17px]" />
              {unreadNotifications > 0 ? (
                <span className="absolute right-1.5 top-1.5 flex h-2.5 w-2.5 rounded-full bg-[var(--uc-brand)] ring-2 ring-[var(--uc-surface)]" />
              ) : null}
            </button>

            {notifOpen ? (
              <div className="fixed left-[84px] bottom-20 z-50 w-80 sm:w-96 overflow-hidden rounded-[22px] border border-[var(--uc-border)] bg-[var(--uc-surface-elevated)] shadow-[var(--uc-shadow-md)] uc-enter">
                <div className="flex items-center justify-between border-b border-[var(--uc-border)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold">Notifications</span>
                    {unreadNotifications > 0 ? (
                      <Badge tone="brand">{unreadNotifications}</Badge>
                    ) : null}
                  </div>
                  {unreadNotifications > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--uc-brand)] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  ) : null}
                </div>
                <div className="max-h-80 divide-y divide-[var(--uc-border)] overflow-y-auto">
                  {notifLoading ? (
                    <div className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                      {t.common.loading}
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[var(--uc-text-muted)]">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => void handleNotificationClick(n)}
                        className={cn(
                          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--uc-surface-subtle)] cursor-pointer',
                          !n.read_at && 'bg-[var(--uc-brand-soft)]/50',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                            n.read_at ? 'bg-transparent' : 'bg-[var(--uc-brand)]',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[var(--uc-text)]">
                            {n.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-[var(--uc-text-secondary)]">
                            {n.body}
                          </p>
                          <p className="mt-1 font-mono-meta text-[10px] text-[var(--uc-text-muted)]">
                            {formatUtcTimestamp(n.created_at, user?.preferred_timezone ?? 'Asia/Dhaka')}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-[17px] w-[17px]" /> : <Moon className="h-[17px] w-[17px]" />}
          </button>

          {/* Settings Link */}
          <Link
            href="/profile"
            title={t.nav.profile}
            aria-label={t.nav.profile}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full transition-colors',
              pathname.startsWith('/profile')
                ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                : 'text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)]',
            )}
          >
            <Settings className="h-[17px] w-[17px]" />
          </Link>

          {/* Profile Avatar Popover */}
          <div className="relative pt-1" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((p) => !p)}
              aria-label="Account menu"
              className="rounded-full ring-2 ring-transparent hover:ring-[var(--uc-brand)] transition-all cursor-pointer"
            >
              <AvatarBadge name={user?.name ?? 'S'} size="md" />
            </button>

            {profileMenuOpen ? (
              <div className="fixed left-[84px] bottom-4 z-50 w-64 overflow-hidden rounded-[22px] border border-[var(--uc-border)] bg-[var(--uc-surface-elevated)] p-2 shadow-[var(--uc-shadow-md)] uc-enter">
                <div className="border-b border-[var(--uc-border)] px-3 py-2.5">
                  <p className="truncate text-[13px] font-semibold text-[var(--uc-text)]">
                    {user?.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--uc-text-muted)]">{user?.email}</p>
                </div>

                {/* University Switcher inside Account Menu */}
                {memberships.length > 0 ? (
                  <div className="border-b border-[var(--uc-border)] px-3 py-2">
                    <p className="mb-1 text-[10.5px] font-medium text-[var(--uc-text-muted)]">
                      University
                    </p>
                    <select
                      aria-label="Active university"
                      value={activeUniversityId ?? ''}
                      onChange={(e) => setActiveUniversityId(e.target.value)}
                      className="w-full rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-2 py-1 text-xs font-medium text-[var(--uc-text)] focus:outline-none"
                    >
                      {memberships.map((m) => (
                        <option key={m.university_id} value={m.university_id}>
                          {m.university?.short_name || m.university?.code || 'University'}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {IS_DEMO_MODE ? (
                  <div className="border-b border-[var(--uc-border)] py-1.5">
                    <p className="px-3 pb-1 text-[10.5px] font-medium text-[var(--uc-text-muted)]">
                      Switch Portal (Live Demo)
                    </p>
                    <a
                      href={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/admin/teacher/`}
                      className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
                    >
                      <span>Teacher Portal</span>
                      <span className="text-[10px] text-[var(--uc-brand)]">Open →</span>
                    </a>
                    <a
                      href={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/admin/university-admin/`}
                      className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
                    >
                      <span>University Admin</span>
                      <span className="text-[10px] text-[var(--uc-brand)]">Open →</span>
                    </a>
                    <a
                      href={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/admin/super-admin/`}
                      className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
                    >
                      <span>Super Admin</span>
                      <span className="text-[10px] text-[var(--uc-brand)]">Open →</span>
                    </a>
                  </div>
                ) : null}

                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setLocale(locale === 'en' ? 'bn' : 'en')}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Languages className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                      Language
                    </span>
                    <span className="text-[11px] text-[var(--uc-brand)]">
                      {locale === 'en' ? 'বাংলা' : 'English'}
                    </span>
                  </button>
                  <Link
                    href="/profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
                  >
                    <UserCircle2 className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                    {t.nav.profile}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void signOut().then(() => router.replace('/login'));
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/8 dark:text-rose-400 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t.common.signOut}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      {/* ================================================================
          MAIN AREA (Mobile Topbar + Content Workspace)
          ================================================================ */}
      <div className="flex min-w-0 flex-1 flex-col lg:overflow-hidden">
        {/* Mobile Top Bar (hidden on desktop) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-surface)]/95 px-4 backdrop-blur-md lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]">
              <UniChatLogo size={18} />
            </span>
            <span className="text-[14px] font-semibold tracking-tight">{t.appName}</span>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLocale(locale === 'en' ? 'bn' : 'en')}
              className="rounded-full bg-[var(--uc-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--uc-text-secondary)] cursor-pointer"
            >
              {locale === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              href="/profile"
              className="flex h-8 w-8 items-center justify-center rounded-full"
            >
              <AvatarBadge name={user?.name ?? 'S'} size="sm" />
            </Link>
          </div>
        </header>

        {/* Compact Floating Utility Bar on non-fullBleed Desktop pages */}
        {!fullBleed ? (
          <header className="hidden lg:flex h-12 shrink-0 items-center justify-between gap-3 px-2 mb-2">
            <div className="flex items-center gap-2.5">
              {memberships.length > 0 ? (
                <div className="flex items-center gap-1.5 rounded-full bg-[var(--uc-surface)] px-3 py-1.5 text-xs shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70">
                  <Building2 className="h-3.5 w-3.5 text-[var(--uc-brand)]" />
                  <select
                    aria-label="Active university"
                    value={activeUniversityId ?? ''}
                    onChange={(e) => setActiveUniversityId(e.target.value)}
                    className="max-w-[200px] truncate bg-transparent font-medium text-[var(--uc-text)] focus:outline-none cursor-pointer"
                  >
                    {memberships.map((m) => (
                      <option key={m.university_id} value={m.university_id}>
                        {m.university?.short_name || m.university?.code || 'University'}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {activeMembership?.student_profile?.student_id ? (
                <span className="font-mono-meta text-xs text-[var(--uc-text-muted)]">
                  ID {activeMembership.student_profile.student_id}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="flex h-9 w-64 items-center justify-between rounded-full bg-[var(--uc-surface)] px-3.5 text-xs text-[var(--uc-text-muted)] shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70 hover:border-[var(--uc-border-strong)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Search className="h-3.5 w-3.5" />
                  Quick jump...
                </span>
                <Keycap>⌘K</Keycap>
              </button>

              <button
                type="button"
                onClick={() => setLocale(locale === 'en' ? 'bn' : 'en')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--uc-surface)] px-3.5 text-xs font-medium text-[var(--uc-text-secondary)] shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70 hover:text-[var(--uc-text)] cursor-pointer"
              >
                <Languages className="h-3.5 w-3.5" />
                {locale === 'en' ? 'বাংলা' : 'EN'}
              </button>
            </div>
          </header>
        ) : null}

        {membershipPending ? (
          <div className="mb-2 flex items-center gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              Your membership at{' '}
              <strong>{activeMembership.university?.name ?? 'your university'}</strong> is currently{' '}
              <strong>{activeMembership.status.replace(/_/g, ' ')}</strong>. Some academic features
              unlock automatically once approved.
            </span>
          </div>
        ) : null}

        <main
          className={cn(
            'min-w-0 flex-1',
            fullBleed
              ? 'h-full overflow-hidden pb-16 lg:pb-0'
              : 'overflow-y-auto px-4 py-4 pb-24 lg:px-2 lg:py-1 lg:pb-6',
          )}
        >
          {fullBleed ? (
            children
          ) : (
            <div className="mx-auto max-w-[1260px] uc-enter">{children}</div>
          )}
        </main>
      </div>

      {/* ================================================================
          MOBILE BOTTOM NAVIGATION (5 clean slots)
          ================================================================ */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--uc-border)] bg-[var(--uc-surface)]/95 px-2 py-1.5 backdrop-blur-md lg:hidden"
      >
        {mobilePrimaryTabs.map((item) => {
          const Icon = item.icon;
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-full px-3 py-1 text-[10.5px] font-medium transition-colors',
                active ? 'text-[var(--uc-brand)]' : 'text-[var(--uc-text-muted)]',
              )}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.1 : 1.75} />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className={cn(
            'flex flex-col items-center gap-0.5 rounded-full px-3 py-1 text-[10.5px] font-medium transition-colors cursor-pointer',
            mobileMoreOpen ? 'text-[var(--uc-brand)]' : 'text-[var(--uc-text-muted)]',
          )}
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" Drawer Sheet */}
      {mobileMoreOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-[24px] border-t border-[var(--uc-border)] bg-[var(--uc-surface)] p-4 pb-8 shadow-[var(--uc-shadow-md)] uc-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Workspace &amp; Account</p>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="rounded-full p-1 text-[var(--uc-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { href: '/tasks', label: t.nav.tasks, icon: ClipboardCheck },
                { href: '/groups', label: t.nav.groups, icon: Users },
                { href: '/planner', label: t.nav.planner, icon: CalendarDays },
                { href: '/profile', label: t.nav.profile, icon: UserCircle2 },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    className="flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--uc-surface-subtle)] p-3 text-xs font-medium text-[var(--uc-text)]"
                  >
                    <Icon className="h-5 w-5 text-[var(--uc-brand)]" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--uc-border)] pt-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{user?.name}</p>
                <p className="truncate text-[11px] text-[var(--uc-text-muted)]">{user?.email}</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMobileMoreOpen(false);
                  void signOut().then(() => router.replace('/login'));
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.common.signOut}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Global Command Palette (⌘K) */}
      {cmdOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-[14vh] backdrop-blur-[2px]"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-[22px] border border-[var(--uc-border)] bg-[var(--uc-surface-elevated)] shadow-[var(--uc-shadow-md)] uc-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--uc-border)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--uc-text-muted)]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to a section..."
                className="w-full bg-transparent text-sm text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] focus:outline-none"
              />
              <Keycap>ESC</Keycap>
            </div>
            <div className="max-h-72 overflow-y-auto p-2">
              {filteredCmdItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
                  No matching pages.
                </p>
              ) : (
                filteredCmdItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        setCmdQuery('');
                        router.push(item.href);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-[var(--uc-text-muted)]" />
                        {item.label}
                      </span>
                      <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                        {item.href}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
