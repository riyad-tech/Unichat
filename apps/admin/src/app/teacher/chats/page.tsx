'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Bell,
  BellOff,
  BookOpen,
  Building2,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Film,
  Flag,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  AvatarBadge,
  Badge,
  Button,
  ErrorBanner,
  LoadingRows,
  cn,
} from '@/components/ui/Primitives';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  downloadProtectedFile,
} from '@/lib/api/client';
import { formatLastSeenLabel } from '@/lib/presence';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '👏', '✅'];
const COMPOSER_EMOJIS = ['😊', '👍', '✅', '📚', '📝', '🎓', '💡', '👏', '🙏', '⏰'];

interface PresenceSnap {
  status: string;
  is_online: boolean;
  last_seen_at: string | null;
  last_seen_label: string;
  availability_status: string;
  active_connections: number;
  hidden_by_privacy?: boolean;
}

interface SharedCourse {
  code: string | null;
  title: string | null;
  section_code: string;
}

interface ParticipantSummary {
  membership_id: string;
  user_id?: string;
  name: string | null;
  role?: string;
  department?: { id: string; code: string; name: string; short_name?: string | null } | null;
  student_id?: string | null;
  batch_code?: string | null;
  section_code?: string | null;
  shared_courses?: SharedCourse[];
  presence?: PresenceSnap | null;
}

interface ConversationRow {
  conversation_id: string;
  type: 'direct' | 'group';
  group: { id: string; name: string; type: string; member_count: number } | null;
  participants: ParticipantSummary[];
  unread_count: number;
  is_muted: boolean;
  is_pinned: boolean;
  last_message: { id: string; body: string | null; message_type: string } | null;
  last_message_at: string | null;
}

interface ReactionSummary {
  emoji: string;
  count: number;
  membership_ids: string[];
  users: Array<{ membership_id: string; name: string | null }>;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_membership_id: string;
  message_type: string;
  body: string | null;
  is_pinned: boolean;
  edited_at: string | null;
  created_at: string;
  read_receipts_count?: number;
  sender?: { user?: { name: string } | null } | null;
  reply_to?: {
    id: string;
    body: string | null;
    message_type: string;
    sender?: { user?: { name: string } | null } | null;
  } | null;
  attachments?: Array<{
    id: string;
    file_object_id: string;
    file_object?: { id: string; original_name: string; mime_type: string; size_bytes: number } | null;
  }>;
  reactions?: Array<{
    id: string;
    membership_id: string;
    emoji: string;
    membership?: { user?: { name: string } | null } | null;
  }>;
  reactions_summary?: ReactionSummary[];
}

interface ContactStudent {
  membership_id: string;
  name: string | null;
  student_id: string | null;
  batch_code: string | null;
  section_code: string | null;
  department: { code: string; name: string } | null;
  courses: SharedCourse[];
  conversation_id: string | null;
  presence: PresenceSnap | null;
}

interface ProfileResponse {
  type: 'direct' | 'group';
  conversation_id: string;
  preferences: { is_pinned: boolean; is_muted: boolean; is_archived: boolean };
  peer?: {
    membership_id: string;
    name: string | null;
    role: string;
    university?: { name: string } | null;
    presence: PresenceSnap | null;
    shared_courses: SharedCourse[];
    is_blocked_by_me: boolean;
    has_blocked_me: boolean;
    student?: {
      department?: { code: string; name: string } | null;
      program?: { name: string } | null;
      batch_code: string | null;
      section_code: string | null;
      student_id: string | null;
    };
  };
  group?: {
    name: string;
    type: string;
    description: string | null;
    member_count: number;
  };
  shared_attachments: Array<{
    id: string;
    file_object_id: string;
    original_name: string | null;
    mime_type: string | null;
    size_bytes: number | null;
  }>;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return 'U';
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

function normalizeReactions(msg: MessageRow): ReactionSummary[] {
  if (msg.reactions_summary && msg.reactions_summary.length > 0) return msg.reactions_summary;
  const map = new Map<string, ReactionSummary>();
  for (const r of msg.reactions ?? []) {
    const entry = map.get(r.emoji) ?? {
      emoji: r.emoji,
      count: 0,
      membership_ids: [],
      users: [],
    };
    if (!entry.membership_ids.includes(r.membership_id)) {
      entry.count += 1;
      entry.membership_ids.push(r.membership_id);
      entry.users.push({ membership_id: r.membership_id, name: r.membership?.user?.name ?? null });
    }
    map.set(r.emoji, entry);
  }
  return Array.from(map.values());
}

function formatClock(iso: string, tz: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: tz });
}

function formatDateHeading(iso: string, tz: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const s = fmt.format(d);
  if (s === fmt.format(new Date())) return 'Today';
  if (s === fmt.format(new Date(Date.now() - 86_400_000))) return 'Yesterday';
  return s;
}

