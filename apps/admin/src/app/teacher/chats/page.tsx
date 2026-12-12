'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, CheckCheck, MessageSquare, Search, Send } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import { Button, Card, ErrorBanner, Input, LoadingRows, cn } from '@/components/ui/Primitives';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  formatTimestamp,
} from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface ParticipantSummary {
  membership_id: string;
  name: string | null;
}

interface ConversationRow {
  conversation_id: string;
  type: 'direct' | 'group';
  group: { id: string; name: string; type: string; member_count: number } | null;
  participants: ParticipantSummary[];
  unread_count: number;
  last_message: { id: string; body: string | null; message_type: string } | null;
  last_message_at: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_membership_id: string;
  message_type: string;
  body: string | null;
  created_at: string;
  read_receipts_count?: number;
  sender?: { user?: { name: string } | null } | null;
}

export default function TeacherChatsPage() {
  const { token, activeUniversityId, activeMembership } = useAdminAuth();

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  const getTitle = useCallback(
    (c: ConversationRow) => {
      if (c.type === 'group' && c.group) return c.group.name;
      const peer = c.participants.find((p) => p.membership_id !== activeMembership?.id);
      return peer?.name ?? 'Direct Student Chat';
    },
    [activeMembership?.id],
  );

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!token || !activeUniversityId) {
        setLoadingList(false);
        return;
      }
      if (!silent) setLoadingList(true);
      try {
        const res = await apiPaginatedRequest<ConversationRow>('/conversations?per_page=50', {
          token,
          universityId: activeUniversityId,
        });
        setConversations(res.data);
        setSelectedId((prev) => prev ?? res.data[0]?.conversation_id ?? null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load chats.');
        }
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [token, activeUniversityId],
  );

  const loadMessages = useCallback(
    async (convId: string, silent = false) => {
      if (!token || !activeUniversityId) return;
      if (!silent) setLoadingMsgs(true);
      try {
        const res = await apiPaginatedRequest<MessageRow>(
          `/conversations/${convId}/messages?per_page=40`,
          { token, universityId: activeUniversityId },
        );
        const ordered = [...res.data].reverse();
        setMessages((prev) => {
          if (!silent) return ordered;
          const byId = new Map<string, MessageRow>();
          for (const m of prev) byId.set(m.id, m);
          for (const m of ordered) byId.set(m.id, m);
          return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
        });

        const newest = ordered[ordered.length - 1];
        if (newest && newest.sender_membership_id !== activeMembership?.id) {
          void apiRequest(`/conversations/${convId}/read`, {
            method: 'POST',
            token,
            universityId: activeUniversityId,
            body: { message_id: newest.id },
          }).catch(() => {});
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load messages.');
        }
      } finally {
        if (!silent) setLoadingMsgs(false);
      }
    },
    [token, activeUniversityId, activeMembership?.id],
  );

  useEffect(() => {
    void loadConversations(false);
  }, [loadConversations]);

  useEffect(() => {
    if (selectedId) {
      void loadMessages(selectedId, false);
    }
  }, [selectedId, loadMessages]);

  // Automatic 2.5s live refresh for incoming student & group messages
  useEffect(() => {
    if (!token || !activeUniversityId) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void loadConversations(true);
      if (selectedId) {
        void loadMessages(selectedId, true);
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [token, activeUniversityId, selectedId, loadConversations, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !selectedId || !text.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiRequest<MessageRow>(`/conversations/${selectedId}/messages`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { body: text.trim(), message_type: 'text' },
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data],
      );
      setText('');
      void loadConversations(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const selectedConv = useMemo(
    () => conversations.find((c) => c.conversation_id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => getTitle(c).toLowerCase().includes(q));
  }, [conversations, search, getTitle]);

  return (
    <PortalShell portal="teacher">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Student & Group Messages</h1>
          <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
            Live direct chats with students and your course group conversations.
          </p>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        <Card className="flex h-[70vh] overflow-hidden">
          {/* Sidebar */}
          <div
            className={cn(
              'flex w-full flex-col border-r border-[var(--uc-border)] md:w-80 md:shrink-0',
              selectedId ? 'hidden md:flex' : 'flex',
            )}
          >
            <div className="border-b border-[var(--uc-border)] p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search conversations..."
                  className="pl-9"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--uc-border)]">
              {loadingList ? (
                <div className="p-3">
                  <LoadingRows rows={4} />
                </div>
              ) : filtered.length === 0 ? (
                <p className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                  No conversations yet.
                </p>
              ) : (
                filtered.map((c) => {
                  const title = getTitle(c);
                  const active = c.conversation_id === selectedId;
                  return (
                    <button
                      key={c.conversation_id}
                      type="button"
                      onClick={() => setSelectedId(c.conversation_id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--uc-brand-soft)]'
                          : 'hover:bg-[var(--uc-surface-subtle)]/70',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--uc-text-muted)]">
                          {c.last_message?.body || c.last_message?.message_type || 'No messages'}
                        </p>
                      </div>
                      {c.unread_count > 0 ? (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--uc-brand)] px-1.5 text-[10px] font-bold text-white tabular-nums">
                          {c.unread_count}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Chat Stream */}
          <div
            className={cn(
              'flex min-w-0 flex-1 flex-col bg-[var(--uc-bg)]',
              !selectedId ? 'hidden md:flex' : 'flex',
            )}
          >
            {!selectedConv ? (
              <div className="flex flex-1 flex-col items-center justify-center text-xs text-[var(--uc-text-muted)]">
                <MessageSquare className="mb-2 h-6 w-6" />
                Select a conversation to view messages.
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-surface)] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="rounded-lg p-1 md:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div>
                    <p className="text-sm font-semibold">{getTitle(selectedConv)}</p>
                    <p className="text-[11px] text-[var(--uc-text-muted)]">
                      {selectedConv.type === 'group'
                        ? `${selectedConv.group?.member_count ?? 0} members`
                        : 'Direct Chat'}
                    </p>
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                  {loadingMsgs ? (
                    <LoadingRows rows={3} />
                  ) : messages.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--uc-text-muted)]">
                      No messages in this conversation yet.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isMine = m.sender_membership_id === activeMembership?.id;
                      return (
                        <div
                          key={m.id}
                          className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}
                        >
                          <div
                            className={cn(
                              'max-w-[78%] rounded-2xl border px-3.5 py-2 text-xs',
                              isMine
                                ? 'rounded-br-sm border-blue-200 bg-blue-50 text-slate-900 dark:border-blue-800 dark:bg-blue-950 dark:text-slate-100'
                                : 'rounded-bl-sm border-[var(--uc-border)] bg-[var(--uc-surface)]',
                            )}
                          >
                            {!isMine && selectedConv.type === 'group' ? (
                              <p className="mb-0.5 text-[10px] font-semibold text-[var(--uc-brand)]">
                                {m.sender?.user?.name ?? 'Student'}
                              </p>
                            ) : null}
                            <p className="whitespace-pre-wrap text-sm">{m.body}</p>
                            <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[var(--uc-text-muted)]">
                              <span>{formatTimestamp(m.created_at)}</span>
                              {isMine ? (
                                (m.read_receipts_count ?? 0) > 0 ? (
                                  <CheckCheck className="h-3 w-3 text-[var(--uc-brand)]" />
                                ) : (
                                  <Check className="h-3 w-3" />
                                )
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                <form
                  onSubmit={handleSend}
                  className="flex items-center gap-2 border-t border-[var(--uc-border)] bg-[var(--uc-surface)] p-3"
                >
                  <Input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Reply to message..."
                    className="flex-1"
                  />
                  <Button type="submit" disabled={sending || !text.trim()}>
                    <Send className="h-4 w-4" />
                    Send
                  </Button>
                </form>
              </>
            )}
          </div>
        </Card>
      </div>
    </PortalShell>
  );
}
