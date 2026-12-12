'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Lock, Megaphone, MessageSquare, Search, UserPlus, Users } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  Select,
  Textarea,
  cn,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import type { AcademicGroup } from '@/lib/api/types';
import { useApp } from '@/providers/AppProviders';

const GROUP_TYPES = [
  'all',
  'course',
  'section',
  'department',
  'announcement_channel',
  'study_group',
  'custom',
] as const;

export default function GroupsPage() {
  const { token, activeUniversityId, t } = useApp();

  const [tab, setTab] = useState<'my' | 'discover'>('my');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [myGroups, setMyGroups] = useState<AcademicGroup[]>([]);
  const [discoverGroups, setDiscoverGroups] = useState<AcademicGroup[]>([]);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const [joinModalGroup, setJoinModalGroup] = useState<AcademicGroup | null>(null);
  const [joinMessage, setJoinMessage] = useState('');
  const [inviteToken, setInviteToken] = useState('');

  const loadGroups = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const opts = { token, universityId: activeUniversityId };
      const typeParam = typeFilter !== 'all' ? `&type=${encodeURIComponent(typeFilter)}` : '';
      const [myRes, allRes] = await Promise.all([
        apiRequest<AcademicGroup[]>('/groups/my', opts),
        apiPaginatedRequest<AcademicGroup>(`/groups?per_page=50${typeParam}`, opts),
      ]);
      setMyGroups(myRes.data);
      setDiscoverGroups(allRes.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load university academic groups.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, typeFilter]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const myGroupIds = useMemo(() => new Set(myGroups.map((g) => g.id)), [myGroups]);

  const visibleGroups = useMemo(() => {
    const source = tab === 'my' ? myGroups : discoverGroups;
    const term = search.trim().toLowerCase();
    return source.filter((g) => {
      if (typeFilter !== 'all' && g.type !== typeFilter) return false;
      if (!term) return true;
      return (
        g.name.toLowerCase().includes(term) ||
        (g.description ?? '').toLowerCase().includes(term) ||
        (g.course_offering?.course?.code ?? '').toLowerCase().includes(term) ||
        (g.department?.code ?? '').toLowerCase().includes(term)
      );
    });
  }, [tab, myGroups, discoverGroups, typeFilter, search]);

  const submitJoin = async (group: AcademicGroup, note?: string, tokenValue?: string) => {
    if (!token || !activeUniversityId) return;
    setJoiningId(group.id);
    setError(null);
    setActionBanner(null);

    try {
      const res = await apiRequest(`/groups/${group.id}/join`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          ...(note ? { message: note } : {}),
          ...(tokenValue ? { invite_token: tokenValue } : {}),
        },
      });
      setActionBanner(res.message || `Updated membership for ${group.name}.`);
      setJoinModalGroup(null);
      setJoinMessage('');
      setInviteToken('');
      await loadGroups();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not join group.');
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t.groups.title}</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Course, section, department, announcement, and study groups isolated to your active
              university.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('my')}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                tab === 'my'
                  ? 'bg-[var(--uc-brand)] text-white'
                  : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
              )}
            >
              {t.groups.myGroups} ({myGroups.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('discover')}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                tab === 'discover'
                  ? 'bg-[var(--uc-brand)] text-white'
                  : 'text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
              )}
            >
              {t.groups.discoverGroups}
            </button>
          </div>
        </div>

        {/* Search & Group Type Filter */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--uc-text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search groups by name, course code, or department..."
              className="pl-9"
            />
          </div>
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="sm:w-56"
            aria-label="Filter by group type"
          >
            {GROUP_TYPES.map((gt) => (
              <option key={gt} value={gt}>
                {gt === 'all' ? t.common.all : gt.replace(/_/g, ' ')}
              </option>
            ))}
          </Select>
        </div>

        {error ? (
          <ErrorBanner message={error} onRetry={() => void loadGroups()} retryLabel={t.common.retry} />
        ) : null}

        {actionBanner ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            {actionBanner}
          </div>
        ) : null}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : visibleGroups.length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title={t.groups.noGroupsFound} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleGroups.map((group) => {
              const isJoined = myGroupIds.has(group.id);
              const needsApproval =
                group.join_policy === 'approval_required' || group.join_policy === 'invite_only';

              return (
                <Card key={group.id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="brand" className="capitalize">
                        {group.type.replace(/_/g, ' ')}
                      </Badge>
                      {group.course_offering?.course ? (
                        <Badge tone="info">{group.course_offering.course.code}</Badge>
                      ) : null}
                      {group.is_read_only ? (
                        <Badge tone="warning">
                          <Megaphone className="h-3 w-3" />
                          Announcement
                        </Badge>
                      ) : null}
                      {group.is_private ? (
                        <Badge tone="neutral">
                          <Lock className="h-3 w-3" />
                          Private
                        </Badge>
                      ) : null}
                    </div>

                    <h2 className="mt-3 text-base font-semibold text-[var(--uc-text)]">
                      {group.name}
                    </h2>
                    {group.description ? (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--uc-text-secondary)]">
                        {group.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--uc-border)] pt-3">
                    <span className="text-xs text-[var(--uc-text-muted)] tabular-nums">
                      {group.member_count} {t.groups.members}
                      {group.department ? ` · ${group.department.code}` : ''}
                    </span>

                    {isJoined ? (
                      <Link
                        href={
                          group.conversation?.id
                            ? `/chats?conversation=${group.conversation.id}`
                            : '/chats'
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--uc-brand-soft)] px-3 text-xs font-semibold text-[var(--uc-brand)] hover:bg-blue-100 dark:hover:bg-blue-950"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        {t.groups.openChat}
                      </Link>
                    ) : (
                      <Button
                        size="sm"
                        disabled={joiningId === group.id}
                        onClick={() => {
                          if (needsApproval) {
                            setJoinModalGroup(group);
                          } else {
                            void submitJoin(group);
                          }
                        }}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {needsApproval ? t.groups.requestJoin : t.groups.joinGroup}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={joinModalGroup !== null}
        title={joinModalGroup ? `${t.groups.requestJoin}: ${joinModalGroup.name}` : ''}
        onClose={() => setJoinModalGroup(null)}
      >
        {joinModalGroup ? (
          <div className="space-y-4">
            {joinModalGroup.join_policy === 'invite_only' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                  Invite Token
                </label>
                <Input
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  placeholder="Paste group invitation token"
                />
              </div>
            ) : null}
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Message for Moderator (optional)
              </label>
              <Textarea
                rows={3}
                value={joinMessage}
                onChange={(e) => setJoinMessage(e.target.value)}
                placeholder="Include your section or enrollment note..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setJoinModalGroup(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={joiningId === joinModalGroup.id}
                onClick={() => void submitJoin(joinModalGroup, joinMessage, inviteToken)}
              >
                {t.common.submit}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}