export default function TeacherChatsPage() {
  const { token, user, activeUniversityId, activeMembership } = useAdminAuth();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [profileOpen, setProfileOpen] = useState(true);
  const [expandedCategory, setExpandedCategory] = useState<'important' | 'students' | 'groups' | null>('students');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'students' | 'groups'>('all');
  const [text, setText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [replyingTo, setReplyingTo] = useState<MessageRow | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageRow | null>(null);
  const [reactionPickerId, setReactionPickerId] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Student directory modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [students, setStudents] = useState<ContactStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((p) => (p === m ? null : p)), 2500);
  }, []);

  const getPeer = useCallback(
    (c: ConversationRow): ParticipantSummary | null => {
      if (c.type !== 'direct') return null;
      return c.participants.find((p) => p.membership_id !== activeMembership?.id) ?? null;
    },
    [activeMembership?.id],
  );

  const getTitle = useCallback(
    (c: ConversationRow) => {
      if (c.type === 'group' && c.group) return c.group.name;
      return getPeer(c)?.name ?? 'Student Chat';
    },
    [getPeer],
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
          setError(err instanceof ApiClientError ? err.message : 'Unable to load conversations.');
        }
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [token, activeUniversityId],
  );

  const loadProfile = useCallback(
    async (convId: string) => {
      if (!token || !activeUniversityId) return;
      try {
        const res = await apiRequest<ProfileResponse>(`/conversations/${convId}/profile`, {
          token,
          universityId: activeUniversityId,
        });
        setProfile(res.data);
      } catch {
        setProfile(null);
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
      void loadProfile(selectedId);
    } else {
      setProfile(null);
    }
  }, [selectedId, loadMessages, loadProfile]);

  useEffect(() => {
    if (!studentModalOpen || !token || !activeUniversityId) return;
    setLoadingStudents(true);
    void apiRequest<{ students: ContactStudent[] }>('/conversations/contacts', {
      token,
      universityId: activeUniversityId,
    })
      .then((res) => setStudents(res.data.students ?? []))
      .catch(() => setStudents([]))
      .finally(() => setLoadingStudents(false));
  }, [studentModalOpen, token, activeUniversityId]);

  // Automatic 2.5s live sync for incoming student messages, reactions, and presence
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

  const submitMessage = async () => {
    if (!token || !activeUniversityId || !selectedId || sending) return;
    const trimmed = text.trim();
    if (!trimmed && pendingFiles.length === 0) return;

    setSending(true);
    setError(null);
    setEmojiOpen(false);
    try {
      if (editingMsg) {
        const res = await apiRequest<MessageRow>(
          `/conversations/${selectedId}/messages/${editingMsg.id}`,
          {
            method: 'PATCH',
            token,
            universityId: activeUniversityId,
            body: { body: trimmed },
          },
        );
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? { ...m, ...res.data } : m)));
        setEditingMsg(null);
        setText('');
      } else {
        let res;
        if (pendingFiles.length > 0) {
          const fd = new FormData();
          if (trimmed) fd.append('body', trimmed);
          if (replyingTo) fd.append('reply_to_message_id', replyingTo.id);
          for (const f of pendingFiles) fd.append('attachments[]', f);
          res = await apiRequest<MessageRow>(`/conversations/${selectedId}/messages`, {
            method: 'POST',
            token,
            universityId: activeUniversityId,
            body: fd,
          });
        } else {
          res = await apiRequest<MessageRow>(`/conversations/${selectedId}/messages`, {
            method: 'POST',
            token,
            universityId: activeUniversityId,
            body: {
              body: trimmed,
              message_type: 'text',
              ...(replyingTo ? { reply_to_message_id: replyingTo.id } : {}),
            },
          });
        }
        setMessages((prev) =>
          prev.some((m) => m.id === res.data.id)
            ? prev
            : [...prev, { ...res.data, reactions_summary: [] }],
        );
        setText('');
        setPendingFiles([]);
        setReplyingTo(null);
        void loadConversations(true);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  // Optimistic emoji reaction with rollback
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!token || !activeUniversityId || !selectedId || !activeMembership) return;
    setReactionPickerId(null);
    const myId = activeMembership.id;
    const myName = user?.name ?? 'Teacher';
    const snapshot = messages;

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const curr = normalizeReactions(m).map((g) => ({
          ...g,
          membership_ids: [...g.membership_ids],
          users: [...g.users],
        }));
        const idx = curr.findIndex((g) => g.emoji === emoji);
        const g = idx >= 0 ? curr[idx] : undefined;
        if (g) {
          if (g.membership_ids.includes(myId)) {
            g.membership_ids = g.membership_ids.filter((id) => id !== myId);
            g.users = g.users.filter((u) => u.membership_id !== myId);
            g.count = Math.max(0, g.count - 1);
            if (g.count === 0) curr.splice(idx, 1);
          } else {
            g.membership_ids.push(myId);
            g.users.push({ membership_id: myId, name: myName });
            g.count += 1;
          }
        } else {
          curr.push({
            emoji,
            count: 1,
            membership_ids: [myId],
            users: [{ membership_id: myId, name: myName }],
          });
        }
        return { ...m, reactions_summary: curr };
      }),
    );

    try {
      const res = await apiRequest<{ reactions_summary: ReactionSummary[] }>(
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
    } catch {
      setMessages(snapshot);
    }
  };

  const handlePrefUpdate = async (patch: { is_pinned?: boolean; is_muted?: boolean }) => {
    if (!token || !activeUniversityId || !selectedId) return;
    try {
      const res = await apiRequest<{ is_pinned: boolean; is_muted: boolean }>(
        `/conversations/${selectedId}/preferences`,
        { method: 'PATCH', token, universityId: activeUniversityId, body: patch },
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.conversation_id === selectedId
            ? { ...c, is_pinned: res.data.is_pinned, is_muted: res.data.is_muted }
            : c,
        ),
      );
      setProfile((prev) =>
        prev ? { ...prev, preferences: { ...prev.preferences, ...res.data } } : prev,
      );
      flash('Conversation updated');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed.');
    }
  };

  const handleMarkRead = async (convId: string) => {
    if (!token || !activeUniversityId) return;
    try {
      await apiRequest(`/conversations/${convId}/read`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {},
      });
      setConversations((prev) =>
        prev.map((c) => (c.conversation_id === convId ? { ...c, unread_count: 0 } : c)),
      );
      flash('Marked as read');
    } catch {
      // ignore
    }
  };

  const handleToggleBlock = async (membershipId: string, blocked: boolean) => {
    if (!token || !activeUniversityId || !selectedId) return;
    if (!blocked && !window.confirm('Block this student from messaging you?')) return;
    try {
      if (blocked) {
        await apiRequest(`/messaging/blocks/${membershipId}`, {
          method: 'DELETE',
          token,
          universityId: activeUniversityId,
        });
        flash('User unblocked');
      } else {
        await apiRequest('/messaging/blocks', {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: { blocked_membership_id: membershipId },
        });
        flash('User blocked');
      }
      await loadProfile(selectedId);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update block state.');
    }
  };

  const handleReportStudent = async (membershipId: string, name: string) => {
    if (!token || !activeUniversityId) return;
    const reason = window.prompt(`Report abusive behavior by ${name}. Enter brief reason:`);
    if (!reason?.trim()) return;
    try {
      await apiRequest('/reports', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          target_type: 'membership',
          target_id: membershipId,
          reason: 'harassment',
          details: reason.trim(),
        },
      });
      flash('Moderation report submitted');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to submit report.');
    }
  };

  const handleStartStudentChat = async (st: ContactStudent) => {
    if (!token || !activeUniversityId) return;
    if (st.conversation_id) {
      setSelectedId(st.conversation_id);
      setStudentModalOpen(false);
      return;
    }
    try {
      const res = await apiRequest<{ id: string }>('/conversations/direct', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { target_membership_id: st.membership_id },
      });
      await loadConversations(true);
      setSelectedId(res.data.id);
      setStudentModalOpen(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to open chat.');
    }
  };

  const handleDeleteMsg = async (msgId: string) => {
    if (!token || !activeUniversityId || !selectedId) return;
    setConfirmDeleteId(null);
    try {
      await apiRequest(`/conversations/${selectedId}/messages/${msgId}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      flash('Message deleted');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Delete failed.');
    }
  };

  const selectedConv = useMemo(
    () => conversations.find((c) => c.conversation_id === selectedId) ?? null,
    [conversations, selectedId],
  );
  const selectedPeer = selectedConv ? getPeer(selectedConv) : null;

  const unreadConversations = useMemo(
    () => conversations.filter((c) => c.unread_count > 0).length,
    [conversations],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === 'unread' && c.unread_count === 0) return false;
      if (filter === 'groups' && c.type !== 'group') return false;
      if (filter === 'students' && c.type !== 'direct') return false;
      if (!q) return true;
      const peer = getPeer(c);
      return (
        getTitle(c).toLowerCase().includes(q) ||
        (peer?.student_id ?? '').toLowerCase().includes(q) ||
        (peer?.department?.code ?? '').toLowerCase().includes(q)
      );
    });
  }, [conversations, search, filter, getPeer, getTitle]);

  const categorized = useMemo(() => {
    const important = filtered.filter((c) => c.is_pinned);
    const studentList = filtered.filter((c) => c.type === 'direct');
    const groups = filtered.filter((c) => c.type === 'group');
    return { important, students: studentList, groups };
  }, [filtered]);

  const sharedMedia = useMemo(() => {
    const all = profile?.shared_attachments ?? [];
    const videos: typeof all = [];
    const images: typeof all = [];
    const files: typeof all = [];
    for (const att of all) {
      const mime = (att.mime_type ?? '').toLowerCase();
      if (mime.startsWith('video/') || mime.startsWith('audio/')) videos.push(att);
      else if (mime.startsWith('image/')) images.push(att);
      else files.push(att);
    }
    return { videos, images, files };
  }, [profile?.shared_attachments]);

  const renderSidebarRow = (c: ConversationRow) => {
    const title = getTitle(c);
    const peer = getPeer(c);
    const active = c.conversation_id === selectedId;
    const online = Boolean(peer?.presence?.is_online);

    return (
      <button
        key={c.conversation_id}
        type="button"
        onClick={() => setSelectedId(c.conversation_id)}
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
            {online ? (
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
            {c.last_message?.body ||
              c.last_message?.message_type ||
              (peer?.student_id ? `ID ${peer.student_id}` : 'No messages')}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {c.unread_count > 0 ? (
            <span
              className={cn(
                'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono-meta text-[10.5px] font-semibold',
                active
                  ? 'bg-white/25 text-white'
                  : 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]',
              )}
            >
              {c.unread_count}
            </span>
          ) : null}
        </div>
      </button>
    );
  };

  return (
    <PortalShell portal="teacher" fullBleed>
      <div className="flex h-[calc(100vh-3.5rem)] lg:h-full w-full gap-3 overflow-hidden p-2.5 lg:p-0">
        {/* ================================================================
            COLUMN 2: PURE-WHITE CATEGORIZED STUDENT INBOX (Same as Student UI)
            ================================================================ */}
        <aside
          className={cn(
            'flex w-full flex-col overflow-hidden rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] shadow-[var(--uc-shadow-sm)] md:w-[300px] lg:w-[310px] md:shrink-0',
            selectedId ? 'hidden md:flex' : 'flex',
          )}
        >
          <div className="px-4 pt-5 pb-3 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h1 className="text-[19px] font-semibold tracking-tight text-[var(--uc-text)]">
                  Messages
                </h1>
                {unreadConversations > 0 ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--uc-brand-soft)] px-1.5 font-mono-meta text-[11px] font-semibold text-[var(--uc-brand)]">
                    {unreadConversations}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setStudentModalOpen(true)}
                title="Message a student"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] transition-colors hover:bg-[var(--uc-ink-solid)] hover:text-[var(--uc-ink-solid-text)] cursor-pointer"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name, ID..."
                className="h-10 w-full rounded-2xl bg-[var(--uc-surface-subtle)] pl-10 pr-3.5 text-[13px] text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--uc-brand)]/30"
              />
            </div>
          </div>

          {error ? (
            <div className="px-3 pb-2">
              <ErrorBanner message={error} />
            </div>
          ) : null}

          <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-4">
            {loadingList ? (
              <div className="space-y-2.5 px-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-12 rounded-full bg-[var(--uc-surface-subtle)]" />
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
                      onClick={() => setStudentModalOpen(true)}
                      title="Message a student"
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {(
                      [
                        { key: 'important', letter: 'I', label: 'Important', items: categorized.important },
                        { key: 'students', letter: 'S', label: 'Students', items: categorized.students },
                        { key: 'groups', letter: 'G', label: 'Course Groups', items: categorized.groups },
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
                                  No conversations yet.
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
                        onClick={() => setFilter((p) => (p === 'unread' ? 'all' : 'unread'))}
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer',
                          filter === 'unread'
                            ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                            : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)]',
                        )}
                      >
                        Unread
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudentModalOpen(true)}
                        title="Message a student"
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {filtered.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
                      No conversations match.
                    </p>
                  ) : (
                    <div className="space-y-1">{filtered.map(renderSidebarRow)}</div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* ================================================================
            COLUMN 3: FLOATING STUDENT HEADER + PURE-WHITE EDITORIAL THREAD
            ================================================================ */}
        <section
          className={cn(
            'flex min-w-0 flex-1 flex-col gap-3 overflow-hidden',
            !selectedId ? 'hidden md:flex' : 'flex',
          )}
        >
          {!selectedConv ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] p-6 text-center shadow-[var(--uc-shadow-sm)]">
              <MessageSquare className="h-7 w-7 text-[var(--uc-text-muted)]" />
              <p className="text-sm font-semibold">Select a student conversation</p>
              <p className="max-w-xs text-xs text-[var(--uc-text-muted)]">
                Choose a conversation from the sidebar or message an enrolled student directly.
              </p>
              <Button size="sm" onClick={() => setStudentModalOpen(true)}>
                Message a Student
              </Button>
            </div>
          ) : (
            <>
              {/* FLOATING PEER HEADER */}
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
                      name={getTitle(selectedConv)}
                      size="lg"
                      className="h-14 w-14 text-base shadow-[var(--uc-shadow-xs)] ring-2 ring-[var(--uc-surface)]"
                    />
                    {selectedPeer?.presence?.is_online ? (
                      <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--uc-bg)]" />
                    ) : null}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-[19px] font-semibold tracking-tight text-[var(--uc-text)]">
                        {getTitle(selectedConv)}
                      </h2>
                      {selectedPeer?.student_id ? (
                        <Badge tone="brand" className="font-mono-meta">
                          {selectedPeer.student_id}
                        </Badge>
                      ) : null}
                    </div>
                    <p
                      className={cn(
                        'mt-0.5 truncate text-[12.5px]',
                        selectedPeer?.presence?.is_online
                          ? 'font-medium text-emerald-600 dark:text-emerald-400'
                          : 'text-[var(--uc-text-secondary)]',
                      )}
                    >
                      {selectedConv.type === 'group'
                        ? `${selectedConv.group?.member_count ?? 0} members`
                        : [
                            selectedPeer?.department?.code ?? null,
                            selectedPeer?.shared_courses?.[0]
                              ? `${selectedPeer.shared_courses[0].code} (${selectedPeer.shared_courses[0].section_code})`
                              : null,
                            formatLastSeenLabel(selectedPeer?.presence, tz),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                  </div>
                </div>

                {/* Circular Pure-White Action Buttons */}
                <div className="flex items-center gap-2">
                  {selectedConv.unread_count > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(selectedConv.conversation_id)}
                      title="Mark read"
                      className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] px-3 text-xs font-medium text-[var(--uc-text-secondary)] shadow-[var(--uc-shadow-xs)] hover:text-[var(--uc-text)] cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Mark read</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handlePrefUpdate({ is_pinned: !selectedConv.is_pinned })}
                    title={selectedConv.is_pinned ? 'Unpin chat' : 'Pin chat'}
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full border border-[var(--uc-border)]/70 shadow-[var(--uc-shadow-xs)] transition-colors cursor-pointer',
                      selectedConv.is_pinned
                        ? 'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                        : 'bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                    )}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileOpen((p) => !p)}
                    title="Student profile & shared files"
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
                {toast ? (
                  <div className="mx-auto mt-2 rounded-full bg-[var(--uc-ink-solid)] px-3.5 py-1 text-[11px] font-medium text-[var(--uc-ink-solid-text)] shadow-sm">
                    {toast}
                  </div>
                ) : null}

                {/* CLEAN EDITORIAL MESSAGE STREAM */}
                <div className="flex-1 space-y-1 overflow-y-auto px-5 py-5 sm:px-6">
                  {loadingMsgs ? (
                    <LoadingRows rows={4} />
                  ) : messages.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[var(--uc-text-muted)]">
                      No messages in this conversation yet.
                    </p>
                  ) : (
                    messages.map((m, idx) => {
                      const prev = idx > 0 ? messages[idx - 1] ?? null : null;
                      const isMine = m.sender_membership_id === activeMembership?.id;
                      const isGrouped =
                        prev !== null &&
                        prev.sender_membership_id === m.sender_membership_id &&
                        !m.reply_to &&
                        new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() <
                          5 * 60_000;
                      const currDay = formatDateHeading(m.created_at, tz);
                      const prevDay = prev ? formatDateHeading(prev.created_at, tz) : '';
                      const reactions = normalizeReactions(m);
                      const senderName = isMine
                        ? (user?.name ?? 'You')
                        : (m.sender?.user?.name ?? 'Student');

                      return (
                        <div key={m.id}>
                          {currDay !== prevDay ? (
                            <div className="my-5 flex items-center gap-4">
                              <div className="h-px flex-1 bg-[var(--uc-border)]" />
                              <span className="text-[11px] font-medium text-[var(--uc-text-muted)]">
                                {currDay}
                              </span>
                              <div className="h-px flex-1 bg-[var(--uc-border)]" />
                            </div>
                          ) : null}

                          <div
                            className={cn(
                              'group relative flex items-start gap-3 rounded-2xl px-3 py-2 transition-colors',
                              !isGrouped ? 'mt-2.5' : 'mt-0.5 py-1',
                              m.reply_to && 'ml-8 sm:ml-10',
                              isMine
                                ? 'bg-[var(--uc-surface-subtle)]/75 hover:bg-[var(--uc-surface-subtle)]'
                                : 'hover:bg-[var(--uc-surface-subtle)]/50',
                            )}
                          >
                            <div className={cn('shrink-0', m.reply_to ? 'w-7' : 'w-9')}>
                              {!isGrouped ? (
                                <AvatarBadge
                                  name={senderName}
                                  size={m.reply_to ? 'sm' : 'md'}
                                  className={m.reply_to ? 'h-7 w-7 text-[10px]' : undefined}
                                />
                              ) : null}
                            </div>

                            <div className="min-w-0 flex-1">
                              {!isGrouped ? (
                                <div className="mb-0.5 flex flex-wrap items-center gap-2">
                                  {m.reply_to ? (
                                    <span className="text-[13px] font-semibold text-[var(--uc-sky)]">
                                      Reply from {senderName}
                                    </span>
                                  ) : (
                                    <span className="text-[13.5px] font-semibold text-[var(--uc-text)]">
                                      {senderName}
                                    </span>
                                  )}
                                  <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                                    {formatClock(m.created_at, tz)}
                                  </span>
                                  {m.edited_at ? (
                                    <span className="text-[10.5px] text-[var(--uc-text-muted)]">
                                      (edited)
                                    </span>
                                  ) : null}
                                  {isMine ? (
                                    (m.read_receipts_count ?? 0) > 0 ? (
                                      <CheckCheck className="h-3.5 w-3.5 text-[var(--uc-sky)]" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                                    )
                                  ) : null}
                                </div>
                              ) : null}

                              {m.reply_to ? (
                                <div className="mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[var(--uc-sky-soft)] px-2.5 py-0.5 text-[11.5px] text-[var(--uc-sky-text)]">
                                  <Reply className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {m.reply_to.body || `[${m.reply_to.message_type}]`}
                                  </span>
                                </div>
                              ) : null}

                              {m.body ? (
                                <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.6] text-[var(--uc-text-secondary)]">
                                  {m.body}
                                </p>
                              ) : null}

                              {m.attachments && m.attachments.length > 0 ? (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {m.attachments.map((att) => (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => {
                                        if (!token || !activeUniversityId || !selectedId) return;
                                        void downloadProtectedFile(
                                          `/conversations/${selectedId}/attachments/${att.file_object_id}`,
                                          att.file_object?.original_name ?? 'attachment',
                                          { token, universityId: activeUniversityId },
                                        );
                                      }}
                                      className="flex max-w-xs items-center gap-2 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] px-3 py-2 text-left text-xs shadow-2xs hover:border-[var(--uc-brand)] cursor-pointer"
                                    >
                                      <FileText className="h-4 w-4 shrink-0 text-[var(--uc-brand)]" />
                                      <span className="truncate font-medium text-[var(--uc-text)]">
                                        {att.file_object?.original_name ?? 'Attachment'}
                                      </span>
                                      <Download className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                                    </button>
                                  ))}
                                </div>
                              ) : null}

                              {reactions.length > 0 ? (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {reactions.map((r) => {
                                    const mine = activeMembership
                                      ? r.membership_ids.includes(activeMembership.id)
                                      : false;
                                    const names = r.users
                                      .map((u) => u.name)
                                      .filter(Boolean)
                                      .join(', ');
                                    return (
                                      <button
                                        key={r.emoji}
                                        type="button"
                                        title={names ? `Reacted by: ${names}` : undefined}
                                        onClick={() => void handleToggleReaction(m.id, r.emoji)}
                                        className={cn(
                                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-pointer tabular-nums',
                                          mine
                                            ? 'border-[var(--uc-brand-border)] bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                                            : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)]',
                                        )}
                                      >
                                        <span>{r.emoji}</span>
                                        <span>{r.count}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : null}

                              {reactionPickerId === m.id ? (
                                <div className="mt-1.5 inline-flex gap-1 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface)] px-2.5 py-1 shadow-[var(--uc-shadow-md)]">
                                  {QUICK_REACTIONS.map((e) => (
                                    <button
                                      key={e}
                                      type="button"
                                      onClick={() => void handleToggleReaction(m.id, e)}
                                      className="px-1 text-base hover:scale-125 transition-transform cursor-pointer"
                                    >
                                      {e}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>

                            {/* Floating Hover Action Pill */}
                            <div className="absolute right-2 -top-3 z-10 flex items-center gap-0.5 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface)] px-1.5 py-0.5 shadow-[var(--uc-shadow-sm)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() =>
                                  setReactionPickerId((p) => (p === m.id ? null : m.id))
                                }
                                title="React"
                                className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                              >
                                <Smile className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsg(null);
                                  setReplyingTo(m);
                                }}
                                title="Reply"
                                className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                              >
                                <Reply className="h-3.5 w-3.5" />
                              </button>
                              {m.body ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(m.body ?? '');
                                    flash('Copied');
                                  }}
                                  title="Copy"
                                  className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                              {isMine ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo(null);
                                      setEditingMsg(m);
                                      setText(m.body ?? '');
                                    }}
                                    title="Edit"
                                    className="rounded-full p-1 text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  {confirmDeleteId === m.id ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteMsg(m.id)}
                                      className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                                    >
                                      Delete?
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(m.id)}
                                      title="Delete"
                                      className="rounded-full p-1 text-[var(--uc-text-muted)] hover:text-rose-600 cursor-pointer"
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
                  <div ref={endRef} />
                </div>

                {/* FLOATING CAPSULE COMPOSER */}
                <form onSubmit={handleSend} className="px-4 pb-4 pt-2">
                  {replyingTo || editingMsg ? (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-[var(--uc-sky-soft)] px-3.5 py-2 text-xs">
                      <span className="truncate">
                        <strong className="text-[var(--uc-sky-text)]">
                          {editingMsg ? 'Editing:' : 'Replying to:'}
                        </strong>{' '}
                        {(editingMsg ?? replyingTo)?.body || '[Attachment]'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(null);
                          setEditingMsg(null);
                        }}
                        className="cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  {pendingFiles.length > 0 ? (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {pendingFiles.map((f, i) => (
                        <Badge key={`${f.name}-${i}`} tone="brand">
                          <span className="max-w-[140px] truncate">{f.name}</span>
                          <button
                            type="button"
                            onClick={() => setPendingFiles((p) => p.filter((_, idx) => idx !== i))}
                            className="cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  {emojiOpen ? (
                    <div className="mb-2 flex flex-wrap gap-1.5 rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] p-2.5">
                      {COMPOSER_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setText((prev) => prev + em)}
                          className="rounded p-1 text-base hover:bg-[var(--uc-surface)] cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2 rounded-full bg-[var(--uc-surface-subtle)] px-2.5 py-2">
                    {!editingMsg ? (
                      <label
                        title="Attach image, PDF, or document"
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--uc-border)]/75 text-[var(--uc-text-secondary)] hover:bg-[var(--uc-border-strong)] hover:text-[var(--uc-text)]"
                      >
                        <Plus className="h-4 w-4" />
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const fs = Array.from(e.target.files ?? []).slice(0, 5);
                            setPendingFiles((p) => [...p, ...fs].slice(0, 5));
                            e.target.value = '';
                          }}
                        />
                      </label>
                    ) : null}

                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={editingMsg ? 'Edit your message...' : 'Reply to student...'}
                      className="h-8 min-w-0 flex-1 bg-transparent px-1.5 text-[13.5px] text-[var(--uc-text)] placeholder:text-[var(--uc-text-muted)] focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => setEmojiOpen((p) => !p)}
                      title="Insert emoji"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface)] hover:text-[var(--uc-text)] cursor-pointer"
                    >
                      <Smile className="h-4 w-4" />
                    </button>

                    {!editingMsg ? (
                      <label
                        title="Attach file"
                        className="hidden sm:flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--uc-text-muted)] hover:bg-[var(--uc-surface)] hover:text-[var(--uc-text)]"
                      >
                        <Paperclip className="h-4 w-4" />
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const fs = Array.from(e.target.files ?? []).slice(0, 5);
                            setPendingFiles((p) => [...p, ...fs].slice(0, 5));
                            e.target.value = '';
                          }}
                        />
                      </label>
                    ) : null}

                    <button
                      type="submit"
                      disabled={sending || (!text.trim() && pendingFiles.length === 0)}
                      title={editingMsg ? 'Save' : 'Send'}
                      aria-label={editingMsg ? 'Save' : 'Send'}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--uc-brand-soft)] text-[var(--uc-brand)] transition-all hover:bg-[var(--uc-brand)] hover:text-white active:scale-95 disabled:opacity-40 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </section>

        {/* ================================================================
            COLUMN 4: PURE-WHITE SHARED MEDIA & STUDENT PROFILE PANEL
            ================================================================ */}
        {selectedId && profileOpen && profile ? (
          <aside className="hidden xl:flex xl:w-[296px] xl:shrink-0 xl:flex-col overflow-hidden rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] shadow-[var(--uc-shadow-sm)]">
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-xs">
              {/* Shared Videos */}
              <div>
                <p className="mb-2.5 flex items-center gap-2 px-1 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  <Film className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  Videos &amp; Audio
                </p>
                {sharedMedia.videos.length === 0 ? (
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 px-3 py-3.5 text-center text-[11.5px] text-[var(--uc-text-muted)]">
                    No videos shared yet
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {sharedMedia.videos.slice(0, 4).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => {
                          if (!token || !activeUniversityId || !selectedId) return;
                          void downloadProtectedFile(
                            `/conversations/${selectedId}/attachments/${att.file_object_id}`,
                            att.original_name ?? 'video',
                            { token, universityId: activeUniversityId },
                          );
                        }}
                        className="flex min-h-[96px] flex-col justify-between rounded-[16px] bg-[var(--uc-surface-subtle)] p-3 text-left hover:bg-[var(--uc-bg-subtle)] cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--uc-surface)] text-[var(--uc-text-secondary)]">
                            <Video className="h-3.5 w-3.5" />
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                        </div>
                        <p className="mt-2 line-clamp-2 text-[11px] font-medium text-[var(--uc-text)]">
                          {att.original_name}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Shared Images */}
              <div>
                <p className="mb-2.5 flex items-center gap-2 px-1 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  <ImageIcon className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  Images
                </p>
                {sharedMedia.images.length === 0 ? (
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 px-3 py-3.5 text-center text-[11.5px] text-[var(--uc-text-muted)]">
                    No images shared yet
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {sharedMedia.images.slice(0, 4).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => {
                          if (!token || !activeUniversityId || !selectedId) return;
                          void downloadProtectedFile(
                            `/conversations/${selectedId}/attachments/${att.file_object_id}`,
                            att.original_name ?? 'image',
                            { token, universityId: activeUniversityId },
                          );
                        }}
                        className="flex aspect-square flex-col justify-between rounded-[16px] bg-gradient-to-br from-[#FFE4D6] to-[#F7B298] p-2.5 text-left dark:from-[#3A241E] dark:to-[#5C3124] cursor-pointer"
                      >
                        <ImageIcon className="h-4 w-4 text-slate-700 dark:text-slate-100" />
                        <p className="truncate rounded-lg bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-800 dark:bg-slate-900/80 dark:text-slate-100">
                          {att.original_name}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Shared Files */}
              <div>
                <p className="mb-2.5 flex items-center gap-2 px-1 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  <FileText className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  Files
                </p>
                {sharedMedia.files.length === 0 ? (
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 px-3 py-3.5 text-center text-[11.5px] text-[var(--uc-text-muted)]">
                    No PDFs or docs shared yet
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {sharedMedia.files.slice(0, 6).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => {
                          if (!token || !activeUniversityId || !selectedId) return;
                          void downloadProtectedFile(
                            `/conversations/${selectedId}/attachments/${att.file_object_id}`,
                            att.original_name ?? 'file',
                            { token, universityId: activeUniversityId },
                          );
                        }}
                        className="flex w-full items-center gap-2.5 rounded-[16px] bg-[var(--uc-surface-subtle)]/75 px-3 py-2 text-left hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-[var(--uc-text-muted)]" />
                        <span className="truncate flex-1 text-[12px] font-medium text-[var(--uc-text)]">
                          {att.original_name}
                        </span>
                        <MoreHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Student Context & Moderation */}
              {profile.type === 'direct' && profile.peer ? (
                <div className="space-y-3 border-t border-[var(--uc-border)] pt-4">
                  <p className="flex items-center gap-2 px-1 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                    <GraduationCap className="h-4 w-4 text-[var(--uc-text-muted)]" />
                    Student Profile &amp; Controls
                  </p>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handlePrefUpdate({ is_pinned: !profile.preferences.is_pinned })
                      }
                      className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-[var(--uc-surface-subtle)] text-[11px] font-medium text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)] cursor-pointer"
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {profile.preferences.is_pinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handlePrefUpdate({ is_muted: !profile.preferences.is_muted })
                      }
                      className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-[var(--uc-surface-subtle)] text-[11px] font-medium text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)] cursor-pointer"
                    >
                      {profile.preferences.is_muted ? (
                        <BellOff className="h-3.5 w-3.5 text-amber-600" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      {profile.preferences.is_muted ? 'Muted' : 'Mute'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleBlock(
                          profile.peer!.membership_id,
                          profile.peer!.is_blocked_by_me,
                        )
                      }
                      title={profile.peer.is_blocked_by_me ? 'Unblock' : 'Block'}
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full cursor-pointer',
                        profile.peer.is_blocked_by_me
                          ? 'bg-rose-500/15 text-rose-600'
                          : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-rose-600',
                      )}
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleReportStudent(
                          profile.peer!.membership_id,
                          profile.peer!.name ?? 'Student',
                        )
                      }
                      title="Report abusive user"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-amber-600 cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {profile.peer.student ? (
                    <div className="space-y-2 rounded-[18px] bg-[var(--uc-surface-subtle)]/75 p-3.5">
                      {profile.peer.student.student_id ? (
                        <p className="font-mono-meta font-semibold text-[var(--uc-brand)]">
                          ID: {profile.peer.student.student_id}
                        </p>
                      ) : null}
                      {profile.peer.student.department ? (
                        <p className="flex items-center gap-1.5 text-[var(--uc-text)]">
                          <Building2 className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                          {profile.peer.student.department.name}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {profile.peer.student.batch_code ? (
                          <Badge tone="neutral">Batch {profile.peer.student.batch_code}</Badge>
                        ) : null}
                        {profile.peer.student.section_code ? (
                          <Badge tone="info">Sec {profile.peer.student.section_code}</Badge>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {profile.peer.shared_courses.length > 0 ? (
                    <div className="space-y-1.5">
                      {profile.peer.shared_courses.map((c, idx) => (
                        <div
                          key={`${c.code}-${idx}`}
                          className="rounded-2xl bg-[var(--uc-surface-subtle)]/75 px-3 py-2"
                        >
                          <p className="font-mono-meta font-semibold text-[var(--uc-brand)]">
                            <BookOpen className="mr-1 inline h-3 w-3" />
                            {c.code} · Sec {c.section_code}
                          </p>
                          <p className="truncate text-[11px] text-[var(--uc-text-secondary)]">
                            {c.title}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Start Student Chat Modal */}
      {studentModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setStudentModalOpen(false)}
        >
          <div
            className="flex max-h-[78vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--uc-border)] px-4 py-3.5">
              <h3 className="text-sm font-bold">Students in Your Courses</h3>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="rounded p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {loadingStudents ? (
                <LoadingRows rows={3} />
              ) : students.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
                  No enrolled students found for your course offerings.
                </p>
              ) : (
                students.map((st) => (
                  <div
                    key={st.membership_id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--uc-border)] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">
                        {st.name}{' '}
                        {st.student_id ? (
                          <span className="font-mono text-[var(--uc-brand)]">({st.student_id})</span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-[var(--uc-text-muted)]">
                        {st.department?.code} · Batch {st.batch_code ?? '—'} ·{' '}
                        {formatLastSeenLabel(st.presence, tz)}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => void handleStartStudentChat(st)}>
                      {st.conversation_id ? 'Open' : 'Message'}
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </PortalShell>
  );
}
