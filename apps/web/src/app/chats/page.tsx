'use client';

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Forward,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { ChatProfileDrawer } from '@/components/chat/ChatProfileDrawer';
import { ForwardMessageModal } from '@/components/chat/ForwardMessageModal';
import { StartTeacherChatModal } from '@/components/chat/StartTeacherChatModal';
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
import type {
  AuthorizedContactTeacher,
  ChatMessage,
  ConversationParticipantSummary,
  ConversationProfileResponse,
  ConversationSummary,
  PresenceSnapshot,
  ReactionSummaryItem,
} from '@/lib/api/types';
import { createUniChatEcho } from '@/lib/realtime/echo';
import { formatLastSeenLabel } from '@/lib/realtime/presence';
import { useApp } from '@/providers/AppProviders';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '👏', '😮', '✅'];
const COMPOSER_EMOJIS = [
  '😀', '😊', '😂', '🙏', '👍', '❤️', '🔥', '🎉', '✅', '📚', '📝', '🎓', '💡', '👏', '🤝', '⏰',
];

type SidebarFilter = 'all' | 'unread' | 'teachers' | 'groups';

function normalizeReactions(msg: ChatMessage): ReactionSummaryItem[] {
  if (msg.reactions_summary && msg.reactions_summary.length > 0) {
    return msg.reactions_summary;
  }
  const map = new Map<string, ReactionSummaryItem>();
  for (const r of msg.reactions ?? []) {
    const existing = map.get(r.emoji) ?? {
      emoji: r.emoji,
      count: 0,
      membership_ids: [],
      users: [],
    };
    if (!existing.membership_ids.includes(r.membership_id)) {
      existing.count += 1;
      existing.membership_ids.push(r.membership_id);
      existing.users.push({
        membership_id: r.membership_id,
        name: r.membership?.user?.name ?? null,
      });
    }
    map.set(r.emoji, existing);
  }
  return Array.from(map.values());
}

function getDateSeparatorLabel(isoUtc: string, tz: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const dayStr = fmt.format(d);
  const todayStr = fmt.format(new Date());
  const yestStr = fmt.format(new Date(Date.now() - 86_400_000));
  if (dayStr === todayStr) return 'Today';
  if (dayStr === yestStr) return 'Yesterday';
  return dayStr;
}

function formatMessageClock(isoUtc: string, tz: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: tz });
}

function roleChipLabel(role?: string): string | null {
  if (role === 'teacher') return 'Teacher';
  if (role === 'cr_moderator') return 'CR';
  if (role === 'university_admin' || role === 'department_admin') return 'Admin';
  return null;
}

