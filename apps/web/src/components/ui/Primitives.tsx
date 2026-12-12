'use client';

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)] hover:bg-[var(--uc-ink-solid-hover)] shadow-[var(--uc-shadow-xs)] disabled:opacity-45',
    secondary:
      'bg-[var(--uc-surface)] text-[var(--uc-text)] border border-[var(--uc-border)] hover:bg-[var(--uc-surface-subtle)] shadow-[var(--uc-shadow-xs)] disabled:opacity-45',
    ghost:
      'bg-transparent text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] disabled:opacity-45',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 shadow-[var(--uc-shadow-xs)] disabled:opacity-45',
  };

  const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-8 px-3.5 text-xs rounded-full gap-1.5',
    md: 'h-9 px-4 text-[13px] rounded-full gap-2',
    lg: 'h-10 px-5 text-sm rounded-full gap-2',
  };

  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--uc-brand)] cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-[var(--uc-radius-lg)] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] shadow-[var(--uc-shadow-sm)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral:
      'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] border-[var(--uc-border)]',
    brand:
      'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)] border-[var(--uc-brand-border)]',
    success:
      'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
    warning:
      'bg-amber-500/10 text-amber-800 border-amber-500/25 dark:text-amber-300',
    danger:
      'bg-red-500/10 text-red-700 border-red-500/25 dark:text-red-300',
    info:
      'bg-sky-500/10 text-sky-700 border-sky-500/25 dark:text-sky-300',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Keycap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-[var(--uc-border-strong)] bg-[var(--uc-surface-subtle)] px-1.5 font-mono-meta text-[10px] font-medium text-[var(--uc-text-muted)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-9 w-full rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3 text-[13px] text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--uc-brand)] focus:outline-none focus:ring-2 focus:ring-[var(--uc-brand)]/15 disabled:opacity-55',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-9 w-full rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3 text-[13px] text-[var(--uc-text)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--uc-brand)] focus:outline-none focus:ring-2 focus:ring-[var(--uc-brand)]/15 disabled:opacity-55',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3 py-2 text-[13px] text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--uc-brand)] focus:outline-none focus:ring-2 focus:ring-[var(--uc-brand)]/15 disabled:opacity-55',
        className,
      )}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[var(--uc-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {meta ? <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--uc-text-muted)]">{meta}</div> : null}
        <h1 className="text-xl font-semibold tracking-[-0.015em] text-[var(--uc-text)] sm:text-2xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--uc-text-secondary)]">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SectionHeader({
  title,
  count,
  action,
}: {
  title: string;
  count?: number | string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold text-[var(--uc-text)]">{title}</h2>
        {count !== undefined ? (
          <span className="font-mono-meta text-xs text-[var(--uc-text-muted)]">{count}</span>
        ) : null}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function Tabs<T extends string>({
  items,
  active,
  onChange,
  className,
}: {
  items: Array<{ key: T; label: string; count?: number }>;
  active: T;
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-[10px] border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] p-1',
        className,
      )}
    >
      {items.map((item) => {
        const isSelected = item.key === active;
        return (
          <button
            key={item.key}
            role="tab"
            type="button"
            aria-selected={isSelected}
            onClick={() => onChange(item.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-[background-color,color,box-shadow] duration-150 cursor-pointer',
              isSelected
                ? 'bg-[var(--uc-surface)] text-[var(--uc-text)] shadow-[var(--uc-shadow-xs)]'
                : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
            )}
          >
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function PaginationBar({
  page,
  lastPage,
  total,
  onPageChange,
}: {
  page: number;
  lastPage: number;
  total?: number;
  onPageChange: (next: number) => void;
}) {
  if (lastPage <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-[var(--uc-border)] px-4 py-3 text-xs text-[var(--uc-text-muted)]">
      <span className="font-mono-meta">
        Page {page} of {lastPage}
        {total !== undefined ? ` · ${total} items` : ''}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= lastPage}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function Toast({ message, tone = 'neutral' }: { message: string | null; tone?: 'neutral' | 'success' | 'danger' }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className={cn(
        'fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-[10px] border px-3.5 py-2.5 text-xs font-medium shadow-[var(--uc-shadow-md)] uc-enter lg:bottom-6',
        tone === 'success'
          ? 'border-emerald-500/30 bg-emerald-950 text-emerald-100'
          : tone === 'danger'
            ? 'border-red-500/30 bg-red-950 text-red-100'
            : 'border-[var(--uc-border-strong)] bg-[#111827] text-white dark:bg-slate-100 dark:text-slate-900',
      )}
    >
      {tone === 'success' ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : null}
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--uc-border-strong)] bg-[var(--uc-surface)]/60 px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)]">
        {icon}
      </div>
      <p className="text-sm font-medium text-[var(--uc-text)]">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--uc-text-muted)]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  retryLabel = 'Try again',
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/25 bg-red-500/8 px-4 py-3 text-xs text-red-800 dark:text-red-200"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/80"
        />
      ))}
    </div>
  );
}

export function AvatarBadge({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const palettes = [
    'bg-[#FFE8DF] text-[#C85A36] dark:bg-[#3A221B] dark:text-[#F6A082]',
    'bg-[#E3F2FD] text-[#1D6FA5] dark:bg-[#192A38] dark:text-[#7CC4F8]',
    'bg-[#E8F5E9] text-[#2E7D32] dark:bg-[#192F1E] dark:text-[#7CE08A]',
    'bg-[#F3E8FF] text-[#6B3FA0] dark:bg-[#291E38] dark:text-[#C59EF5]',
    'bg-[#FEF3C7] text-[#A16207] dark:bg-[#332914] dark:text-[#FCD34D]',
    'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#162C3A] dark:text-[#7DD3FC]',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  const tint = palettes[hash % palettes.length] ?? palettes[0];

  const sizeClass =
    size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-sm' : 'h-9 w-9 text-xs';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-semibold',
        tint,
        sizeClass,
        className,
      )}
    >
      {initials || 'U'}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={cn(
          'max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] p-5 shadow-[var(--uc-shadow-md)] uc-enter',
          maxWidth,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-[var(--uc-border)] pb-3">
          <h2 className="text-sm font-semibold text-[var(--uc-text)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
