'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CalendarDays,
  CheckCheck,
  Home,
  Languages,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  ShieldAlert,
  Sun,
  UserCircle2,
  Users,
} from 'lucide-react';
import { useApp } from '@/providers/AppProviders';
import { apiPaginatedRequest, apiRequest } from '@/lib/api/client';
import type { UserNotificationItem } from '@/lib/api/types';
import { AvatarBadge, Badge, Button, cn } from '@/components/ui/Primitives';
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
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isLoadingAuth && !token) {
      router.replace('/login');
    }
  }, [isLoadingAuth, token, router]);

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
      // keep previous list on transient error
    } finally {
      setNotifLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    if (notifOpen) {
      void loadNotifications();
    }
  }, [notifOpen, loadNotifications]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const handleMarkNotificationRead = async (id: string) => {
    if (!token) return;
    try {
      await apiRequest(`/notifications/${id}/read`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
      });
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
        ),
      );
      void refreshUnreadNotifications();
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    try {
      await apiRequest('/notifications/read-all', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: activeUniversityId ? { university_id: activeUniversityId } : {},
      });
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })),
      );
      void refreshUnreadNotifications();
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  if (isLoadingAuth || !token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)]">
        <div className="flex flex-col items-center gap-3">
          <UniChatLogo size={46} className="drop-shadow-xs" />
          <p className="text-sm font-medium text-[var(--uc-text-secondary)]">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  const navItems = [
    { href: '/', label: t.nav.home, icon: Home },
    { href: '/chats', label: t.nav.chats, icon: MessageSquare },
    { href: '/groups', label: t.nav.groups, icon: Users },
    { href: '/notices', label: t.nav.notices, icon: Megaphone },
    { href: '/planner', label: t.nav.planner, icon: CalendarDays },
    { href: '/profile', label: t.nav.profile, icon: UserCircle2 },
  ];

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  return (
    <div className="flex min-h-screen bg-[var(--uc-bg)] text-[var(--uc-text)]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--uc-border)] lg:bg-[var(--uc-surface)]">
        <div className="flex h-16 items-center gap-2.5 border-b border-[var(--uc-border)] px-5">
          <UniChatLogo size={36} className="shrink-0 drop-shadow-2xs" />
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight">{t.appName}</p>
            <p className="truncate text-[11px] text-[var(--uc-text-muted)]">
              {activeMembership?.university?.short_name ?? activeMembership?.university?.code ?? 'Campus'}
            </p>
          </div>
        </div>

        {/* Multi-University Context Switcher */}
        {memberships.length > 0 ? (
          <div className="border-b border-[var(--uc-border)] p-3.5">
            <label
              htmlFor="desktop-university-switcher"
              className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--uc-text-muted)]"
            >
              <Building2 className="h-3.5 w-3.5" />
              {t.common.switchUniversity}
            </label>
            <select
              id="desktop-university-switcher"
              value={activeUniversityId ?? ''}
              onChange={(e) => setActiveUniversityId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-2.5 text-xs font-medium text-[var(--uc-text)] focus:border-[var(--uc-brand)] focus:outline-none"
            >
              {memberships.map((m) => (
                <option key={m.id} value={m.university_id}>
                  {m.university?.short_name ?? m.university?.name ?? m.university_id} ({m.role ?? m.status})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                    : 'text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--uc-border)] p-3.5">
          <div className="flex items-center gap-2.5">
            <AvatarBadge name={user?.name ?? 'Student'} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-[var(--uc-text-muted)]">{user?.email}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="mt-2.5 w-full justify-start text-[var(--uc-text-muted)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t.common.signOut}
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--uc-border)] bg-[var(--uc-surface)]/95 px-4 backdrop-blur-xs lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <UniChatLogo size={32} className="shrink-0 lg:hidden" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold lg:text-base">
                {navItems.find((item) => isActive(item.href))?.label ?? t.appName}
              </p>
              {activeMembership?.university ? (
                <p className="hidden truncate text-xs text-[var(--uc-text-muted)] sm:block">
                  {activeMembership.university.name}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Compact Mobile University Switcher */}
            {memberships.length > 1 ? (
              <select
                aria-label={t.common.switchUniversity}
                value={activeUniversityId ?? ''}
                onChange={(e) => setActiveUniversityId(e.target.value)}
                className="h-8 max-w-[120px] rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-2 text-xs font-medium lg:hidden"
              >
                {memberships.map((m) => (
                  <option key={m.id} value={m.university_id}>
                    {m.university?.short_name ?? m.university?.code ?? 'Univ'}
                  </option>
                ))}
              </select>
            ) : null}

            {/* Language Switcher EN / বাং */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLocale(locale === 'en' ? 'bn' : 'en')}
              aria-label="Toggle language"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{locale === 'en' ? 'বাং' : 'EN'}</span>
            </Button>

            {/* Light / Dark Theme Switcher */}
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="px-2.5"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {/* Live Notification Center Popover */}
            <div className="relative" ref={notifRef}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative px-2.5"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                ) : null}
              </Button>

              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] shadow-xl">
                  <div className="flex items-center justify-between border-b border-[var(--uc-border)] px-4 py-3">
                    <p className="text-sm font-semibold">Notifications</p>
                    <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
                      <CheckCheck className="h-3.5 w-3.5" />
                      Read all
                    </Button>
                  </div>
                  <div className="max-h-96 divide-y divide-[var(--uc-border)] overflow-y-auto">
                    {notifLoading ? (
                      <p className="p-4 text-center text-xs text-[var(--uc-text-muted)]">
                        {t.common.loading}
                      </p>
                    ) : notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                        {t.common.noResults}
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleMarkNotificationRead(item.id)}
                          className={cn(
                            'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-[var(--uc-surface-subtle)] cursor-pointer',
                            !item.read_at && 'bg-[var(--uc-brand-soft)]/50',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[var(--uc-text)]">
                              {item.title}
                            </span>
                            {!item.read_at ? (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--uc-brand)]" />
                            ) : null}
                          </div>
                          <p className="line-clamp-2 text-xs text-[var(--uc-text-secondary)]">
                            {item.body}
                          </p>
                          <span className="text-[11px] text-[var(--uc-text-muted)]">
                            {formatUtcTimestamp(item.created_at, tz)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Pending Verification Banner if active membership is awaiting admin approval */}
        {activeMembership && activeMembership.status !== 'approved' ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200 lg:px-6">
            <div className="mx-auto flex max-w-7xl items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                Your membership at <strong>{activeMembership.university?.name}</strong> is currently{' '}
                <Badge tone="warning">{activeMembership.status}</Badge>. Full academic groups,
                messaging, and notices unlock automatically once your university administrator
                approves your verification request.
              </span>
            </div>
          </div>
        ) : null}

        {/* Page Body */}
        <main
          className={cn(
            'flex-1 pb-20 lg:pb-6',
            fullBleed ? 'flex flex-col overflow-hidden' : 'mx-auto w-full max-w-7xl p-4 lg:p-6',
          )}
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-[var(--uc-border)] bg-[var(--uc-surface)]/95 backdrop-blur-xs lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors',
                active ? 'text-[var(--uc-brand)]' : 'text-[var(--uc-text-muted)]',
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-[54px] truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
