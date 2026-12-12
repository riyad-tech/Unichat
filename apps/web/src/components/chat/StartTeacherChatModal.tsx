'use client';

import { useState } from 'react';
import { BookOpen, GraduationCap, MapPin, MessageSquarePlus, Search, X } from 'lucide-react';
import type { AuthorizedContactTeacher } from '@/lib/api/types';
import { formatLastSeenLabel } from '@/lib/realtime/presence';
import { AvatarBadge, Badge, Button, Input, LoadingSkeleton, cn } from '@/components/ui/Primitives';

interface StartTeacherChatModalProps {
  open: boolean;
  loading: boolean;
  startingId: string | null;
  teachers: AuthorizedContactTeacher[];
  timezone: string;
  onClose: () => void;
  onSelectTeacher: (teacher: AuthorizedContactTeacher) => void;
}

export function StartTeacherChatModal({
  open,
  loading,
  startingId,
  teachers,
  timezone,
  onClose,
  onSelectTeacher,
}: StartTeacherChatModalProps) {
  const [query, setQuery] = useState('');

  if (!open) return null;

  const filtered = teachers.filter((t) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const courseText = t.courses.map((c) => `${c.code ?? ''} ${c.title ?? ''}`).join(' ').toLowerCase();
    return (
      (t.name ?? '').toLowerCase().includes(q) ||
      (t.designation ?? '').toLowerCase().includes(q) ||
      (t.department?.name ?? '').toLowerCase().includes(q) ||
      courseText.includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--uc-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--uc-text)]">Message Your Teachers</h2>
              <p className="text-xs text-[var(--uc-text-muted)]">
                Faculty from your enrolled university courses
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-[var(--uc-border)] px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search teacher by name, course code, or department..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--uc-border)] p-8 text-center">
              <GraduationCap className="mx-auto mb-2 h-6 w-6 text-[var(--uc-text-muted)]" />
              <p className="text-sm font-semibold">No authorized teachers found</p>
              <p className="mt-1 text-xs text-[var(--uc-text-muted)]">
                Teachers appear here automatically when you are enrolled in their course offerings.
              </p>
            </div>
          ) : (
            filtered.map((teacher) => {
              const online = Boolean(teacher.presence?.is_online);
              return (
                <div
                  key={teacher.membership_id}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="relative shrink-0">
                      <AvatarBadge name={teacher.name ?? 'Teacher'} size="md" />
                      {online ? (
                        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-[var(--uc-surface)]" />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--uc-text)]">
                        {teacher.name}
                      </p>
                      <p className="truncate text-xs text-[var(--uc-text-secondary)]">
                        {teacher.designation ?? 'Faculty'}
                        {teacher.department ? ` · ${teacher.department.short_name ?? teacher.department.code}` : ''}
                      </p>
                      <p
                        className={cn(
                          'mt-0.5 text-[11px] font-medium',
                          online ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--uc-text-muted)]',
                        )}
                      >
                        {formatLastSeenLabel(teacher.presence, timezone)}
                      </p>
                      {teacher.office_room ? (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--uc-text-muted)]">
                          <MapPin className="h-3 w-3" />
                          Office: {teacher.office_room}
                        </p>
                      ) : null}
                      {teacher.courses.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {teacher.courses.map((c, idx) => (
                            <Badge key={`${c.code}-${idx}`} tone="brand">
                              <BookOpen className="h-2.5 w-2.5" />
                              {c.code} ({c.section_code})
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <Button
                    size="sm"
                    disabled={startingId === teacher.membership_id}
                    onClick={() => onSelectTeacher(teacher)}
                    className="shrink-0"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    {teacher.conversation_id ? 'Open Chat' : 'Message'}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
