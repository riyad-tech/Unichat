'use client';

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  FileText,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Pin,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import {
  AvatarBadge,
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  cn,
} from '@/components/ui/Primitives';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  downloadProtectedFile,
} from '@/lib/api/client';
import type { ChatMessage, ConversationSummary } from '@/lib/api/types';
import { createUniChatEcho } from '@/lib/realtime/echo';
import { formatUtcTimestamp } from '@/lib/time/format';
import { useApp } from '@/providers/AppProviders';

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '🎉', '✅'];

function ChatsWorkspace() {
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get('conversation');
  const { token, user, activeUniversityId, activeMembership, t } = useApp();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [sidebarSearch, setSidebarSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // In-chat search
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ChatMessage[] | null>(null);

  // Composer state
  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);

  // Realtime typing & presence
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [onlineMembers, setOnlineMembers] = useState<Record<string, string>>({});
  const lastTypingPingRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.conversation_id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const getConversationTitle = useCallback(
    (conv: ConversationSummary): string => {
      if (conv.type === 'group' && conv.group) return conv.group.name;
      const peer = conv.participants.find((p) => p.membership_id !== activeMembership?.id);
      return peer?.name ?? 'Direct Chat';
    },
    [activeMembership?.id],
  );

  const loadConversations = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    setListError(null);
    try {
      const res = await apiPaginatedRequest<ConversationSummary>('/conversations?per_page=50', {
        token,
        universityId: activeUniversityId,
      });
      setConversations(res.data);
      setSelectedId((prev) => {
        if (prev && res.data.some((c) => c.conversation_id === prev)) return prev;
        if (
          initialConversationId &&
          res.data.some((c) => c.conversation_id === initialConversationId)
        ) {
          return initialConversationId;
        }
        return prev;
      });

      // Fetch online presence for direct chat peers
      const peerIds = Array.from(
        new Set(
          res.data
            .flatMap((c) => c.participants)
            .map((p) => p.membership_id)
            .filter((id) => id !== activeMembership?.id),
        ),
      );
      if (peerIds.length > 0) {
        try {
          const qs = peerIds.map((id) => `membership_ids[]=${encodeURIComponent(id)}`).join('&');
          const pres = await apiRequest<Record<string, { status: string }>>(`/presence?${qs}`, {
            token,
            universityId: activeUniversityId,
          });
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(pres.data ?? {})) {
            mapped[k] = v.status;
          }
          setOnlineMembers(mapped);
        } catch {
          // presence is best-effort
        }
      }
    } catch (err) {
      setListError(
        err instanceof ApiClientError ? err.message : 'Unable to load conversations.',
      );
    } finally {
      setLoadingList(false);
    }
  }, [token, activeUniversityId, activeMembership?.id, initialConversationId]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // Presence heartbeat while on Chats screen
  useEffect(() => {
    if (!token || !activeUniversityId) return;
    const ping = () => {
      void apiRequest('/presence', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { status: 'online' },
      }).catch(() => {});
    };
    ping();
    const id = window.setInterval(ping, 60_000);
    return () => window.clearInterval(id);
  }, [token, activeUniversityId]);

  // Load messages + pinned messages for selected conversation
  const loadConversationStream = useCallback(
    async (convId: string) => {
      if (!token || !activeUniversityId) return;
      setLoadingMessages(true);
      setChatError(null);
      setSearchResults(null);
      setInChatSearchOpen(false);
      setInChatSearchQuery('');

      try {
        const opts = { token, universityId: activeUniversityId };
        const [msgRes, pinRes] = await Promise.all([
          apiPaginatedRequest<ChatMessage>(`/conversations/${convId}/messages?per_page=40`, opts),
          apiRequest<ChatMessage[]>(`/conversations/${convId}/pinned-messages`, opts),
        ]);

        // Backend orders DESC by ULID; reverse to show chronological stream bottom-aligned
        const ordered = [...msgRes.data].reverse();
        setMessages(ordered);
        setNextCursor(
          msgRes.pagination && 'next_cursor' in msgRes.pagination
            ? msgRes.pagination.next_cursor
            : null,
        );
        setPinnedMessages(pinRes.data);

        const newest = ordered[ordered.length - 1];
        if (newest) {
          void apiRequest(`/conversations/${convId}/read`, {
            method: 'POST',
            token,
            universityId: activeUniversityId,
            body: { message_id: newest.id },
          })
            .then(() => {
              setConversations((prev) =>
                prev.map((c) =>
                  c.conversation_id === convId ? { ...c, unread_count: 0 } : c,
                ),
              );
            })
            .catch(() => {});
        }
      } catch (err) {
        setChatError(
          err instanceof ApiClientError ? err.message : 'Unable to load conversation messages.',
        );
      } finally {
        setLoadingMessages(false);
      }
    },
    [token, activeUniversityId],
  );

  useEffect(() => {
    if (selectedId) {
      void loadConversationStream(selectedId);
    } else {
      setMessages([]);
      setPinnedMessages([]);
      setNextCursor(null);
    }
  }, [selectedId, loadConversationStream]);

  // Scroll to bottom when new message arrives
  useEffect(() => {
    if (!loadingMessages && !loadingOlder) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loadingMessages, loadingOlder]);

  // Subscribe to Laravel Reverb private conversation channel (with 2.5s live-sync fallback when Reverb is not configured)
  useEffect(() => {
    if (!token || !activeUniversityId) return;
    const echo = createUniChatEcho(token, activeUniversityId);

    if (!echo) {
      let stopped = false;
      const poll = async () => {
        if (stopped || document.hidden) return;
        const opts = { token, universityId: activeUniversityId };
        try {
          const convRes = await apiPaginatedRequest<ConversationSummary>(
            '/conversations?per_page=50',
            opts,
          );
          if (!stopped) {
            setConversations(convRes.data);
          }
          if (selectedId && !stopped) {
            const msgRes = await apiPaginatedRequest<ChatMessage>(
              `/conversations/${selectedId}/messages?per_page=40`,
              opts,
            );
            const latestOrdered = [...msgRes.data].reverse();
            if (!stopped) {
              setMessages((prev) => {
                const byId = new Map<string, ChatMessage>();
                for (const m of prev) byId.set(m.id, m);
                for (const m of latestOrdered) byId.set(m.id, m);
                return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
              });
              const newest = latestOrdered[latestOrdered.length - 1];
              if (newest && newest.sender_membership_id !== activeMembership?.id) {
                void apiRequest(`/conversations/${selectedId}/read`, {
                  method: 'POST',
                  token,
                  universityId: activeUniversityId,
                  body: { message_id: newest.id },
                }).catch(() => {});
              }
            }
          }
        } catch {
          // Transient poll failure ignored; next tick retries
        }
      };

      const intervalId = window.setInterval(() => {
        void poll();
      }, 2500);

      return () => {
        stopped = true;
        window.clearInterval(intervalId);
      };
    }

    if (!selectedId) {
      echo.disconnect();
      return;
    }

    const channelName = `university.${activeUniversityId}.conversation.${selectedId}`;
    const channel = echo.private(channelName);

    channel.listen('.message.sent', (event: ChatMessage & { message?: ChatMessage }) => {
      const incoming = event.message ?? (event.id ? event : null);
      if (!incoming) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming];
      });
    });

    channel.listen(
      '.user.typing',
      (event: { membership_id?: string; user_name?: string; is_typing?: boolean }) => {
        if (!event.membership_id || event.membership_id === activeMembership?.id) return;
        const memberId = event.membership_id;
        if (event.is_typing === false) {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[memberId];
            return next;
          });
        } else {
          setTypingUsers((prev) => ({
            ...prev,
            [memberId]: event.user_name ?? 'Someone',
          }));
          window.setTimeout(() => {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[memberId];
              return next;
            });
          }, 4500);
        }
      },
    );

    channel.listen('.message.read', () => {
      void loadConversationStream(selectedId);
    });

    return () => {
      echo.leave(channelName);
      echo.disconnect();
    };
  }, [token, activeUniversityId, selectedId, activeMembership?.id, loadConversationStream]);

  const handleLoadOlder = async () => {
    if (!token || !activeUniversityId || !selectedId || !nextCursor) return;
    setLoadingOlder(true);
    try {
      const res = await apiPaginatedRequest<ChatMessage>(
        `/conversations/${selectedId}/messages?per_page=40&cursor=${encodeURIComponent(nextCursor)}`,
        { token, universityId: activeUniversityId },
      );
      const older = [...res.data].reverse();
      setMessages((prev) => [...older, ...prev]);
      setNextCursor(
        res.pagination && 'next_cursor' in res.pagination ? res.pagination.next_cursor : null,
      );
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Unable to load older messages.');
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleTypingChange = (val: string) => {
    setComposerText(val);
    if (!token || !activeUniversityId || !selectedId) return;
    const now = Date.now();
    if (now - lastTypingPingRef.current > 2500 && val.trim().length > 0) {
      lastTypingPingRef.current = now;
      void apiRequest(`/conversations/${selectedId}/typing`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { is_typing: true },
      }).catch(() => {});
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !selectedId) return;
    const trimmed = composerText.trim();
    if (!trimmed && pendingFiles.length === 0) return;

    setSending(true);
    setChatError(null);

    try {
      if (editingMessage) {
        const res = await apiRequest<ChatMessage>(
          `/conversations/${selectedId}/messages/${editingMessage.id}`,
          {
            method: 'PATCH',
            token,
            universityId: activeUniversityId,
            body: { body: trimmed },
          },
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === editingMessage.id ? { ...m, ...res.data } : m)),
        );
        setEditingMessage(null);
        setComposerText('');
      } else {
        const idempotencyKey =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `msg-${Date.now()}`;

        let res;
        if (pendingFiles.length > 0) {
          const formData = new FormData();
          if (trimmed) formData.append('body', trimmed);
          if (replyingTo) formData.append('reply_to_message_id', replyingTo.id);
          for (const file of pendingFiles) {
            formData.append('attachments[]', file);
          }
          res = await apiRequest<ChatMessage>(`/conversations/${selectedId}/messages`, {
            method: 'POST',
            token,
            universityId: activeUniversityId,
            idempotencyKey,
            body: formData,
          });
        } else {
          res = await apiRequest<ChatMessage>(`/conversations/${selectedId}/messages`, {
            method: 'POST',
            token,
            universityId: activeUniversityId,
            idempotencyKey,
            body: {
              body: trimmed,
              message_type: 'text',
              ...(replyingTo ? { reply_to_message_id: replyingTo.id } : {}),
            },
          });
        }

        const created = res.data;
        setMessages((prev) =>
          prev.some((m) => m.id === created.id) ? prev : [...prev, created],
        );
        setComposerText('');
        setPendingFiles([]);
        setReplyingTo(null);
      }
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!token || !activeUniversityId || !selectedId) return;
    setReactionPickerMsgId(null);
    try {
      await apiRequest(`/conversations/${selectedId}/messages/${messageId}/reactions`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { emoji },
      });
      await loadConversationStream(selectedId);
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not update reaction.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!token || !activeUniversityId || !selectedId) return;
    try {
      await apiRequest(`/conversations/${selectedId}/messages/${messageId}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not delete message.');
    }
  };

  const handleInChatSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !selectedId) return;
    if (!inChatSearchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await apiPaginatedRequest<ChatMessage>(
        `/conversations/${selectedId}/messages/search?q=${encodeURIComponent(inChatSearchQuery.trim())}`,
        { token, universityId: activeUniversityId },
      );
      setSearchResults(res.data);
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Message search failed.');
    }
  };

  const filteredConversations = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const title = getConversationTitle(c).toLowerCase();
      const preview = (c.last_message?.body ?? '').toLowerCase();
      return title.includes(q) || preview.includes(q);
    });
  }, [conversations, sidebarSearch, getConversationTitle]);

  const activePeerStatus = useMemo(() => {
    if (!selectedConversation || selectedConversation.type !== 'direct') return null;
    const peer = selectedConversation.participants.find(
      (p) => p.membership_id !== activeMembership?.id,
    );
    if (!peer) return null;
    return onlineMembers[peer.membership_id] ?? 'offline';
  }, [selectedConversation, activeMembership?.id, onlineMembers]);

  const typingText = useMemo(() => {
    const names = Object.values(typingUsers);
    if (names.length === 0) return null;
    return `${names.join(', ')} ${t.chats.typingIndicator}`;
  }, [typingUsers, t.chats.typingIndicator]);

  const isAnnouncementReadOnly = Boolean(
    selectedConversation?.group?.is_read_only &&
      activeMembership?.role === 'student',
  );

  return (
    <AppShell fullBleed>
      <div className="flex h-[calc(100vh-4rem-4.25rem)] lg:h-[calc(100vh-4rem)] w-full overflow-hidden border-t border-[var(--uc-border)] bg-[var(--uc-surface)]">
        {/* Left Conversation Sidebar */}
        <aside
          className={cn(
            'flex w-full flex-col border-r border-[var(--uc-border)] bg-[var(--uc-surface)] md:w-80 lg:w-96 md:shrink-0',
            selectedId ? 'hidden md:flex' : 'flex',
          )}
        >
          <div className="border-b border-[var(--uc-border)] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--uc-text-muted)]" />
              <Input
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder={t.chats.searchPlaceholder}
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {listError ? (
              <div className="p-3">
                <ErrorBanner
                  message={listError}
                  onRetry={() => void loadConversations()}
                  retryLabel={t.common.retry}
                />
              </div>
            ) : loadingList ? (
              <div className="p-3">
                <LoadingSkeleton rows={5} />
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<MessageSquare className="h-5 w-5" />}
                  title={t.chats.noConversations}
                />
              </div>
            ) : (
              <div className="divide-y divide-[var(--uc-border)]">
                {filteredConversations.map((conv) => {
                  const title = getConversationTitle(conv);
                  const active = conv.conversation_id === selectedId;
                  const peer =
                    conv.type === 'direct'
                      ? conv.participants.find((p) => p.membership_id !== activeMembership?.id)
                      : null;
                  const isOnline = peer ? onlineMembers[peer.membership_id] === 'online' : false;

                  return (
                    <button
                      key={conv.conversation_id}
                      type="button"
                      onClick={() => setSelectedId(conv.conversation_id)}
                      className={cn(
                        'flex w-full items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--uc-brand-soft)]'
                          : 'hover:bg-[var(--uc-surface-subtle)]/70',
                      )}
                    >
                      <div className="relative">
                        <AvatarBadge name={title} />
                        {isOnline ? (
                          <span
                            title={t.chats.online}
                            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--uc-surface)]"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-[var(--uc-text)]">
                            {title}
                          </p>
                          {conv.last_message_at ? (
                            <span className="shrink-0 text-[10px] text-[var(--uc-text-muted)] tabular-nums">
                              {new Date(conv.last_message_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZone: tz,
                              })}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-xs text-[var(--uc-text-secondary)]">
                            {conv.last_message?.body ||
                              (conv.last_message?.message_type
                                ? `[${conv.last_message.message_type}]`
                                : 'No messages yet')}
                          </p>
                          {conv.unread_count > 0 ? (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--uc-brand)] px-1.5 text-[10px] font-bold text-white tabular-nums">
                              {conv.unread_count}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Active Chat Stream */}
        <section
          className={cn(
            'flex min-w-0 flex-1 flex-col bg-[var(--uc-bg)]',
            !selectedId ? 'hidden md:flex' : 'flex',
          )}
        >
          {!selectedConversation ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare className="h-6 w-6" />}
                title={t.chats.selectConversation}
                description="Choose a course group or direct chat from the sidebar to read and send messages."
              />
            </div>
          ) : (
            <>
              {/* Active Conversation Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[var(--uc-border)] bg-[var(--uc-surface)] px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Back to conversations"
                    className="rounded-lg p-1.5 text-[var(--uc-text-secondary)] hover:bg-[var(--uc-surface-subtle)] md:hidden cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <AvatarBadge name={getConversationTitle(selectedConversation)} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {getConversationTitle(selectedConversation)}
                    </p>
                    <p className="truncate text-xs text-[var(--uc-text-muted)]">
                      {typingText
                        ? typingText
                        : selectedConversation.type === 'group' && selectedConversation.group
                          ? `${selectedConversation.group.member_count} ${t.groups.members} · ${selectedConversation.group.type.replace(/_/g, ' ')}`
                          : activePeerStatus === 'online'
                            ? t.chats.online
                            : t.chats.offline}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setInChatSearchOpen((prev) => !prev);
                      setSearchResults(null);
                    }}
                    aria-label="Search messages"
                  >
                    <Search className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* In-chat Search Bar */}
              {inChatSearchOpen ? (
                <form
                  onSubmit={handleInChatSearch}
                  className="flex items-center gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 px-4 py-2"
                >
                  <Input
                    value={inChatSearchQuery}
                    onChange={(e) => setInChatSearchQuery(e.target.value)}
                    placeholder="Search messages in this chat..."
                    className="h-8 text-xs"
                  />
                  <Button type="submit" size="sm">
                    {t.common.search}
                  </Button>
                  {searchResults !== null ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearchResults(null);
                        setInChatSearchQuery('');
                      }}
                    >
                      {t.common.close}
                    </Button>
                  ) : null}
                </form>
              ) : null}

              {/* Pinned Message Strip */}
              {pinnedMessages.length > 0 ? (
                <div className="flex items-center gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-brand-soft)]/50 px-4 py-2 text-xs">
                  <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--uc-brand)]" />
                  <span className="font-semibold text-[var(--uc-brand)]">
                    {t.chats.pinnedMessages}:
                  </span>
                  <span className="truncate text-[var(--uc-text-secondary)]">
                    {pinnedMessages[0]?.body || `[${pinnedMessages[0]?.message_type}]`}
                  </span>
                </div>
              ) : null}

              {chatError ? (
                <div className="p-3">
                  <ErrorBanner message={chatError} />
                </div>
              ) : null}

              {/* Message Stream */}
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {nextCursor && !searchResults ? (
                  <div className="flex justify-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                    >
                      {loadingOlder ? t.common.loading : t.chats.loadOlder}
                    </Button>
                  </div>
                ) : null}

                {loadingMessages ? (
                  <LoadingSkeleton rows={4} />
                ) : (searchResults ?? messages).length === 0 ? (
                  <EmptyState
                    icon={<MessageSquare className="h-5 w-5" />}
                    title={searchResults ? t.common.noResults : 'Start the conversation'}
                  />
                ) : (
                  (searchResults ?? messages).map((msg) => {
                    const isMine = msg.sender_membership_id === activeMembership?.id;
                    const reactionGroups = (msg.reactions ?? []).reduce<
                      Record<string, { count: number; mine: boolean }>
                    >((acc, r) => {
                      const entry = acc[r.emoji] ?? { count: 0, mine: false };
                      entry.count += 1;
                      if (r.membership_id === activeMembership?.id) entry.mine = true;
                      acc[r.emoji] = entry;
                      return acc;
                    }, {});

                    return (
                      <div
                        key={msg.id}
                        className={cn('group flex flex-col', isMine ? 'items-end' : 'items-start')}
                      >
                        <div
                          className={cn(
                            'relative max-w-[85%] sm:max-w-[70%] rounded-2xl border px-3.5 py-2.5 shadow-2xs',
                            isMine
                              ? 'rounded-br-sm border-blue-200 bg-[var(--uc-chat-out)] dark:border-blue-800/70'
                              : 'rounded-bl-sm border-[var(--uc-border)] bg-[var(--uc-chat-in)]',
                          )}
                        >
                          {!isMine && selectedConversation.type === 'group' ? (
                            <p className="mb-1 text-[11px] font-semibold text-[var(--uc-brand)]">
                              {msg.sender?.user?.name ?? 'Member'}
                            </p>
                          ) : null}

                          {msg.reply_to ? (
                            <div className="mb-2 rounded-lg border-l-2 border-[var(--uc-brand)] bg-black/5 px-2.5 py-1 text-xs dark:bg-white/5">
                              <p className="truncate text-[var(--uc-text-secondary)]">
                                {msg.reply_to.body || `[${msg.reply_to.message_type}]`}
                              </p>
                            </div>
                          ) : null}

                          {msg.body ? (
                            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--uc-text)]">
                              {msg.body}
                            </p>
                          ) : null}

                          {msg.attachments && msg.attachments.length > 0 ? (
                            <div className="mt-2 space-y-1.5">
                              {msg.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => {
                                    if (!token || !activeUniversityId || !selectedId) return;
                                    void downloadProtectedFile(
                                      `/conversations/${selectedId}/attachments/${att.file_object_id}`,
                                      att.file_object?.original_name ?? 'attachment',
                                      { token, universityId: activeUniversityId },
                                    ).catch(() =>
                                      setChatError('Failed to download protected attachment.'),
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface)]/80 px-2.5 py-1.5 text-left text-xs hover:border-[var(--uc-brand)] cursor-pointer"
                                >
                                  <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--uc-brand)]" />
                                  <span className="min-w-0 flex-1 truncate font-medium">
                                    {att.file_object?.original_name ?? 'Attachment'}
                                  </span>
                                  <Download className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                                </button>
                              ))}
                            </div>
                          ) : null}

                          {/* Timestamp + Read Receipt */}
                          <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] text-[var(--uc-text-muted)] tabular-nums">
                            {msg.edited_at ? <span>(edited)</span> : null}
                            <span>{formatUtcTimestamp(msg.created_at, tz)}</span>
                            {isMine ? (
                              (msg.read_receipts_count ?? 0) > 0 ? (
                                <CheckCheck
                                  className="h-3.5 w-3.5 text-[var(--uc-brand)]"
                                  aria-label={t.chats.read}
                                />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )
                            ) : null}
                          </div>

                          {/* Quick Action Strip */}
                          <div
                            className={cn(
                              'mt-1.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity',
                              isMine ? 'justify-end' : 'justify-start',
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessage(null);
                                setReplyingTo(msg);
                              }}
                              title="Reply"
                              className="rounded p-1 text-[var(--uc-text-muted)] hover:bg-black/5 hover:text-[var(--uc-text)] dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                              }
                              title="React"
                              className="rounded p-1 text-[var(--uc-text-muted)] hover:bg-black/5 hover:text-[var(--uc-text)] dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Smile className="h-3.5 w-3.5" />
                            </button>
                            {isMine ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setEditingMessage(msg);
                                    setComposerText(msg.body ?? '');
                                  }}
                                  title={t.common.edit}
                                  className="rounded p-1 text-[var(--uc-text-muted)] hover:bg-black/5 hover:text-[var(--uc-text)] dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                  title={t.common.delete}
                                  className="rounded p-1 text-[var(--uc-text-muted)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : null}
                          </div>

                          {/* Reaction Picker Popover */}
                          {reactionPickerMsgId === msg.id ? (
                            <div className="mt-1 inline-flex gap-1 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface)] px-2 py-1 shadow-md">
                              {QUICK_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void handleToggleReaction(msg.id, emoji)}
                                  className="rounded-full px-1 text-sm hover:scale-125 transition-transform cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        {/* Rendered Reactions */}
                        {Object.keys(reactionGroups).length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {Object.entries(reactionGroups).map(([emoji, info]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleToggleReaction(msg.id, emoji)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs tabular-nums cursor-pointer',
                                  info.mine
                                    ? 'border-[var(--uc-brand)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                                    : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)]',
                                )}
                              >
                                <span>{emoji}</span>
                                <span>{info.count}</span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              {isAnnouncementReadOnly ? (
                <div className="flex items-center justify-center gap-2 border-t border-[var(--uc-border)] bg-[var(--uc-surface)] px-4 py-3 text-xs text-[var(--uc-text-secondary)]">
                  <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{t.chats.announcementOnly}</span>
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="border-t border-[var(--uc-border)] bg-[var(--uc-surface)] p-3"
                >
                  {replyingTo || editingMessage ? (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-[var(--uc-brand)] bg-[var(--uc-surface-subtle)] px-3 py-1.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--uc-brand)]">
                          {editingMessage ? t.chats.editingMessage : t.chats.replyingTo}:
                        </span>{' '}
                        <span className="truncate text-[var(--uc-text-secondary)]">
                          {(editingMessage ?? replyingTo)?.body || '[Attachment]'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(null);
                          setEditingMessage(null);
                        }}
                        className="text-[var(--uc-text-muted)] hover:text-[var(--uc-text)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  {pendingFiles.length > 0 ? (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {pendingFiles.map((file, idx) => (
                        <Badge key={`${file.name}-${idx}`} tone="brand">
                          <span className="max-w-[160px] truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2">
                    {!editingMessage ? (
                      <label
                        title={t.chats.attachFile}
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]"
                      >
                        <Paperclip className="h-4 w-4" />
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files ?? []).slice(0, 5);
                            setPendingFiles(files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    ) : null}

                    <Input
                      value={composerText}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      placeholder={t.chats.typeMessage}
                      className="flex-1"
                    />

                    <Button
                      type="submit"
                      disabled={sending || (!composerText.trim() && pendingFiles.length === 0)}
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">{t.common.send}</span>
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default function ChatsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Loading chats...</div>}>
      <ChatsWorkspace />
    </Suspense>
  );
}
