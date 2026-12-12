'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Languages,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import type { CatalogDepartment, PublicUniversity } from '@/lib/api/types';
import { useApp } from '@/providers/AppProviders';
import { Button, Card, ErrorBanner, Input, Select } from '@/components/ui/Primitives';
import { UniChatLogo } from '@/components/ui/UniChatLogo';

export default function RegisterPage() {
  const router = useRouter();
  const { theme, toggleTheme, locale, setLocale, t } = useApp();

  const [universities, setUniversities] = useState<PublicUniversity[]>([]);
  const [departments, setDepartments] = useState<CatalogDepartment[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [universityId, setUniversityId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [batch, setBatch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [idCardFile, setIdCardFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Step 2: Email OTP verification
  const [step, setStep] = useState<'form' | 'otp' | 'done'>('form');
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<PublicUniversity[]>('/universities');
        if (!active) return;
        setUniversities(res.data);
        if (res.data[0]) {
          setUniversityId(res.data[0].id);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : 'Could not load active universities from the backend.',
          );
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!universityId) {
      setDepartments([]);
      setDepartmentId('');
      setProgramId('');
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{
          university: PublicUniversity;
          departments: CatalogDepartment[];
        }>(`/universities/${universityId}/academic-catalog`);
        if (!active) return;
        setDepartments(res.data.departments);
        const firstDept = res.data.departments[0];
        setDepartmentId(firstDept?.id ?? '');
        setProgramId(firstDept?.programs[0]?.id ?? '');
      } catch {
        if (active) {
          setDepartments([]);
          setDepartmentId('');
          setProgramId('');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [universityId]);

  const selectedDept = departments.find((d) => d.id === departmentId) ?? null;
  const availablePrograms = selectedDept?.programs ?? [];

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    const dept = departments.find((d) => d.id === nextDeptId);
    setProgramId(dept?.programs[0]?.id ?? '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('email', email.trim());
      formData.append('phone', phone.trim());
      formData.append('password', password);
      formData.append('password_confirmation', passwordConfirmation);
      formData.append('university_id', universityId);
      formData.append('department_id', departmentId);
      formData.append('program_id', programId);
      formData.append('batch', batch.trim());
      formData.append('student_id', studentId.trim());
      if (idCardFile) {
        formData.append('id_card', idCardFile);
      }

      await apiRequest('/auth/register/student', {
        method: 'POST',
        body: formData,
      });

      setStep('otp');
      setOtpNotice('A 6-digit verification code has been sent to your university email.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
      } else {
        setError('Registration request failed. Please verify the API server is reachable.');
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
      setStep('done');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    try {
      const res = await apiRequest('/auth/email/resend-otp', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setOtpNotice(res.message || 'Verification code resent.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Resend cooldown active.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--uc-bg)]">
      <header className="flex h-16 items-center justify-between px-6">
        <Link href="/login" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)] shadow-xs">
            <UniChatLogo size={24} />
          </span>
          <div className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight">{t.appName}</span>
            <span className="block text-[11px] text-[var(--uc-text-muted)]">Student Registration</span>
          </div>
        </Link>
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

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <Card className="w-full max-w-2xl rounded-[24px] p-7 sm:p-8">
          {step === 'form' ? (
            <>
              <div className="mb-6">
                <h1 className="text-[20px] font-semibold tracking-tight">{t.auth.createStudentAccount}</h1>
                <p className="mt-1 text-[13px] text-[var(--uc-text-secondary)]">
                  Select your university, department, and program to submit your student verification
                  request.
                </p>
              </div>

              {error ? (
                <div className="mb-4">
                  <ErrorBanner message={error} />
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.fullName}
                    </label>
                    <Input required value={name} onChange={(e) => setName(e.target.value)} />
                    {fieldErrors.name ? (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.name[0]}</p>
                    ) : null}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.email}
                    </label>
                    <Input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    {fieldErrors.email ? (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.email[0]}</p>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.phone}
                    </label>
                    <Input required value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.university}
                    </label>
                    <Select
                      required
                      disabled={loadingCatalog}
                      value={universityId}
                      onChange={(e) => setUniversityId(e.target.value)}
                    >
                      {universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.department}
                    </label>
                    <Select
                      required
                      value={departmentId}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.program}
                    </label>
                    <Select
                      required
                      value={programId}
                      onChange={(e) => setProgramId(e.target.value)}
                    >
                      {availablePrograms.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.batch}
                    </label>
                    <Input
                      required
                      placeholder="e.g. 61"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.studentId}
                    </label>
                    <Input
                      required
                      placeholder="e.g. 221-15-5001"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                    />
                    {fieldErrors.student_id ? (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.student_id[0]}</p>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.password}
                    </label>
                    <Input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                      {t.auth.confirmPassword}
                    </label>
                    <Input
                      type="password"
                      required
                      minLength={8}
                      value={passwordConfirmation}
                      onChange={(e) => setPasswordConfirmation(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                    {t.auth.idCardOptional}
                  </label>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/50 px-4 py-3 text-xs text-[var(--uc-text-secondary)] hover:border-[var(--uc-brand)]">
                    <Upload className="h-4 w-4 text-[var(--uc-text-muted)]" />
                    <span className="truncate">
                      {idCardFile ? idCardFile.name : 'Upload JPG, PNG, WEBP, or PDF (max 5 MB)'}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      onChange={(e) => setIdCardFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                <Button type="submit" size="lg" disabled={submitting} className="w-full">
                  {submitting ? t.common.loading : t.common.register}
                </Button>
              </form>

              <div className="mt-5 border-t border-[var(--uc-border)] pt-4 text-center text-sm text-[var(--uc-text-secondary)]">
                {t.auth.alreadyHaveAccount}{' '}
                <Link href="/login" className="font-semibold text-[var(--uc-brand)] hover:underline">
                  {t.common.signIn}
                </Link>
              </div>
            </>
          ) : step === 'otp' ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-lg font-bold">{t.auth.verifyEmailTitle}</h1>
                  <p className="text-xs text-[var(--uc-text-secondary)]">{t.auth.verifyEmailHint}</p>
                </div>
              </div>
              {error ? <ErrorBanner message={error} /> : null}
              {otpNotice ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                  {otpNotice}
                </div>
              ) : null}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                  {t.auth.otpLabel}
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="text-center text-lg tracking-[0.3em] tabular-nums"
                />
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
          ) : (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-bold">Email Verified & Application Submitted</h1>
              <p className="mt-2 max-w-md text-sm text-[var(--uc-text-secondary)]">
                Your university administrator has been notified to verify your student ID. You can
                sign in now to track your verification status.
              </p>
              <Button size="lg" className="mt-6" onClick={() => router.replace('/login')}>
                {t.common.signIn}
              </Button>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
