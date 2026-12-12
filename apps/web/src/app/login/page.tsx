'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Languages, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import { useApp } from '@/providers/AppProviders';
import { Button, Card, ErrorBanner, Input } from '@/components/ui/Primitives';
import { UniChatLogo } from '@/components/ui/UniChatLogo';

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme, locale, setLocale, t, loginWithToken } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline OTP verification state if backend returns EMAIL_NOT_VERIFIED
  const [needsOtp, setNeedsOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpInfo, setOtpInfo] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<{ token: string }>('/auth/login', {
        method: 'POST',
        body: {
          email: email.trim(),
          password,
          device_name: 'UniChat Web Browser',
        },
      });
      await loginWithToken(res.data.token);
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'EMAIL_NOT_VERIFIED') {
          setNeedsOtp(true);
        }
        setError(err.message);
      } else {
        setError('Unable to reach the UniChat API server. Please check your connection.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest('/auth/email/verify-otp', {
        method: 'POST',
        body: { email: email.trim(), otp: otpCode.trim() },
      });
      setNeedsOtp(false);
      setOtpInfo('Email verified! You can now sign in with your password.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    setOtpInfo(null);
    try {
      const res = await apiRequest<{ message?: string }>('/auth/email/resend-otp', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setOtpInfo(res.message || 'Verification code resent to your university email.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not resend OTP right now.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--uc-bg)]">
      <header className="flex h-16 items-center justify-between px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)] shadow-xs">
            <UniChatLogo size={24} />
          </span>
          <div className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight">{t.appName}</span>
            <span className="block text-[11px] text-[var(--uc-text-muted)]">Student Workspace</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setLocale(locale === 'en' ? 'bn' : 'en')}
          >
            <Languages className="h-3.5 w-3.5" />
            {locale === 'en' ? 'বাংলা' : 'English'}
          </Button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70 hover:text-[var(--uc-text)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-[420px] rounded-[24px] p-7 sm:p-8">
          <div className="mb-6">
            <h1 className="text-[20px] font-semibold tracking-tight text-[var(--uc-text)]">
              {needsOtp ? t.auth.verifyEmailTitle : t.auth.welcomeBack}
            </h1>
            <p className="mt-1 text-[13px] text-[var(--uc-text-secondary)]">
              {needsOtp ? t.auth.verifyEmailHint : t.auth.signInSubtitle}
            </p>
          </div>

          {error ? (
            <div className="mb-4">
              <ErrorBanner message={error} />
            </div>
          ) : null}

          {otpInfo ? (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              {otpInfo}
            </div>
          ) : null}

          {!needsOtp ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                  {t.auth.email}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--uc-text-muted)]" />
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@university.edu"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                  {t.auth.password}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--uc-text-muted)]" />
                  <Input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-9"
                  />
                </div>
              </div>

              <Button type="submit" size="lg" disabled={submitting} className="w-full">
                {submitting ? t.common.loading : t.common.signIn}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                  {t.auth.otpLabel}
                </label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--uc-text-muted)]" />
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="pl-9 tracking-[0.25em] tabular-nums"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="lg" disabled={submitting} className="flex-1">
                  {t.auth.verifyButton}
                </Button>
                <Button type="button" variant="secondary" size="lg" onClick={handleResendOtp}>
                  {t.auth.resendOtp}
                </Button>
              </div>
            </form>
          )}

          <div className="mt-6 border-t border-[var(--uc-border)] pt-4 text-center text-sm text-[var(--uc-text-secondary)]">
            {t.auth.noAccountYet}{' '}
            <Link
              href="/register"
              className="font-semibold text-[var(--uc-brand)] hover:underline"
            >
              {t.auth.createStudentAccount}
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
