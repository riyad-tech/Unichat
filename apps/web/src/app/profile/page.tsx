'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CheckCircle2,
  Languages,
  Laptop,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  AvatarBadge,
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  cn,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import type {
  ActiveSessionItem,
  NotificationPreferenceItem,
  RegisteredDeviceItem,
} from '@/lib/api/types';
import { formatUtcTimestamp } from '@/lib/time/format';
import { useApp } from '@/providers/AppProviders';

export default function ProfilePage() {
  const router = useRouter();
  const {
    theme,
    setTheme,
    locale,
    setLocale,
    t,
    token,
    user,
    memberships,
    activeUniversityId,
    setActiveUniversityId,
    signOut,
  } = useApp();

  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<NotificationPreferenceItem[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [devices, setDevices] = useState<RegisteredDeviceItem[]>([]);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [lastSeenVisibility, setLastSeenVisibility] = useState<'everyone' | 'university' | 'nobody'>('university');
  const [availabilityStatus, setAvailabilityStatus] = useState<'available' | 'in_class' | 'office_hours' | 'busy'>('available');
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadAccountSecurity = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const opts = { token, universityId: activeUniversityId };
      const [prefRes, sessRes, devRes] = await Promise.all([
        apiRequest<NotificationPreferenceItem[]>('/notifications/preferences', opts),
        apiRequest<ActiveSessionItem[]>('/auth/sessions', { token }),
        apiRequest<RegisteredDeviceItem[]>('/auth/devices', { token }),
      ]);
      setPreferences(prefRes.data);
      setSessions(sessRes.data);
      setDevices(devRes.data);

      if (activeUniversityId) {
        try {
          const privRes = await apiRequest<{
            last_seen_visibility: 'everyone' | 'university' | 'nobody';
            availability_status: 'available' | 'in_class' | 'office_hours' | 'busy';
          }>('/presence/privacy', opts);
          if (privRes.data) {
            setLastSeenVisibility(privRes.data.last_seen_visibility);
            setAvailabilityStatus(privRes.data.availability_status);
          }
        } catch {
          // optional if membership pending
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load profile security settings.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void loadAccountSecurity();
  }, [loadAccountSecurity]);

  const savePresencePrivacy = async () => {
    if (!token || !activeUniversityId) return;
    setSavingPrivacy(true);
    setError(null);
    try {
      await apiRequest('/presence/privacy', {
        method: 'PATCH',
        token,
        universityId: activeUniversityId,
        body: {
          last_seen_visibility: lastSeenVisibility,
          availability_status: availabilityStatus,
        },
      });
      setStatusMessage('Presence & last seen privacy updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save privacy settings.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!token || !deletePassword.trim()) return;
    if (
      !window.confirm(
        'Permanently delete your UniChat account? All sessions and push devices will be revoked and personal details anonymized.',
      )
    ) {
      return;
    }
    setDeletingAccount(true);
    setError(null);
    try {
      await apiRequest('/auth/account', {
        method: 'DELETE',
        token,
        body: { password: deletePassword },
      });
      await signOut();
      router.replace('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to delete account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const togglePref = (
    category: string,
    channel: 'in_app_enabled' | 'push_enabled' | 'email_enabled',
  ) => {
    setPreferences((prev) =>
      prev.map((p) => (p.category === category ? { ...p, [channel]: !p[channel] } : p)),
    );
  };

  const saveNotificationPreferences = async () => {
    if (!token) return;
    setSavingPrefs(true);
    setError(null);
    setStatusMessage(null);
    try {
      await apiRequest('/notifications/preferences', {
        method: 'PUT',
        token,
        universityId: activeUniversityId,
        body: {
          university_id: activeUniversityId,
          preferences: preferences.map((p) => ({
            category: p.category,
            in_app_enabled: p.in_app_enabled,
            push_enabled: p.push_enabled,
            email_enabled: p.email_enabled,
            quiet_hours_start: p.quiet_hours_start,
            quiet_hours_end: p.quiet_hours_end,
          })),
        },
      });
      setStatusMessage('Notification preferences saved.');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to save notification preferences.',
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const revokeSession = async (sessionId: number) => {
    if (!token) return;
    try {
      await apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE', token });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setStatusMessage('Session revoked.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not revoke session.');
    }
  };

  const revokeOtherSessions = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ revoked_count: number }>('/auth/sessions', {
        method: 'DELETE',
        token,
      });
      setStatusMessage(`Revoked ${res.data.revoked_count} other session(s).`);
      await loadAccountSecurity();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not revoke other sessions.');
    }
  };

  const logoutAllDevices = async () => {
    if (!token) return;
    try {
      await apiRequest('/auth/logout-all', { method: 'POST', token });
      await signOut();
      router.replace('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not sign out all devices.');
    }
  };

  const revokeDevice = async (deviceId: string) => {
    if (!token) return;
    try {
      await apiRequest(`/auth/devices/${deviceId}`, { method: 'DELETE', token });
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, is_active: false } : d)));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not revoke device.');
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={t.profile.title}
          subtitle="Manage your personal profile, multi-university memberships, verification status, notifications, privacy, language, and theme."
        />

        {error ? (
          <ErrorBanner
            message={error}
            onRetry={() => void loadAccountSecurity()}
            retryLabel={t.common.retry}
          />
        ) : null}

        {statusMessage ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Personal Details + Appearance */}
          <div className="space-y-6 lg:col-span-5">
            <Card className="p-5">
              <h2 className="mb-4 text-sm font-semibold">{t.profile.personalDetails}</h2>
              <div className="flex items-center gap-3.5">
                <AvatarBadge name={user?.name ?? 'Student'} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-base font-bold">{user?.name}</p>
                  <p className="truncate text-xs text-[var(--uc-text-secondary)]">{user?.email}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={user?.status === 'approved' ? 'success' : 'warning'}>
                      {user?.status ?? 'pending'}
                    </Badge>
                    {user?.email_verified_at ? (
                      <Badge tone="info">Email Verified</Badge>
                    ) : null}
                  </div>
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--uc-border)] pt-4 text-xs">
                <div>
                  <dt className="text-[var(--uc-text-muted)]">Phone</dt>
                  <dd className="mt-0.5 font-medium">{user?.phone || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[var(--uc-text-muted)]">Timezone</dt>
                  <dd className="mt-0.5 font-medium">{tz}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[var(--uc-text-muted)]">Last Login</dt>
                  <dd className="mt-0.5 font-medium">
                    {user?.last_login_at ? formatUtcTimestamp(user.last_login_at, tz) : '—'}
                  </dd>
                </div>
              </dl>
            </Card>

            {/* Language & Theme Controls */}
            <Card className="p-5">
              <h2 className="mb-4 text-sm font-semibold">{t.profile.languageAndTheme}</h2>

              <div className="space-y-4">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[var(--uc-text-secondary)]">
                    <Languages className="h-3.5 w-3.5" />
                    Language
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLocale('en')}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer',
                        locale === 'en'
                          ? 'border-[var(--uc-brand)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                          : 'border-[var(--uc-border)] text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)]',
                      )}
                    >
                      English (EN)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocale('bn')}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer',
                        locale === 'bn'
                          ? 'border-[var(--uc-brand)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                          : 'border-[var(--uc-border)] text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)]',
                      )}
                    >
                      বাংলা (BN)
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-medium text-[var(--uc-text-secondary)]">Theme</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer',
                        theme === 'light'
                          ? 'border-[var(--uc-brand)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                          : 'border-[var(--uc-border)] text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)]',
                      )}
                    >
                      <Sun className="h-4 w-4" />
                      {t.profile.themeLight}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer',
                        theme === 'dark'
                          ? 'border-[var(--uc-brand)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                          : 'border-[var(--uc-border)] text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)]',
                      )}
                    >
                      <Moon className="h-4 w-4" />
                      {t.profile.themeDark}
                    </button>
                  </div>
                </div>
              </div>
            </Card>

            {/* Presence & Last Seen Privacy */}
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold">Presence &amp; Last Seen Privacy</h2>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-[var(--uc-text-secondary)]">
                    Who can see my online &amp; last active time
                  </label>
                  <select
                    value={lastSeenVisibility}
                    onChange={(e) =>
                      setLastSeenVisibility(e.target.value as 'everyone' | 'university' | 'nobody')
                    }
                    className="h-9 w-full rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-3 text-xs font-medium"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="university">My University Only</option>
                    <option value="nobody">Nobody (Hide Last Seen)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[var(--uc-text-secondary)]">
                    Availability Status
                  </label>
                  <select
                    value={availabilityStatus}
                    onChange={(e) =>
                      setAvailabilityStatus(
                        e.target.value as 'available' | 'in_class' | 'office_hours' | 'busy',
                      )
                    }
                    className="h-9 w-full rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-3 text-xs font-medium"
                  >
                    <option value="available">Available</option>
                    <option value="in_class">In Class</option>
                    <option value="office_hours">Office Hours</option>
                    <option value="busy">Busy</option>
                  </select>
                </div>
                <Button
                  size="sm"
                  disabled={savingPrivacy || !activeUniversityId}
                  onClick={() => void savePresencePrivacy()}
                >
                  {savingPrivacy ? t.common.loading : t.common.save}
                </Button>
              </div>
            </Card>
          </div>

          {/* Memberships, Verification, Notifications, Sessions */}
          <div className="space-y-6 lg:col-span-7">
            {/* Multi-University Memberships & Verification Status */}
            <Card className="p-5">
              <div className="mb-4 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[var(--uc-brand)]" />
                <h2 className="text-sm font-semibold">
                  {t.profile.universityMemberships} & {t.profile.verificationStatus}
                </h2>
              </div>

              <div className="space-y-3">
                {memberships.map((m) => {
                  const isActive = m.university_id === activeUniversityId;
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        'rounded-xl border p-4',
                        isActive
                          ? 'border-[var(--uc-brand)] bg-[var(--uc-brand-soft)]/30'
                          : 'border-[var(--uc-border)]',
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">
                            {m.university?.name ?? m.university_id}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Badge tone={m.status === 'approved' ? 'success' : 'warning'}>
                              {m.status}
                            </Badge>
                            {m.role ? (
                              <Badge tone="brand" className="capitalize">
                                {m.role.replace(/_/g, ' ')}
                              </Badge>
                            ) : null}
                            {m.student_profile?.student_id ? (
                              <Badge tone="neutral">
                                Student ID: {m.student_profile.student_id}
                              </Badge>
                            ) : null}
                            {m.student_profile?.batch_code ? (
                              <Badge tone="neutral">Batch {m.student_profile.batch_code}</Badge>
                            ) : null}
                          </div>
                        </div>

                        {isActive ? (
                          <Badge tone="brand">Active Context</Badge>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setActiveUniversityId(m.university_id)}
                          >
                            Switch
                          </Button>
                        )}
                      </div>

                      {m.latest_verification_request ? (
                        <div className="mt-3 flex items-center gap-2 border-t border-[var(--uc-border)] pt-2.5 text-xs text-[var(--uc-text-secondary)]">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--uc-brand)]" />
                          <span>
                            Verification:{' '}
                            <strong className="capitalize">
                              {m.latest_verification_request.status}
                            </strong>
                            {m.latest_verification_request.review_notes
                              ? ` — ${m.latest_verification_request.review_notes}`
                              : ''}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Notification Preferences Matrix */}
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[var(--uc-brand)]" />
                  <h2 className="text-sm font-semibold">{t.profile.notificationSettings}</h2>
                </div>
                <Button
                  size="sm"
                  disabled={savingPrefs || loading}
                  onClick={() => void saveNotificationPreferences()}
                >
                  {savingPrefs ? t.common.loading : t.common.save}
                </Button>
              </div>

              {loading ? (
                <LoadingSkeleton rows={3} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--uc-border)] text-[var(--uc-text-muted)]">
                        <th className="pb-2 font-medium">Category</th>
                        <th className="pb-2 text-center font-medium">In-App</th>
                        <th className="pb-2 text-center font-medium">Push</th>
                        <th className="pb-2 text-center font-medium">Email</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--uc-border)]">
                      {preferences.map((pref) => (
                        <tr key={pref.category}>
                          <td className="py-2.5 font-medium capitalize">
                            {pref.category.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={pref.in_app_enabled}
                              onChange={() => togglePref(pref.category, 'in_app_enabled')}
                              className="h-4 w-4 accent-[var(--uc-brand)]"
                            />
                          </td>
                          <td className="py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={pref.push_enabled}
                              onChange={() => togglePref(pref.category, 'push_enabled')}
                              className="h-4 w-4 accent-[var(--uc-brand)]"
                            />
                          </td>
                          <td className="py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={pref.email_enabled}
                              onChange={() => togglePref(pref.category, 'email_enabled')}
                              className="h-4 w-4 accent-[var(--uc-brand)]"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Privacy, Active Sessions & Devices */}
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{t.profile.privacyAndSessions}</h2>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void revokeOtherSessions()}>
                    {t.profile.revokeOtherSessions}
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => void logoutAllDevices()}>
                    <LogOut className="h-3.5 w-3.5" />
                    {t.profile.logoutAllDevices}
                  </Button>
                </div>
              </div>

              {loading ? (
                <LoadingSkeleton rows={2} />
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-[var(--uc-text-secondary)]">
                      {t.profile.activeSessions} ({sessions.length})
                    </p>
                    <div className="space-y-2">
                      {sessions.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--uc-border)] px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <Laptop className="h-4 w-4 text-[var(--uc-text-muted)]" />
                            <div>
                              <p className="font-semibold">
                                {s.name}{' '}
                                {s.is_current ? <Badge tone="success">Current</Badge> : null}
                              </p>
                              <p className="text-[11px] text-[var(--uc-text-muted)]">
                                Last used:{' '}
                                {s.last_used_at ? formatUtcTimestamp(s.last_used_at, tz) : 'Just now'}
                              </p>
                            </div>
                          </div>
                          {!s.is_current ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void revokeSession(s.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>

                  {devices.length > 0 ? (
                    <div>
                      <p className="mb-2 text-xs font-semibold text-[var(--uc-text-secondary)]">
                        Registered Push Devices ({devices.length})
                      </p>
                      <div className="space-y-2">
                        {devices.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--uc-border)] px-3 py-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <Smartphone className="h-4 w-4 text-[var(--uc-text-muted)]" />
                              <div>
                                <p className="font-semibold">
                                  {d.device_name || d.platform}{' '}
                                  <Badge tone={d.is_active ? 'success' : 'neutral'}>
                                    {d.is_active ? 'Active' : 'Revoked'}
                                  </Badge>
                                </p>
                                <p className="text-[11px] text-[var(--uc-text-muted)]">
                                  Platform: {d.platform}
                                </p>
                              </div>
                            </div>
                            {d.is_active ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void revokeDevice(d.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                              </Button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </Card>

            {/* Account Deletion (App Store / GDPR Compliance) */}
            <Card className="border-red-200 p-5 dark:border-red-900/60">
              <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">
                Delete Account
              </h2>
              <p className="mt-1 text-xs text-[var(--uc-text-secondary)]">
                Permanently deactivate your UniChat identity, revoke all active sessions and push
                devices, and anonymize personal profile details. Enter your password to confirm.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Confirm current password"
                  className="h-9 flex-1 rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-3 text-xs focus:border-red-500 focus:outline-none"
                />
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deletingAccount || !deletePassword.trim()}
                  onClick={() => void handleDeleteAccount()}
                >
                  {deletingAccount ? t.common.loading : 'Delete Account'}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
