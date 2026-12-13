'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  Clock3,
  FileWarning,
  GraduationCap,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAdminAuth } from '@/providers/AdminAuthProvider';
import { IS_DEMO_MODE } from '@/lib/api/client';
import { AvatarBadge, Badge, Button, Card, Keycap, cn } from '@/components/ui/Primitives';
import { UniChatLogo } from '@/components/ui/UniChatLogo';

export type PortalType = 'super_admin' | 'university_admin' | 'teacher';

interface NavLinkItem {
  href: string;
  label: string;
  icon: typeof BarChart3;
}

const PORTAL_NAV: Record<PortalType, NavLinkItem[]> = {
  super_admin: [
    { href: '/super-admin', label: 'Platform overview', icon: BarChart3 },
    { href: '/super-admin/universities', label: 'Universities', icon: Building2 },
    { href: '/super-admin/users', label: 'Global users', icon: Users },
    { href: '/super-admin/admins', label: 'Admin management', icon: Shield },
    { href: '/super-admin/logs', label: 'Audit & security logs', icon: Activity },
    { href: '/super-admin/reports', label: 'Reports & moderation', icon: FileWarning },
    { href: '/super-admin/settings', label: 'System configuration', icon: Settings },
  ],
  university_admin: [
    { href: '/university-admin', label: 'University overview', icon: BarChart3 },
    { href: '/university-admin/academics', label: 'Academics & courses', icon: Layers },
    { href: '/university-admin/routines', label: 'Academic routines', icon: Clock3 },
    { href: '/university-admin/people', label: 'Teachers & students', icon: Users },
    { href: '/university-admin/verifications', label: 'Verification queue', icon: UserCheck },
    { href: '/university-admin/groups', label: 'Academic groups', icon: GraduationCap },
    { href: '/university-admin/communications', label: 'Announcements & reports', icon: Megaphone },
  ],
  teacher: [
    { href: '/teacher', label: 'Faculty overview', icon: BookOpen },
    { href: '/teacher/chats', label: 'Student messages', icon: MessageSquare },
    { href: '/teacher/routine', label: 'Teaching routine', icon: Clock3 },
    { href: '/teacher/notices', label: 'Notices & read stats', icon: Megaphone },
    { href: '/teacher/assessments', label: 'Assessments & grading', icon: ClipboardCheck },
  ],
};

const PORTAL_META: Record<PortalType, { title: string; badge: string; home: string }> = {
  super_admin: { title: 'Super Admin', badge: 'Platform plane', home: '/super-admin' },
  university_admin: { title: 'University Admin', badge: 'Tenant isolated', home: '/university-admin' },
  teacher: { title: 'Faculty Workspace', badge: 'Teacher portal', home: '/teacher' },
};

