'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileWarning,
  GraduationCap,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Shield,
  ShieldAlert,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAdminAuth } from '@/providers/AdminAuthProvider';
import { Badge, Button, Card, cn } from '@/components/ui/Primitives';
import { UniChatLogo } from '@/components/ui/UniChatLogo';

export type PortalType = 'super_admin' | 'university_admin' | 'teacher';

interface NavLinkItem {
  href: string;
  label: string;
  icon: typeof BarChart3;
}

const PORTAL_NAV: Record<PortalType, NavLinkItem[]> = {
  super_admin: [
    { href: '/super-admin', label: 'Platform Overview', icon: BarChart3 },
    { href: '/super-admin/universities', label: 'Universities', icon: Building2 },
    { href: '/super-admin/users', label: 'Global Users', icon: Users },
    { href: '/super-admin/admins', label: 'Admin Management', icon: Shield },
    { href: '/super-admin/logs', label: 'Audit & Security Logs', icon: Activity },
    { href: '/super-admin/reports', label: 'Reports & Moderation', icon: FileWarning },
    { href: '/super-admin/settings', label: 'System Config', icon: Settings },
  ],
  university_admin: [
    { href: '/university-admin', label: 'University Dashboard', icon: BarChart3 },
    { href: '/university-admin/academics', label: 'Academics & Courses', icon: Layers },
    { href: '/university-admin/people', label: 'Teachers & Students', icon: Users },
    { href: '/university-admin/verifications', label: 'Verification Queue', icon: UserCheck },
    { href: '/university-admin/groups', label: 'Academic Groups', icon: GraduationCap },
    { href: '/university-admin/communications', label: 'Announcements & Reports', icon: Megaphone },
  ],
  teacher: [
    { href: '/teacher', label: 'Courses & Groups', icon: BookOpen },
    { href: '/teacher/chats', label: 'Messages', icon: MessageSquare },
    { href: '/teacher/notices', label: 'Notices & Read Stats', icon: Megaphone },
    { href: '/teacher/assessments', label: 'Assessments & Grading', icon: ClipboardCheck },
  ],
};

const PORTAL_META: Record<PortalType, { title: string; badge: string; accent: string }> = {
  super_admin: {
    title: 'Super Admin Panel',
    badge: 'Platform Plane',
    accent: 'bg-indigo-600 text-white',
  },
  university_admin: {
    title: 'University Admin Panel',
    badge: 'Tenant Isolated',
    accent: 'bg-blue-700 text-white',
  },
  teacher: {
    title: 'Teacher Dashboard',
    badge: 'Faculty Workspace',
    accent: 'bg-emerald-700 text-white',
  },
};

export function PortalShell({
  portal,
  children,
}: {
  portal: PortalType;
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

  useEffect(() => {
    if (!isLoading && !token) {
      router.replace('/login');
    }
  }, [isLoading, token, router]);

  if (isLoading || !token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)]">
        <p className="text-sm text-[var(--uc-text-secondary)]">Verifying administrative access...</p>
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
        <Card className="w-full max-w-md p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold">Access Restricted (403)</h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--uc-text-secondary)]">
            Your account does not hold the server-verified role required for{' '}
            <strong>{PORTAL_META[portal].title}</strong>.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="secondary" onClick={() => router.replace('/')}>
              Go to Allowed Workspace
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await signOut();
                router.replace('/login');
              }}
            >
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const navItems = PORTAL_NAV[portal];
  const meta = PORTAL_META[portal];

  // For tenant-scoped panels, restrict switcher strictly to approved staff memberships of this user
  const eligibleTenantMemberships = memberships.filter((m) => {
    if (m.status !== 'approved') return false;
    if (portal === 'university_admin') {
      return m.role === 'university_admin' || m.role === 'department_admin';
    }
    return m.role === 'teacher' || m.role === 'university_admin' || m.role === 'department_admin';
  });

  const isNavActive = (href: string) =>
    href === `/${portal.replace('_', '-')}` ? pathname === href : pathname.startsWith(href);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-[var(--uc-border)] px-4">
        <UniChatLogo size={36} variant={portal} className="shrink-0 drop-shadow-2xs" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{meta.title}</p>
          <p className="truncate text-[11px] text-[var(--uc-text-muted)]">{meta.badge}</p>
        </div>
      </div>

      {/* Portal Switcher if user has access to multiple portals */}
      <div className="border-b border-[var(--uc-border)] p-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--uc-text-muted)]">
          Control Planes
        </p>
        <div className="flex flex-wrap gap-1">
          {canAccessSuperAdmin ? (
            <Link
              href="/super-admin"
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-semibold',
                portal === 'super_admin'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
              )}
            >
              Super Admin
            </Link>
          ) : null}
          {canAccessUniversityAdmin ? (
            <Link
              href="/university-admin"
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-semibold',
                portal === 'university_admin'
                  ? 'bg-blue-700 text-white'
                  : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
              )}
            >
              University Admin
            </Link>
          ) : null}
          {canAccessTeacher ? (
            <Link
              href="/teacher"
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-semibold',
                portal === 'teacher'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
              )}
            >
              Teacher
            </Link>
          ) : null}
        </div>
      </div>

      {/* Tenant University Scope Selector for University Admin & Teacher */}
      {portal !== 'super_admin' && eligibleTenantMemberships.length > 0 ? (
        <div className="border-b border-[var(--uc-border)] p-3">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--uc-text-muted)]">
            Scoped University
          </label>
          <select
            value={activeUniversityId ?? ''}
            onChange={(e) => setActiveUniversityId(e.target.value)}
            className="h-8 w-full rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-2 text-xs font-medium text-[var(--uc-text)]"
          >
            {eligibleTenantMemberships.map((m) => (
              <option key={m.id} value={m.university_id}>
                {m.university?.short_name ?? m.university?.name ?? m.university_id}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label={meta.title}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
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

      <div className="border-t border-[var(--uc-border)] p-3">
        <p className="truncate text-xs font-semibold">{user?.name}</p>
        <p className="truncate text-[11px] text-[var(--uc-text-muted)]">{user?.email}</p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 w-full justify-start text-[var(--uc-text-muted)]"
          onClick={async () => {
            await signOut();
            router.replace('/login');
          }}
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--uc-bg)] text-[var(--uc-text)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:border-r lg:border-[var(--uc-border)] lg:bg-[var(--uc-surface)]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="fixed inset-0 bg-slate-950/50" />
          <aside
            className="relative z-10 w-72 bg-[var(--uc-surface)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 rounded-lg p-1 text-[var(--uc-text-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--uc-border)] bg-[var(--uc-surface)]/95 px-4 backdrop-blur-xs lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-semibold">
                {navItems.find((i) => isNavActive(i.href))?.label ?? meta.title}
              </p>
              {portal !== 'super_admin' && activeMembership?.university ? (
                <p className="text-xs text-[var(--uc-text-muted)]">
                  Tenant Scope: {activeMembership.university.name}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge tone={portal === 'super_admin' ? 'brand' : 'info'}>{meta.badge}</Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="px-2.5"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
