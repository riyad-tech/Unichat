'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, Moon, Sun } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';
import { Button, Card, ErrorBanner, Input } from '@/components/ui/Primitives';
import { UniChatLogo } from '@/components/ui/UniChatLogo';

export default function AdminLoginPage() {
  const router = useRouter();
  const { theme, toggleTheme, loginWithToken } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string }>('/auth/login', {
        method: 'POST',
        body: {
          email: email.trim(),
          password,
          device_name: 'UniChat Admin Console',
        },
      });
      await loginWithToken(res.data.token);
      router.replace('/');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in. Verify the Laravel API server is running.',
      );
    } finally {
      setSubmitting(false);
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
            <span className="block text-[15px] font-semibold tracking-tight">UniChat</span>
            <span className="block text-[11px] text-[var(--uc-text-muted)]">Admin &amp; Faculty Console</span>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] shadow-[var(--uc-shadow-xs)] border border-[var(--uc-border)]/70 hover:text-[var(--uc-text)] cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-[420px] rounded-[24px] p-7 sm:p-8">
          <h1 className="text-[20px] font-semibold tracking-tight">Administration Sign In</h1>
          <p className="mt-1 text-[13px] text-[var(--uc-text-secondary)]">
            Sign in with your Super Admin, University Admin, Department Admin, or Teacher account.
          </p>

          {error ? (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Official Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@university.edu"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-9"
                />
              </div>
            </div>

            <Button type="submit" size="lg" disabled={submitting} className="w-full">
              {submitting ? 'Authenticating...' : 'Sign In to Console'}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