function ChatsWorkspace() {
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get('conversation');
  const { token, user, activeUniversityId, activeMembership, t } = useApp();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('all');

  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [initialUnreadAnchorId, setInitialUnreadAnchorId] = useState<string | null>(null);

  // Right profile sidebar & categories accordion
  const [profileOpen, setProfileOpen] = useState(true);
  const [expandedCategory, setExpandedCategory] = useState<'important' | 'teachers' | 'groups' | null>('teachers');
  const [profileData, setProfileData] = useState<ConversationProfileResponse | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Start Teacher Chat modal
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [authorizedTeachers, setAuthorizedTeachers] = useState<AuthorizedContactTeacher[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(false);
  const [startingTeacherId, setStartingTeacherId] = useState<string | null>(null);

  // Forward message modal & delete confirmation
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [forwardingTargetId, setForwardingTargetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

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
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);

  // Live typing & presence overrides
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [presenceOverrides, setPresenceOverrides] = useState<Record<string, PresenceSnapshot>>({});
  const lastTypingPingRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const flashToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.conversation_id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const getPeer = useCallback(
    (conv: ConversationSummary): ConversationParticipantSummary | null => {
      if (conv.type !== 'direct') return null;
      return conv.participants.find((p) => p.membership_id !== activeMembership?.id) ?? null;
    },
    [activeMembership?.id],
  );

  const getPeerPresence = useCallback(
    (peer: ConversationParticipantSummary | null): PresenceSnapshot | null => {
      if (!peer) return null;
      return presenceOverrides[peer.membership_id] ?? peer.presence ?? null;
    },
    [presenceOverrides],
  );

  const getConversationTitle = useCallback(
    (conv: ConversationSummary): string => {
      if (conv.type === 'group' && conv.group) return conv.group.name;
      const peer = getPeer(conv);
      return peer?.name ?? 'Direct Chat';
    },
    [getPeer],
  );

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!token || !activeUniversityId) {
        setLoadingList(false);
        return;
      }
      if (!silent) {
        setLoadingList(true);
        setListError(null);
      }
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
      } catch (err) {
        if (!silent) {
          setListError(
            err instanceof ApiClientError ? err.message : 'Unable to load conversations.',
          );
        }
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [token, activeUniversityId, initialConversationId],
  );

  const loadProfile = useCallback(
    async (convId: string) => {
      if (!token || !activeUniversityId) return;
      setLoadingProfile(true);
      try {
        const res = await apiRequest<ConversationProfileResponse>(
          `/conversations/${convId}/profile`,
          { token, universityId: activeUniversityId },
        );
        setProfileData(res.data);
      } catch {
        setProfileData(null);
      } finally {
        setLoadingProfile(false);
      }
    },
    [token, activeUniversityId],
  );

  const loadAuthorizedTeachers = useCallback(async () => {
    if (!token || !activeUniversityId) return;
    setLoadingTeachers(true);
    try {
      const res = await apiRequest<{ teachers: AuthorizedContactTeacher[] }>(
        '/conversations/contacts',
        { token, universityId: activeUniversityId },
      );
      setAuthorizedTeachers(res.data.teachers ?? []);
    } catch {
      setAuthorizedTeachers([]);
    } finally {
      setLoadingTeachers(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void loadConversations(false);
  }, [loadConversations]);

  useEffect(() => {
    if (teacherModalOpen) {
      void loadAuthorizedTeachers();
    }
  }, [teacherModalOpen, loadAuthorizedTeachers]);

  // Load messages + pinned messages + profile for selected conversation
  const loadConversationStream = useCallback(
    async (convId: string) => {
      if (!token || !activeUniversityId) return;
      setLoadingMessages(true);
      setChatError(null);
      setSearchResults(null);
      setInChatSearchOpen(false);
      setInChatSearchQuery('');

      const activeConvSnapshot = conversations.find((c) => c.conversation_id === convId);
      setInitialUnreadAnchorId(
        activeConvSnapshot && activeConvSnapshot.unread_count > 0
          ? activeConvSnapshot.last_read_message_id
          : null,
      );

      try {
        const opts = { token, universityId: activeUniversityId };
        const [msgRes, pinRes] = await Promise.all([
          apiPaginatedRequest<ChatMessage>(`/conversations/${convId}/messages?per_page=40`, opts),
          apiRequest<ChatMessage[]>(`/conversations/${convId}/pinned-messages`, opts),
        ]);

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
    [token, activeUniversityId, conversations],
  );

  useEffect(() => {
    if (selectedId) {
      void loadConversationStream(selectedId);
      void loadProfile(selectedId);
    } else {
      setMessages([]);
      setPinnedMessages([]);
      setNextCursor(null);
      setProfileData(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, token, activeUniversityId]);

  useEffect(() => {
    if (!loadingMessages && !loadingOlder) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loadingMessages, loadingOlder]);

  // Real-time Laravel Reverb subscriptions + 2.5s live-sync fallback when Reverb is not configured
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
          // Next poll tick recovers automatically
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

    // Subscribe to university presence channel for real-time online/offline updates
    const presenceChannelName = `university.${activeUniversityId}.presence`;
    const presenceChannel = echo.private(presenceChannelName);
    presenceChannel.listen(
      '.user.presence',
      (event: {
        membership_id?: string;
        status?: string;
        is_online?: boolean;
        active_connections?: number;
        last_seen_at?: string;
      }) => {
        if (!event.membership_id) return;
        const mid = event.membership_id;
        setPresenceOverrides((prev) => ({
          ...prev,
          [mid]: {
            status: event.status ?? 'offline',
            is_online: Boolean(event.is_online ?? event.status === 'online'),
            last_seen_at: event.last_seen_at ?? null,
            last_seen_label: event.is_online ? 'Active now' : 'Active just now',
            availability_status: prev[mid]?.availability_status ?? 'available',
            active_connections: event.active_connections ?? 0,
          },
        }));
      },
    );

    if (!selectedId) {
      return () => {
        echo.leave(presenceChannelName);
        echo.disconnect();
      };
    }

    const channelName = `university.${activeUniversityId}.conversation.${selectedId}`;
    const channel = echo.private(channelName);

    channel.listen('.message.sent', (event: ChatMessage & { message?: ChatMessage }) => {
      const incoming = event.message ?? (event.id ? event : null);
      if (!incoming) return;
      setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
      void loadConversations(true);
    });

    channel.listen(
      '.message.reaction.updated',
      (event: { message_id?: string; reactions_summary?: ReactionSummaryItem[] }) => {
        if (!event.message_id || !event.reactions_summary) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id
              ? { ...m, reactions_summary: event.reactions_summary }
              : m,
          ),
        );
      },
    );

    channel.listen(
      '.message.updated',
      (event: { message_id?: string; body?: string; edited_at?: string }) => {
        if (!event.message_id) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id
              ? { ...m, body: event.body ?? m.body, edited_at: event.edited_at ?? m.edited_at }
              : m,
          ),
        );
      },
    );

    channel.listen('.message.deleted', (event: { message_id?: string }) => {
      if (!event.message_id) return;
      setMessages((prev) => prev.filter((m) => m.id !== event.message_id));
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
      echo.leave(presenceChannelName);
      echo.disconnect();
    };
  }, [token, activeUniversityId, selectedId, activeMembership?.id, loadConversations, loadConversationStream]);

  const handleStartTeacherChat = async (teacher: AuthorizedContactTeacher) => {
    if (!token || !activeUniversityId) return;
    if (teacher.conversation_id) {
      setSelectedId(teacher.conversation_id);
      setTeacherModalOpen(false);
      return;
    }
    setStartingTeacherId(teacher.membership_id);
    setChatError(null);
    try {
      const res = await apiRequest<{ id: string }>('/conversations/direct', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { target_membership_id: teacher.membership_id },
      });
      await loadConversations(true);
      setSelectedId(res.data.id);
      setTeacherModalOpen(false);
    } catch (err) {
      setChatError(
        err instanceof ApiClientError ? err.message : 'Unable to start conversation with teacher.',
      );
    } finally {
      setStartingTeacherId(null);
    }
  };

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

  const submitMessage = async () => {
    if (!token || !activeUniversityId || !selectedId || sending) return;
    const trimmed = composerText.trim();
    if (!trimmed && pendingFiles.length === 0) return;

    setSending(true);
    setChatError(null);
    setComposerEmojiOpen(false);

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

        const created = { ...res.data, reactions_summary: res.data.reactions_summary ?? [] };
        setMessages((prev) =>
          prev.some((m) => m.id === created.id) ? prev : [...prev, created],
        );
        setComposerText('');
        setPendingFiles([]);
        setReplyingTo(null);
        void loadConversations(true);
      }
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  // Optimistic reaction toggle with rollback on failure
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!token || !activeUniversityId || !selectedId || !activeMembership) return;
    setReactionPickerMsgId(null);

    const myId = activeMembership.id;
    const myName = user?.name ?? 'You';
    const snapshot = messages;

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const current = normalizeReactions(m).map((g) => ({
          ...g,
          membership_ids: [...g.membership_ids],
          users: [...g.users],
        }));
        const existingIdx = current.findIndex((g) => g.emoji === emoji);
        const group = existingIdx >= 0 ? current[existingIdx] : undefined;
        if (group) {
          if (group.membership_ids.includes(myId)) {
            group.membership_ids = group.membership_ids.filter((id) => id !== myId);
            group.users = group.users.filter((u) => u.membership_id !== myId);
            group.count = Math.max(0, group.count - 1);
            if (group.count === 0) current.splice(existingIdx, 1);
          } else {
            group.membership_ids.push(myId);
            group.users.push({ membership_id: myId, name: myName });
            group.count += 1;
          }
        } else {
          current.push({
            emoji,
            count: 1,
            membership_ids: [myId],
            users: [{ membership_id: myId, name: myName }],
          });
        }
        return { ...m, reactions_summary: current };
      }),
    );

    try {
      const res = await apiRequest<{ reactions_summary: ReactionSummaryItem[] }>(
        `/conversations/${selectedId}/messages/${messageId}/reactions`,
        {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: { emoji },
        },
      );
      if (res.data?.reactions_summary) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, reactions_summary: res.data.reactions_summary } : m,
          ),
        );
      }
    } catch (err) {
      setMessages(snapshot);
      setChatError(err instanceof ApiClientError ? err.message : 'Could not update reaction.');
    }
  };

  const handlePinToggle = async (msg: ChatMessage) => {
    if (!token || !activeUniversityId || !selectedId) return;
    try {
      await apiRequest(`/conversations/${selectedId}/messages/${msg.id}/pin`, {
        method: msg.is_pinned ? 'DELETE' : 'POST',
        token,
        universityId: activeUniversityId,
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, is_pinned: !msg.is_pinned } : m)),
      );
      const pinRes = await apiRequest<ChatMessage[]>(
        `/conversations/${selectedId}/pinned-messages`,
        { token, universityId: activeUniversityId },
      );
      setPinnedMessages(pinRes.data);
      flashToast(msg.is_pinned ? 'Message unpinned' : 'Message pinned');
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not update pin state.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!token || !activeUniversityId || !selectedId) return;
    setConfirmDeleteId(null);
    try {
      await apiRequest(`/conversations/${selectedId}/messages/${messageId}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      flashToast('Message deleted');
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not delete message.');
    }
  };

  const handleForwardMessage = async (targetConversationId: string) => {
    if (!token || !activeUniversityId || !selectedId || !forwardingMsg) return;
    setForwardingTargetId(targetConversationId);
    try {
      await apiRequest(
        `/conversations/${selectedId}/messages/${forwardingMsg.id}/forward`,
        {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: { target_conversation_id: targetConversationId },
        },
      );
      setForwardingMsg(null);
      flashToast('Message forwarded');
      void loadConversations(true);
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not forward message.');
    } finally {
      setForwardingTargetId(null);
    }
  };

  const handleUpdateConversationPref = async (patch: { is_pinned?: boolean; is_muted?: boolean }) => {
    if (!token || !activeUniversityId || !selectedId) return;
    try {
      const res = await apiRequest<{ is_pinned: boolean; is_muted: boolean }>(
        `/conversations/${selectedId}/preferences`,
        {
          method: 'PATCH',
          token,
          universityId: activeUniversityId,
          body: patch,
        },
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.conversation_id === selectedId
            ? { ...c, is_pinned: res.data.is_pinned, is_muted: res.data.is_muted }
            : c,
        ),
      );
      setProfileData((prev) =>
        prev ? { ...prev, preferences: { ...prev.preferences, ...res.data } } : prev,
      );
      flashToast('Conversation updated');
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not update conversation.');
    }
  };

  const handleToggleBlock = async (membershipId: string, currentlyBlocked: boolean) => {
    if (!token || !activeUniversityId || !selectedId) return;
    if (!currentlyBlocked && !window.confirm('Block this user? You will no longer receive messages from them.')) {
      return;
    }
    try {
      if (currentlyBlocked) {
        await apiRequest(`/messaging/blocks/${membershipId}`, {
          method: 'DELETE',
          token,
          universityId: activeUniversityId,
        });
        flashToast('User unblocked');
      } else {
        await apiRequest('/messaging/blocks', {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: { blocked_membership_id: membershipId },
        });
        flashToast('User blocked');
      }
      await loadProfile(selectedId);
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Could not update block status.');
    }
  };

  const handleCopyMessage = async (body: string | null) => {
    if (!body) return;
    try {
      await navigator.clipboard.writeText(body);
      flashToast('Copied to clipboard');
    } catch {
      flashToast('Copy failed');
    }
  };

  const jumpToMessage = (messageId: string) => {
    const el = messageRefs.current[messageId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      window.setTimeout(() => setHighlightedMsgId((prev) => (prev === messageId ? null : prev)), 1800);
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
      setSearchResults([...res.data].reverse());
    } catch (err) {
      setChatError(err instanceof ApiClientError ? err.message : 'Message search failed.');
    }
  };

  const filteredConversations = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (sidebarFilter === 'unread' && c.unread_count === 0) return false;
      if (sidebarFilter === 'groups' && c.type !== 'group') return false;
      if (sidebarFilter === 'teachers') {
        const peer = getPeer(c);
        if (c.type !== 'direct' || peer?.role !== 'teacher') return false;
      }
      if (!q) return true;
      const title = getConversationTitle(c).toLowerCase();
      const preview = (c.last_message?.body ?? '').toLowerCase();
      return title.includes(q) || preview.includes(q);
    });
  }, [conversations, sidebarSearch, sidebarFilter, getPeer, getConversationTitle]);

  const unreadConversationsCount = useMemo(
    () => conversations.filter((c) => c.unread_count > 0).length,
    [conversations],
  );

  const selectedPeer = selectedConversation ? getPeer(selectedConversation) : null;
  const selectedPeerPresence = getPeerPresence(selectedPeer);

  const typingText = useMemo(() => {
    const names = Object.values(typingUsers);
    if (names.length === 0) return null;
    return `${names.join(', ')} ${t.chats.typingIndicator}`;
  }, [typingUsers, t.chats.typingIndicator]);

  const isAnnouncementReadOnly = Boolean(
    selectedConversation?.group?.is_read_only && activeMembership?.role === 'student',
  );

  const activeMessages = searchResults ?? messages;

  const categorizedConversations = useMemo(() => {
    const important = filteredConversations.filter((c) => c.is_pinned);
    const teachers = filteredConversations.filter(
      (c) => c.type === 'direct' && getPeer(c)?.role === 'teacher',
    );
    const groups = filteredConversations.filter((c) => c.type === 'group');
    return { important, teachers, groups };
  }, [filteredConversations, getPeer]);

  const renderSidebarRow = (conv: ConversationSummary) => {
    const title = getConversationTitle(conv);
    const active = conv.conversation_id === selectedId;
    const peer = getPeer(conv);
    const peerPresence = getPeerPresence(peer);
    const isOnline = Boolean(peerPresence?.is_online);

    return (
      <button
        key={conv.conversation_id}
        type="button"
        onClick={() => setSelectedId(conv.conversation_id)}
        className={cn(
          'flex w-full items-center gap-3 rounded-full px-3 py-2 text-left transition-all duration-150 cursor-pointer',
          active
            ? 'bg-[var(--uc-brand)] text-white shadow-[0_8px_20px_-6px_rgba(239,126,90,0.55)]'
            : 'hover:bg-[var(--uc-surface-subtle)] text-[var(--uc-text)]',
        )}
      >
        <div className="relative shrink-0">
          <AvatarBadge
            name={title}
            size="md"
            className={cn(active && 'ring-2 ring-white/80')}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p
              className={cn(
                'truncate text-[13px] font-semibold',
                active ? 'text-white' : 'text-[var(--uc-text)]',
              )}
            >
              {title}
            </p>
            {isOnline ? (
              <span
                title="Active now"
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  active ? 'bg-emerald-300' : 'bg-emerald-500',
                )}
              />
            ) : null}
          </div>
          <p
            className={cn(
              'mt-0.5 truncate text-[11.5px]',
              active ? 'text-white/85' : 'text-[var(--uc-text-muted)]',
            )}
          >
            {conv.last_message?.body ||
              (conv.last_message?.message_type
                ? `[${conv.last_message.message_type}]`
                : peer?.department?.code || 'Start a conversation')}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {conv.is_muted ? (
            <BellOff
              className={cn(
                'h-3 w-3',
                active ? 'text-white/75' : 'text-[var(--uc-text-muted)]',
              )}
            />
          ) : null}
          {conv.unread_count > 0 ? (
            <span
              className={cn(
                'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono-meta text-[10.5px] font-semibold',
                active
                  ? 'bg-white/25 text-white'
                  : 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]',
              )}
            >
              {conv.unread_count}
            </span>
          ) : null}
        </div>
      </button>
    );
  };

  return (
    <AppShell fullBleed>
      <div className="flex h-[calc(100vh-3.5rem-4rem)] lg:h-full w-full gap-3 overflow-hidden p-2.5 lg:p-0">
        {/* ================================================================
            COLUMN 2: PURE-WHITE CATEGORIZED CHATS SIDEBAR (Reference UI)
            ================================================================ */}
        <aside
          className={cn(
            'flex w-full flex-col overflow-hidden rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] shadow-[var(--uc-shadow-sm)] md:w-[300px] lg:w-[310px] md:shrink-0',
            selectedId ? 'hidden md:flex' : 'flex',
          )}
        >
          {/* Header: Chats + Action Arrow Button */}
          <div className="px-4 pt-5 pb-3 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h1 className="text-[19px] font-semibold tracking-tight text-[var(--uc-text)]">
                  Chats
                </h1>
                {unreadConversationsCount > 0 ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--uc-brand-soft)] px-1.5 font-mono-meta text-[11px] font-semibold text-[var(--uc-brand)]">
                    {unreadConversationsCount}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(true)}
                title="Start a direct chat with your teachers"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] transition-colors hover:bg-[var(--uc-ink-solid)] hover:text-[var(--uc-ink-solid-text)] cursor-pointer"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>

            {/* Soft Pill Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
              <input
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Search..."
                className="h-10 w-full rounded-2xl bg-[var(--uc-surface-subtle)] pl-10 pr-3.5 text-[13px] text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--uc-brand)]/30"
              />
            </div>
          </div>

          {/* Scrollable Categories + All Chats */}
          <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-4">
            {listError ? (
              <div className="px-1">
                <ErrorBanner
                  message={listError}
                  onRetry={() => void loadConversations(false)}
                  retryLabel={t.common.retry}
                />
              </div>
            ) : loadingList ? (
              <div className="space-y-2.5 px-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="h-12 rounded-full bg-[var(--uc-surface-subtle)]"
                  />
                ))}
              </div>
            ) : (
              <>
                {/* CATEGORIES ACCORDION */}
                <div>
                  <div className="mb-2 flex items-center justify-between px-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[var(--uc-text-muted)] uppercase">
                      Categories
                    </span>
                    <button
                      type="button"
                      onClick={() => setTeacherModalOpen(true)}
                      title="Message a teacher"
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {(
                      [
                        {
                          key: 'important',
                          letter: 'I',
                          label: 'Important',
                          items: categorizedConversations.important,
                        },
                        {
                          key: 'teachers',
                          letter: 'T',
                          label: 'Teachers',
                          items: categorizedConversations.teachers,
                        },
                        {
                          key: 'groups',
                          letter: 'G',
                          label: 'Academic Groups',
                          items: categorizedConversations.groups,
                        },
                      ] as const
                    ).map((cat) => {
                      const isOpen = expandedCategory === cat.key;
                      return (
                        <div key={cat.key} className="space-y-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCategory((prev) => (prev === cat.key ? null : cat.key))
                            }
                            className="flex w-full items-center justify-between rounded-2xl px-2 py-2 text-left transition-colors hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className={cn(
                                  'flex h-6 w-6 items-center justify-center rounded-lg font-mono-meta text-[11px] font-semibold',
                                  isOpen
                                    ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                                    : 'bg-[var(--uc-text-secondary)]/80 text-white',
                                )}
                              >
                                {cat.letter}
                              </span>
                              <span
                                className={cn(
                                  'text-[13px]',
                                  isOpen
                                    ? 'font-semibold text-[var(--uc-text)]'
                                    : 'font-medium text-[var(--uc-text-secondary)]',
                                )}
                              >
                                {cat.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono-meta text-[10.5px] font-semibold',
                                  isOpen
                                    ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                                    : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)]',
                                )}
                              >
                                {cat.items.length}
                              </span>
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                              )}
                            </div>
                          </button>

                          {isOpen ? (
                            <div className="space-y-1 pl-1 pt-0.5 pb-1">
                              {cat.items.length === 0 ? (
                                <p className="px-3 py-1.5 text-[11.5px] text-[var(--uc-text-muted)]">
                                  No conversations in {cat.label.toLowerCase()} yet.
                                </p>
                              ) : (
                                cat.items.map(renderSidebarRow)
                              )}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ALL CHATS SECTION */}
                <div className="border-t border-[var(--uc-border)] pt-3.5">
                  <div className="mb-2 flex items-center justify-between px-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[var(--uc-text-muted)] uppercase">
                      All Chats
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setSidebarFilter((prev) => (prev === 'unread' ? 'all' : 'unread'))
                        }
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer',
                          sidebarFilter === 'unread'
                            ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                            : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)]',
                        )}
                      >
                        Unread
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeacherModalOpen(true)}
                        title="New teacher conversation"
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {filteredConversations.length === 0 ? (
                    <div className="px-3 py-6 text-center">
                      <MessageSquare className="mx-auto mb-2 h-5 w-5 text-[var(--uc-text-muted)]" />
                      <p className="text-xs text-[var(--uc-text-muted)]">
                        {t.chats.noConversations}
                      </p>
                      <button
                        type="button"
                        onClick={() => setTeacherModalOpen(true)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--uc-ink-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--uc-ink-solid-text)] cursor-pointer"
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                        Message a Teacher
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">{filteredConversations.map(renderSidebarRow)}</div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* ================================================================
            COLUMN 3: AIRY FLOATING HEADER + PURE-WHITE EDITORIAL THREAD CARD
            ================================================================ */}
        <section
          className={cn(
            'flex min-w-0 flex-1 flex-col gap-3 overflow-hidden',
            !selectedId ? 'hidden md:flex' : 'flex',
          )}
        >
          {!selectedConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] p-6 shadow-[var(--uc-shadow-sm)]">
              <EmptyState
                icon={<MessageSquare className="h-6 w-6" />}
                title={t.chats.selectConversation}
                description="Choose a conversation from the left sidebar or start a direct chat with your course teachers."
              />
              <Button onClick={() => setTeacherModalOpen(true)}>
                <GraduationCap className="h-4 w-4" />
                Message Your Teachers
              </Button>
            </div>
          ) : (
            <>
              {/* FLOATING PEER HEADER (Matches Reference Screenshot Top Center) */}
              <div className="flex shrink-0 items-center justify-between gap-3 px-2 pt-1.5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Back to conversations"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] shadow-xs md:hidden cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  <div className="relative shrink-0">
                    <AvatarBadge
                      name={getConversationTitle(selectedConversation)}
                      size="lg"
                      className="h-14 w-14 text-base shadow-[var(--uc-shadow-xs)] ring-2 ring-[var(--uc-surface)]"
                    />
                    {selectedPeerPresence?.is_online ? (
                      <span
                        title="Active now"
                        className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--uc-bg)]"
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0">
                    <h2 className="truncate text-[19px] font-semibold tracking-tight text-[var(--uc-text)]">
                      {getConversationTitle(selectedConversation)}
                    </h2>
                    <p
                      className={cn(
                        'mt-0.5 truncate text-[12.5px]',
                        typingText
                          ? 'font-medium text-[var(--uc-brand)]'
                          : selectedPeerPresence?.is_online
                            ? 'font-medium text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--uc-text-secondary)]',
                      )}
                    >
                      {typingText
                        ? typingText
                        : selectedConversation.type === 'group' && selectedConversation.group
                          ? `${selectedConversation.group.member_count} ${t.groups.members} · ${selectedConversation.group.type.replace(/_/g, ' ')}`
                          : [
                              selectedPeer?.role === 'teacher'
                                ? 'Faculty'
                                : selectedPeer?.role
                                  ? selectedPeer.role.replace(/_/g, ' ')
                                  : null,
                              selectedPeer?.department?.code ?? null,
                              formatLastSeenLabel(selectedPeerPresence, tz),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                    </p>
                  </div>
                </div>

                {/* Circular Pure-White Action Buttons (Real Implemented Controls) */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInChatSearchOpen((prev) => !prev);
                      setSearchResults(null);
                    }}
                    title="Search messages"
                    aria-label="Search messages"
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full border border-[var(--uc-border)]/70 shadow-[var(--uc-shadow-xs)] transition-colors cursor-pointer',
                      inChatSearchOpen
                        ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                        : 'bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                    )}
                  >
                    <Search className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateConversationPref({
                        is_pinned: !(
                          profileData?.preferences.is_pinned ?? selectedConversation.is_pinned
                        ),
                      })
                    }
                    title={selectedConversation.is_pinned ? 'Unpin chat' : 'Pin chat'}
                    aria-label="Toggle pin"
                    className={cn(
                      'hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-[var(--uc-border)]/70 shadow-[var(--uc-shadow-xs)] transition-colors cursor-pointer',
                      selectedConversation.is_pinned
                        ? 'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                        : 'bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                    )}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateConversationPref({
                        is_muted: !(
                          profileData?.preferences.is_muted ?? selectedConversation.is_muted
                        ),
                      })
                    }
                    title={selectedConversation.is_muted ? 'Unmute notifications' : 'Mute notifications'}
                    aria-label="Toggle mute"
                    className={cn(
                      'hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-[var(--uc-border)]/70 shadow-[var(--uc-shadow-xs)] transition-colors cursor-pointer',
                      selectedConversation.is_muted
                        ? 'bg-amber-500/15 text-amber-600'
                        : 'bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                    )}
                  >
                    {selectedConversation.is_muted ? (
                      <BellOff className="h-4 w-4" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileOpen((prev) => !prev)}
                    title="Shared media & details"
                    aria-label="Toggle shared media and details"
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full border border-[var(--uc-border)]/70 shadow-[var(--uc-shadow-xs)] transition-colors cursor-pointer',
                      profileOpen
                        ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                        : 'bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                    )}
                  >
                    <FolderOpen className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* MAIN PURE-WHITE MESSAGE & COMPOSER CARD */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] shadow-[var(--uc-shadow-sm)]">
                {/* In-chat Search Bar */}
                {inChatSearchOpen ? (
                  <form
                    onSubmit={handleInChatSearch}
                    className="flex items-center gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 px-4 py-2.5"
                  >
                    <Input
                      value={inChatSearchQuery}
                      onChange={(e) => setInChatSearchQuery(e.target.value)}
                      placeholder="Search messages in this conversation..."
                      className="h-8 rounded-full text-xs"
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
                  <button
                    type="button"
                    onClick={() => {
                      const firstPinned = pinnedMessages[0];
                      if (firstPinned) jumpToMessage(firstPinned.id);
                    }}
                    className="flex w-full items-center gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-brand-soft)]/50 px-5 py-2 text-left text-xs hover:bg-[var(--uc-brand-soft)]/80 cursor-pointer"
                  >
                    <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--uc-brand)]" />
                    <span className="font-semibold text-[var(--uc-brand)]">
                      {t.chats.pinnedMessages}:
                    </span>
                    <span className="truncate text-[var(--uc-text-secondary)]">
                      {pinnedMessages[0]?.body || `[${pinnedMessages[0]?.message_type}]`}
                    </span>
                  </button>
                ) : null}

                {chatError ? (
                  <div className="p-4">
                    <ErrorBanner
                      message={chatError}
                      onRetry={() => void loadConversationStream(selectedConversation.conversation_id)}
                    />
                  </div>
                ) : null}

                {statusToast ? (
                  <div className="mx-auto mt-2 rounded-full bg-[var(--uc-ink-solid)] px-3.5 py-1 text-[11px] font-medium text-[var(--uc-ink-solid-text)] shadow-sm">
                    {statusToast}
                  </div>
                ) : null}

                {/* CLEAN EDITORIAL MESSAGE STREAM (Reference Screenshot Style) */}
                <div className="flex-1 space-y-1 overflow-y-auto px-5 py-5 sm:px-6">
                  {nextCursor && !searchResults ? (
                    <div className="mb-4 flex justify-center">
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
                    <LoadingSkeleton rows={5} />
                  ) : activeMessages.length === 0 ? (
                    <EmptyState
                      icon={<MessageSquare className="h-5 w-5" />}
                      title={searchResults ? t.common.noResults : 'No messages yet'}
                      description={
                        searchResults
                          ? 'Try a different keyword.'
                          : 'Send a friendly greeting to start this conversation.'
                      }
                    />
                  ) : (
                    activeMessages.map((msg, idx) => {
                      const prevMsg = idx > 0 ? activeMessages[idx - 1] ?? null : null;
                      const isMine = msg.sender_membership_id === activeMembership?.id;
                      const isGroupedWithPrev =
                        prevMsg !== null &&
                        prevMsg.sender_membership_id === msg.sender_membership_id &&
                        !msg.reply_to &&
                        new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() <
                          5 * 60_000;

                      const currDateLabel = getDateSeparatorLabel(msg.created_at, tz);
                      const prevDateLabel = prevMsg ? getDateSeparatorLabel(prevMsg.created_at, tz) : '';
                      const showDateDivider = currDateLabel !== prevDateLabel;
                      const showUnreadDivider =
                        initialUnreadAnchorId !== null &&
                        prevMsg?.id === initialUnreadAnchorId &&
                        !isMine;

                      const reactions = normalizeReactions(msg);
                      const isForwarded = Boolean(msg.metadata_json?.forwarded);
                      const senderName = isMine
                        ? (user?.name ?? 'You')
                        : (msg.sender?.user?.name ?? 'Member');

                      return (
                        <div key={msg.id}>
                          {showDateDivider ? (
                            <div className="my-5 flex items-center gap-4">
                              <div className="h-px flex-1 bg-[var(--uc-border)]" />
                              <span className="text-[11px] font-medium text-[var(--uc-text-muted)]">
                                {currDateLabel === 'Today' || currDateLabel === 'Yesterday'
                                  ? currDateLabel
                                  : `From ${currDateLabel}`}
                              </span>
                              <div className="h-px flex-1 bg-[var(--uc-border)]" />
                            </div>
                          ) : null}

                          {showUnreadDivider ? (
                            <div className="my-4 flex items-center gap-3">
                              <div className="h-px flex-1 bg-[var(--uc-brand)]/40" />
                              <span className="text-[11px] font-semibold text-[var(--uc-brand)]">
                                Unread Messages
                              </span>
                              <div className="h-px flex-1 bg-[var(--uc-brand)]/40" />
                            </div>
                          ) : null}

                          <div
                            ref={(el) => {
                              messageRefs.current[msg.id] = el;
                            }}
                            className={cn(
                              'group relative flex items-start gap-3 rounded-2xl px-3 py-2 transition-colors',
                              !isGroupedWithPrev ? 'mt-2.5' : 'mt-0.5 py-1',
                              msg.reply_to && 'ml-8 sm:ml-10',
                              isMine
                                ? 'bg-[var(--uc-surface-subtle)]/75 hover:bg-[var(--uc-surface-subtle)]'
                                : 'hover:bg-[var(--uc-surface-subtle)]/50',
                              highlightedMsgId === msg.id && 'bg-amber-100/70 dark:bg-amber-900/30',
                            )}
                          >
                            {/* Left Avatar (hidden on grouped continuations) */}
                            <div className={cn('shrink-0', msg.reply_to ? 'w-7' : 'w-9')}>
                              {!isGroupedWithPrev ? (
                                <AvatarBadge
                                  name={senderName}
                                  size={msg.reply_to ? 'sm' : 'md'}
                                  className={msg.reply_to ? 'h-7 w-7 text-[10px]' : undefined}
                                />
                              ) : null}
                            </div>

                            {/* Clean Editorial Content Column */}
                            <div className="min-w-0 flex-1">
                              {!isGroupedWithPrev ? (
                                <div className="mb-0.5 flex flex-wrap items-center gap-2">
                                  {msg.reply_to ? (
                                    <button
                                      type="button"
                                      onClick={() => jumpToMessage(msg.reply_to!.id)}
                                      className="text-[13px] font-semibold text-[var(--uc-sky)] hover:underline cursor-pointer"
                                    >
                                      Reply from {senderName}
                                    </button>
                                  ) : (
                                    <span className="text-[13.5px] font-semibold text-[var(--uc-text)]">
                                      {senderName}
                                    </span>
                                  )}
                                  <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                                    {formatMessageClock(msg.created_at, tz)}
                                  </span>
                                  {msg.is_pinned ? (
                                    <Pin className="h-3 w-3 text-[var(--uc-brand)]" />
                                  ) : null}
                                  {msg.edited_at ? (
                                    <span className="text-[10.5px] text-[var(--uc-text-muted)]">
                                      (edited)
                                    </span>
                                  ) : null}
                                  {isMine ? (
                                    (msg.read_receipts_count ?? 0) > 0 ? (
                                      <CheckCheck
                                        className="h-3.5 w-3.5 text-[var(--uc-sky)]"
                                        aria-label={t.chats.read}
                                      />
                                    ) : (
                                      <Check className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                                    )
                                  ) : null}
                                </div>
                              ) : null}

                              {isForwarded ? (
                                <p className="mb-1 flex items-center gap-1 text-[11px] italic text-[var(--uc-text-muted)]">
                                  <Forward className="h-3 w-3" />
                                  Forwarded
                                  {typeof msg.metadata_json?.forwarded_from_sender_name === 'string'
                                    ? ` from ${msg.metadata_json.forwarded_from_sender_name}`
                                    : ''}
                                </p>
                              ) : null}

                              {msg.reply_to ? (
                                <button
                                  type="button"
                                  onClick={() => jumpToMessage(msg.reply_to!.id)}
                                  className="mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[var(--uc-sky-soft)] px-2.5 py-0.5 text-[11.5px] text-[var(--uc-sky-text)] hover:opacity-85 cursor-pointer"
                                >
                                  <Reply className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {msg.reply_to.body || `[${msg.reply_to.message_type}]`}
                                  </span>
                                </button>
                              ) : null}

                              {msg.body ? (
                                <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.6] text-[var(--uc-text-secondary)]">
                                  {msg.body}
                                </p>
                              ) : null}

                              {/* Attachments */}
                              {msg.attachments && msg.attachments.length > 0 ? (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {msg.attachments.map((att) => {
                                    const isImg = (att.file_object?.mime_type ?? '').startsWith(
                                      'image/',
                                    );
                                    return (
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
                                        className="flex max-w-xs items-center gap-2.5 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] px-3 py-2 text-left text-xs shadow-2xs transition-colors hover:border-[var(--uc-brand)] cursor-pointer"
                                      >
                                        {isImg ? (
                                          <ImageIcon className="h-4 w-4 shrink-0 text-emerald-500" />
                                        ) : (
                                          <FileText className="h-4 w-4 shrink-0 text-[var(--uc-brand)]" />
                                        )}
                                        <span className="min-w-0 flex-1 truncate font-medium text-[var(--uc-text)]">
                                          {att.file_object?.original_name ?? 'Attachment'}
                                        </span>
                                        <Download className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : null}

                              {/* Grouped Emoji Reaction Pills */}
                              {reactions.length > 0 ? (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {reactions.map((r) => {
                                    const mine = activeMembership
                                      ? r.membership_ids.includes(activeMembership.id)
                                      : false;
                                    const reactorNames = r.users
                                      .map((u) => u.name)
                                      .filter(Boolean)
                                      .join(', ');
                                    return (
                                      <button
                                        key={r.emoji}
                                        type="button"
                                        title={reactorNames ? `Reacted by: ${reactorNames}` : undefined}
                                        onClick={() => void handleToggleReaction(msg.id, r.emoji)}
                                        className={cn(
                                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-transform hover:scale-105 cursor-pointer tabular-nums',
                                          mine
                                            ? 'border-[var(--uc-brand-border)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                                            : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)]',
                                        )}
                                      >
                                        <span className="leading-none">{r.emoji}</span>
                                        <span>{r.count}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : null}

                              {/* Quick Reaction Picker */}
                              {reactionPickerMsgId === msg.id ? (
                                <div className="mt-1.5 inline-flex gap-1 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface)] px-2.5 py-1 shadow-[var(--uc-shadow-md)]">
                                  {QUICK_REACTIONS.map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => void handleToggleReaction(msg.id, emoji)}
                                      className="rounded-full px-1 text-base transition-transform hover:scale-125 cursor-pointer"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>

                            {/* Floating Hover Action Toolbar (Top-Right of Message Row) */}
                            <div className="absolute right-2 -top-3 z-10 flex items-center gap-0.5 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface)] px-1.5 py-0.5 shadow-[var(--uc-shadow-sm)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() =>
                                  setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                                }
                                title="React"
                                className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] cursor-pointer"
                              >
                                <Smile className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMessage(null);
                                  setReplyingTo(msg);
                                }}
                                title="Reply"
                                className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] cursor-pointer"
                              >
                                <Reply className="h-3.5 w-3.5" />
                              </button>
                              {msg.body ? (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyMessage(msg.body)}
                                  title="Copy"
                                  className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => setForwardingMsg(msg)}
                                title="Forward"
                                className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] cursor-pointer"
                              >
                                <Forward className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handlePinToggle(msg)}
                                title={msg.is_pinned ? 'Unpin' : 'Pin'}
                                className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-brand)] cursor-pointer"
                              >
                                <Pin className="h-3.5 w-3.5" />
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
                                    className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] hover:text-[var(--uc-text)] cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  {confirmDeleteId === msg.id ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteMessage(msg.id)}
                                      className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                                    >
                                      Confirm?
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(msg.id)}
                                      title={t.common.delete}
                                      className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* FLOATING PILL MESSAGE COMPOSER (Matches Reference Screenshot Bottom) */}
                {isAnnouncementReadOnly ? (
                  <div className="mx-4 mb-4 flex items-center justify-center gap-2 rounded-full bg-[var(--uc-surface-subtle)] px-4 py-3 text-xs text-[var(--uc-text-secondary)]">
                    <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>{t.chats.announcementOnly}</span>
                  </div>
                ) : (
                  <form onSubmit={handleSend} className="px-4 pb-4 pt-2">
                    {replyingTo || editingMessage ? (
                      <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-[var(--uc-sky-soft)] px-3.5 py-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--uc-sky-text)]">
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

                    {composerEmojiOpen ? (
                      <div className="mb-2 flex flex-wrap gap-1.5 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] p-2.5">
                        {COMPOSER_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setComposerText((prev) => prev + em)}
                            className="rounded-lg p-1 text-base hover:bg-[var(--uc-surface)] cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex items-center gap-2 rounded-full bg-[var(--uc-surface-subtle)] px-2.5 py-2">
                      {!editingMessage ? (
                        <label
                          title="Attach image, PDF, or file"
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--uc-border)]/75 text-[var(--uc-text-secondary)] transition-colors hover:bg-[var(--uc-border-strong)] hover:text-[var(--uc-text)]"
                        >
                          <Plus className="h-4 w-4" />
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              const files = Array.from(e.target.files ?? []).slice(0, 5);
                              setPendingFiles((prev) => [...prev, ...files].slice(0, 5));
                              e.target.value = '';
                            }}
                          />
                        </label>
                      ) : null}

                      <input
                        type="text"
                        value={composerText}
                        onChange={(e) => handleTypingChange(e.target.value)}
                        placeholder={
                          editingMessage
                            ? 'Edit your message...'
                            : 'Write a message...'
                        }
                        className="h-8 min-w-0 flex-1 bg-transparent px-1.5 text-[13.5px] text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] focus:outline-none"
                      />

                      <button
                        type="button"
                        onClick={() => setComposerEmojiOpen((prev) => !prev)}
                        title="Insert emoji"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--uc-text-muted)] transition-colors hover:bg-[var(--uc-surface)] hover:text-[var(--uc-text)] cursor-pointer"
                      >
                        <Smile className="h-4 w-4" />
                      </button>

                      {!editingMessage ? (
                        <label
                          title="Attach file"
                          className="hidden sm:flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--uc-text-muted)] transition-colors hover:bg-[var(--uc-surface)] hover:text-[var(--uc-text)]"
                        >
                          <Paperclip className="h-4 w-4" />
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              const files = Array.from(e.target.files ?? []).slice(0, 5);
                              setPendingFiles((prev) => [...prev, ...files].slice(0, 5));
                              e.target.value = '';
                            }}
                          />
                        </label>
                      ) : null}

                      <button
                        type="submit"
                        disabled={sending || (!composerText.trim() && pendingFiles.length === 0)}
                        title={editingMessage ? 'Save edit' : t.common.send}
                        aria-label={editingMessage ? 'Save edit' : t.common.send}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--uc-brand-soft)] text-[var(--uc-brand)] transition-all hover:bg-[var(--uc-brand)] hover:text-white active:scale-95 disabled:opacity-40 cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </section>

        {/* ================================================================
            COLUMN 4: PURE-WHITE SHARED MEDIA & ACADEMIC DETAILS PANEL
            ================================================================ */}
        {selectedId && profileOpen ? (
          <div className="hidden xl:flex">
            <ChatProfileDrawer
              profile={profileData}
              loading={loadingProfile}
              timezone={tz}
              onClose={() => setProfileOpen(false)}
              onTogglePin={() =>
                void handleUpdateConversationPref({
                  is_pinned: !(profileData?.preferences.is_pinned ?? selectedConversation?.is_pinned),
                })
              }
              onToggleMute={() =>
                void handleUpdateConversationPref({
                  is_muted: !(profileData?.preferences.is_muted ?? selectedConversation?.is_muted),
                })
              }
              onToggleBlock={(mid, blocked) => void handleToggleBlock(mid, blocked)}
              onDownloadAttachment={(fileId, name) => {
                if (!token || !activeUniversityId || !selectedId) return;
                void downloadProtectedFile(
                  `/conversations/${selectedId}/attachments/${fileId}`,
                  name,
                  { token, universityId: activeUniversityId },
                );
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Modals */}
      <StartTeacherChatModal
        open={teacherModalOpen}
        loading={loadingTeachers}
        startingId={startingTeacherId}
        teachers={authorizedTeachers}
        timezone={tz}
        onClose={() => setTeacherModalOpen(false)}
        onSelectTeacher={(teacher) => void handleStartTeacherChat(teacher)}
      />

      <ForwardMessageModal
        message={forwardingMsg}
        conversations={conversations}
        getTitle={getConversationTitle}
        forwardingId={forwardingTargetId}
        onClose={() => setForwardingMsg(null)}
        onForward={(targetId) => void handleForwardMessage(targetId)}
      />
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