export function PortalShell({
  portal,
  fullBleed = false,
  children,
}: {
  portal: PortalType;
  fullBleed?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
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
    signOut,
  } = useAdminAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isLoading && !token) {
      router.replace('/login');
    }
  }, [isLoading, token, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((p) => !p);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    if (profileOpen) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [profileOpen]);

  const navItems = PORTAL_NAV[portal];
  const meta = PORTAL_META[portal];

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter(
      (i) => i.label.toLowerCase().includes(q) || i.href.toLowerCase().includes(q),
    );
  }, [cmdQuery, navItems]);

  if (isLoading || !token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)]">
        <div className="flex items-center gap-3 text-[13px] text-[var(--uc-text-secondary)]">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--uc-brand)] border-t-transparent" />
          <span>Verifying workspace access...</span>
        </div>
      </div>
    );
  }

  const authorized =
    portal === 'super_admin'
      ? canAccessSuperAdmin
      : portal === 'university_admin'
        ? canAccessUniversityAdmin
        : canAccessTeacher;

  if (!authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)] p-4">
        <Card className="w-full max-w-md rounded-[24px] p-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="text-base font-semibold">Access restricted (403)</h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--uc-text-secondary)]">
            Your account does not hold the server-verified role required for{' '}
            <strong>{meta.title}</strong>.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="secondary" onClick={() => router.replace('/')}>
              Allowed workspace
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await signOut();
                router.replace('/login');
              }}
            >
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const eligibleTenantMemberships = memberships.filter((m) => {
    if (m.status !== 'approved') return false;
    if (portal === 'university_admin') {
      return m.role === 'university_admin' || m.role === 'department_admin';
    }
    return m.role === 'teacher' || m.role === 'university_admin' || m.role === 'department_admin';
  });

  const isNavActive = (href: string) =>
    href === meta.home ? pathname === href : pathname.startsWith(href);

  const portalSwitchers = [
    canAccessSuperAdmin ? { key: 'super_admin' as const, label: 'Super Admin', href: '/super-admin' } : null,
    canAccessUniversityAdmin
      ? { key: 'university_admin' as const, label: 'University Admin', href: '/university-admin' }
      : null,
    canAccessTeacher ? { key: 'teacher' as const, label: 'Teacher Portal', href: '/teacher' } : null,
  ].filter(Boolean) as Array<{ key: PortalType; label: string; href: string }>;

  return (
    <div className="flex min-h-screen bg-[var(--uc-bg)] text-[var(--uc-text)] lg:h-screen lg:overflow-hidden lg:p-3 lg:gap-3">
      {/* ================================================================
          COLUMN 1 (DESKTOP): SLIM FLOATING WHITE ICON RAIL (Identical to Student UI)
          ================================================================ */}
      <aside
        aria-label={`${meta.title} navigation`}
        className="hidden lg:flex lg:w-[68px] lg:shrink-0 lg:flex-col lg:items-center lg:justify-between rounded-[24px] bg-[var(--uc-surface)] py-4 shadow-[var(--uc-shadow-sm)] border border-[var(--uc-border)]/70"
      >
        {/* Top Brand Circle */}
        <Link
          href={meta.home}
          title={`UniChat · ${meta.title}`}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)] shadow-xs transition-transform hover:scale-105"
        >
          <UniChatLogo size={24} variant={portal} />
        </Link>

        {/* Middle Centered Circular Navigation Stack */}
        <nav className="flex flex-col items-center gap-2.5 w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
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
                {/* Floating Hover Label Tooltip */}
                <span className="pointer-events-none absolute left-[64px] z-50 whitespace-nowrap rounded-lg bg-[var(--uc-ink-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--uc-ink-solid-text)] opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                  {item.label}
                </span>
              </div>
            );
          })}
        </nav>

        {/* Bottom Utility Stack: Quick Search, Theme, Profile & Portal Switcher */}
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            title="Quick Jump (⌘K)"
            aria-label="Quick Jump"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] transition-colors cursor-pointer"
          >
            <Search className="h-[17px] w-[17px]" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-[17px] w-[17px]" />
            ) : (
              <Moon className="h-[17px] w-[17px]" />
            )}
          </button>

          {/* Profile & Portal Switcher Popover */}
          <div className="relative pt-1" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((p) => !p)}
              aria-label="Account & workspace menu"
              className="rounded-full ring-2 ring-transparent hover:ring-[var(--uc-brand)] transition-all cursor-pointer"
            >
              <AvatarBadge name={user?.name ?? 'A'} size="md" />
            </button>

            {profileOpen ? (
              <div className="fixed left-[84px] bottom-4 z-50 w-68 overflow-hidden rounded-[22px] border border-[var(--uc-border)] bg-[var(--uc-surface-elevated)] p-2 shadow-[var(--uc-shadow-md)] uc-enter">
                <div className="border-b border-[var(--uc-border)] px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[13px] font-semibold text-[var(--uc-text)]">
                      {user?.name}
                    </p>
                    <Badge tone="brand">{meta.title}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--uc-text-muted)]">
                    {user?.email}
                  </p>
                </div>

                {/* University Tenant Switcher */}
                {portal !== 'super_admin' && eligibleTenantMemberships.length > 0 ? (
                  <div className="border-b border-[var(--uc-border)] px-3 py-2">
                    <p className="mb-1 text-[10.5px] font-medium text-[var(--uc-text-muted)]">
                      Active University
                    </p>
                    <select
                      aria-label="Active university"
                      value={activeUniversityId ?? ''}
                      onChange={(e) => setActiveUniversityId(e.target.value)}
                      className="w-full rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-2 py-1.5 text-xs font-medium text-[var(--uc-text)] focus:outline-none"
                    >
                      {eligibleTenantMemberships.map((m) => (
                        <option key={m.university_id} value={m.university_id}>
                          {m.university?.short_name || m.university?.code || 'University'}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {/* Portal Switcher if user has multiple roles */}
                {portalSwitchers.length > 1 ? (
                  <div className="border-b border-[var(--uc-border)] py-1.5">
                    <p className="px-3 pb-1 text-[10.5px] font-medium text-[var(--uc-text-muted)]">
                      Switch Portal
                    </p>
                    {portalSwitchers.map((p) => (
                      <Link
                        key={p.key}
                        href={p.href}
                        onClick={() => setProfileOpen(false)}
                        className={cn(
                          'flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium transition-colors',
                          p.key === portal
                            ? 'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                            : 'text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]',
                        )}
                      >
                        <span>{p.label}</span>
                        {p.key === portal ? <span className="text-[10px]">Current</span> : null}
                      </Link>
                    ))}
                    {IS_DEMO_MODE ? (
                      <a
                        href={`${(process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/admin\/?$/, '')}/`}
                        className="flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
                      >
                        <span>Student Web App</span>
                        <span className="text-[10px] text-[var(--uc-brand)]">Open →</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      await signOut();
                      router.replace('/login');
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/8 dark:text-rose-400 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      {/* ================================================================
          MAIN AREA (Mobile Topbar + Floating Utility Strip + Content)
          ================================================================ */}
      <div className="flex min-w-0 flex-1 flex-col lg:overflow-hidden">
        {/* Mobile Top Bar (< lg) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-surface)]/95 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text)] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link href={meta.home} className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]">
                <UniChatLogo size={18} variant={portal} />
              </span>
              <span className="text-[14px] font-semibold tracking-tight">{meta.title}</span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Quick search"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Minimal Floating Utility Bar on non-fullBleed Desktop Pages */}
        {!fullBleed ? (
          <header className="hidden lg:flex h-12 shrink-0 items-center justify-between gap-3 px-2 mb-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full bg-[var(--uc-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--uc-text)] shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70">
                <span className="h-2 w-2 rounded-full bg-[var(--uc-brand)]" />
                {meta.title}
              </span>

              {portal !== 'super_admin' && eligibleTenantMemberships.length > 0 ? (
                <div className="flex items-center gap-1.5 rounded-full bg-[var(--uc-surface)] px-3 py-1.5 text-xs shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70">
                  <Building2 className="h-3.5 w-3.5 text-[var(--uc-brand)]" />
                  <select
                    aria-label="Active university"
                    value={activeUniversityId ?? ''}
                    onChange={(e) => setActiveUniversityId(e.target.value)}
                    className="max-w-[200px] truncate bg-transparent font-medium text-[var(--uc-text)] focus:outline-none cursor-pointer"
                  >
                    {eligibleTenantMemberships.map((m) => (
                      <option key={m.university_id} value={m.university_id}>
                        {m.university?.short_name || m.university?.code || 'University'}
                      </option>
                    ))}
                  </select>
                </div>
              ) : activeMembership?.university ? (
                <span className="text-xs text-[var(--uc-text-muted)]">
                  {activeMembership.university.name}
                </span>
              ) : (
                <span className="text-xs text-[var(--uc-text-muted)]">{meta.badge}</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {portalSwitchers.length > 1 ? (
                <div className="flex items-center rounded-full bg-[var(--uc-surface)] p-1 shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70">
                  {portalSwitchers.map((p) => (
                    <Link
                      key={p.key}
                      href={p.href}
                      className={cn(
                        'rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors',
                        p.key === portal
                          ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                          : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                      )}
                    >
                      {p.label}
                    </Link>
                  ))}
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="flex h-9 w-60 items-center justify-between rounded-full bg-[var(--uc-surface)] px-3.5 text-xs text-[var(--uc-text-muted)] shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70 hover:border-[var(--uc-border-strong)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Search className="h-3.5 w-3.5" />
                  Quick jump...
                </span>
                <Keycap>⌘K</Keycap>
              </button>
            </div>
          </header>
        ) : null}

        <main
          className={cn(
            'min-w-0 flex-1',
            fullBleed
              ? 'h-full overflow-hidden'
              : 'overflow-y-auto px-4 py-4 pb-10 lg:px-2 lg:py-1 lg:pb-6',
          )}
        >
          {fullBleed ? (
            children
          ) : (
            <div className="mx-auto max-w-[1280px] uc-enter">{children}</div>
          )}
        </main>
      </div>

      {/* ================================================================
          MOBILE SLIDE-OVER NAVIGATION DRAWER
          ================================================================ */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="flex h-full w-72 flex-col justify-between rounded-r-[24px] bg-[var(--uc-surface)] p-4 shadow-[var(--uc-shadow-md)] uc-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="mb-4 flex items-center justify-between border-b border-[var(--uc-border)] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]">
                    <UniChatLogo size={20} variant={portal} />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-semibold">{meta.title}</p>
                    <p className="text-[11px] text-[var(--uc-text-muted)]">{meta.badge}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-full p-1.5 text-[var(--uc-text-muted)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[13px] font-medium transition-colors',
                        active
                          ? 'bg-[var(--uc-brand)] text-white shadow-xs'
                          : 'text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)]',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {portalSwitchers.length > 1 ? (
                <div className="mt-4 border-t border-[var(--uc-border)] pt-3">
                  <p className="mb-1.5 px-3 text-[11px] font-medium text-[var(--uc-text-muted)]">
                    Switch Portal
                  </p>
                  <div className="space-y-1">
                    {portalSwitchers.map((p) => (
                      <Link
                        key={p.key}
                        href={p.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          'block rounded-full px-3.5 py-2 text-xs font-medium',
                          p.key === portal
                            ? 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text)]'
                            : 'text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)]',
                        )}
                      >
                        {p.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--uc-border)] pt-3">
              <div className="flex min-w-0 items-center gap-2">
                <AvatarBadge name={user?.name ?? 'A'} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{user?.name}</p>
                  <p className="truncate text-[10.5px] text-[var(--uc-text-muted)]">
                    {user?.email}
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  setMobileMenuOpen(false);
                  await signOut();
                  router.replace('/login');
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================================================================
          COMMAND PALETTE (⌘K)
          ================================================================ */}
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
                placeholder={`Jump inside ${meta.title}...`}
                className="w-full bg-transparent text-sm text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] focus:outline-none"
              />
              <Keycap>ESC</Keycap>
            </div>
            <div className="max-h-72 overflow-y-auto p-2">
              {cmdMatches.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
                  No matching pages.
                </p>
              ) : (
                cmdMatches.map((item) => {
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
