'use client';

import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Ban,
  Bell,
  BellOff,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Film,
  Flag,
  GraduationCap,
  Image as ImageIcon,
  Mail,
  MapPin,
  MoreHorizontal,
  Pin,
  ShieldCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { ConversationProfileResponse } from '@/lib/api/types';
import { formatLastSeenLabel } from '@/lib/realtime/presence';
import { AvatarBadge, Badge, LoadingSkeleton, cn } from '@/components/ui/Primitives';

interface ChatProfileDrawerProps {
  profile: ConversationProfileResponse | null;
  loading: boolean;
  timezone: string;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleMute: () => void;
  onToggleBlock?: (membershipId: string, currentlyBlocked: boolean) => void;
  onReport?: (membershipId: string, name: string) => void;
  onDownloadAttachment: (fileObjectId: string, name: string) => void;
}

function formatRoleLabel(role?: string): string {
  switch (role) {
    case 'teacher':
      return 'Faculty / Teacher';
    case 'cr_moderator':
      return 'Class Representative';
    case 'university_admin':
      return 'University Admin';
    case 'department_admin':
      return 'Department Admin';
    default:
      return 'Student';
  }
}

function formatBytes(bytes: number | null): string {
  if (!bytes) return 'File';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ChatProfileDrawer({
  profile,
  loading,
  timezone,
  onClose,
  onTogglePin,
  onToggleMute,
  onToggleBlock,
  onReport,
  onDownloadAttachment,
}: ChatProfileDrawerProps) {
  const [videosOpen, setVideosOpen] = useState(true);
  const [imagesOpen, setImagesOpen] = useState(true);
  const [filesOpen, setFilesOpen] = useState(true);
  const [profileInfoOpen, setProfileInfoOpen] = useState(true);

  const { videos, images, files } = useMemo(() => {
    const all = profile?.shared_attachments ?? [];
    const vids: typeof all = [];
    const imgs: typeof all = [];
    const docs: typeof all = [];
    for (const att of all) {
      const mime = (att.mime_type ?? '').toLowerCase();
      if (mime.startsWith('video/') || mime.startsWith('audio/')) {
        vids.push(att);
      } else if (mime.startsWith('image/')) {
        imgs.push(att);
      } else {
        docs.push(att);
      }
    }
    return { videos: vids, images: imgs, files: docs };
  }, [profile?.shared_attachments]);

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden rounded-[24px] border border-[var(--uc-border)]/70 bg-[var(--uc-surface)] shadow-[var(--uc-shadow-sm)] xl:w-[296px] xl:shrink-0">
      <div className="flex items-center justify-between px-5 pt-4 pb-2 xl:hidden">
        <span className="text-[13px] font-semibold text-[var(--uc-text)]">Shared Media &amp; Info</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details panel"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-[var(--uc-text)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : !profile ? (
          <p className="py-10 text-center text-xs text-[var(--uc-text-muted)]">
            Select a conversation to inspect shared media and academic details.
          </p>
        ) : (
          <>
            {/* SECTION 1: VIDEOS / AUDIO (2-column airy tiles matching reference) */}
            <div>
              <button
                type="button"
                onClick={() => setVideosOpen((p) => !p)}
                className="mb-2.5 flex w-full items-center justify-between px-1 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  <Film className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  Videos &amp; Audio
                  {videos.length > 0 ? (
                    <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                      ({videos.length})
                    </span>
                  ) : null}
                </span>
                {videosOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                )}
              </button>

              {videosOpen ? (
                videos.length === 0 ? (
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 px-3.5 py-4 text-center text-[11.5px] text-[var(--uc-text-muted)]">
                    No videos or voice clips shared yet
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {videos.slice(0, 6).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() =>
                          onDownloadAttachment(att.file_object_id, att.original_name ?? 'video')
                        }
                        className="group flex flex-col justify-between rounded-[18px] bg-[var(--uc-surface-subtle)] p-3 text-left transition-colors hover:bg-[var(--uc-bg-subtle)] cursor-pointer min-h-[112px]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--uc-surface)] text-[var(--uc-text-secondary)] shadow-2xs">
                            <Video className="h-4 w-4" />
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </div>
                        <div className="mt-3 min-w-0">
                          <p className="line-clamp-2 text-[11.5px] font-medium leading-snug text-[var(--uc-text)]">
                            {att.original_name ?? 'Media file'}
                          </p>
                          <p className="mt-1 font-mono-meta text-[10px] text-[var(--uc-text-muted)]">
                            {formatBytes(att.size_bytes)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : null}
            </div>

            {/* SECTION 2: IMAGES (2x2 rounded gallery matching reference) */}
            <div>
              <button
                type="button"
                onClick={() => setImagesOpen((p) => !p)}
                className="mb-2.5 flex w-full items-center justify-between px-1 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  <ImageIcon className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  Images
                  {images.length > 0 ? (
                    <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                      ({images.length})
                    </span>
                  ) : null}
                </span>
                {imagesOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                )}
              </button>

              {imagesOpen ? (
                images.length === 0 ? (
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 px-3.5 py-4 text-center text-[11.5px] text-[var(--uc-text-muted)]">
                    No shared images yet
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {images.slice(0, 4).map((att, idx) => {
                      const tileTints = [
                        'from-[#FFE4D6] to-[#F7B298] dark:from-[#3A241E] dark:to-[#5C3124]',
                        'from-[#DDF3F8] to-[#98D2E8] dark:from-[#1A2D35] dark:to-[#234555]',
                        'from-[#E8E5FA] to-[#C2BAF0] dark:from-[#26213B] dark:to-[#3A305E]',
                        'from-[#E3F5E8] to-[#A4DCBA] dark:from-[#1A3122] dark:to-[#244B34]',
                      ];
                      return (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() =>
                            onDownloadAttachment(att.file_object_id, att.original_name ?? 'image')
                          }
                          title={att.original_name ?? 'Download image'}
                          className={cn(
                            'group relative flex aspect-square flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br p-3 text-left transition-transform hover:scale-[1.02] cursor-pointer',
                            tileTints[idx % tileTints.length],
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-slate-700 backdrop-blur-xs dark:bg-slate-900/70 dark:text-slate-200">
                              <ImageIcon className="h-3.5 w-3.5" />
                            </span>
                            <Download className="h-3.5 w-3.5 text-slate-700/70 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-200" />
                          </div>
                          <div className="min-w-0 rounded-xl bg-white/85 px-2 py-1 backdrop-blur-xs dark:bg-slate-900/80">
                            <p className="truncate text-[10.5px] font-medium text-slate-800 dark:text-slate-100">
                              {att.original_name ?? 'Image'}
                            </p>
                            <p className="font-mono-meta text-[9.5px] text-slate-500 dark:text-slate-400">
                              {formatBytes(att.size_bytes)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )
              ) : null}
            </div>

            {/* SECTION 3: FILES (Clean document rows matching reference) */}
            <div>
              <button
                type="button"
                onClick={() => setFilesOpen((p) => !p)}
                className="mb-2.5 flex w-full items-center justify-between px-1 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  <FileText className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  Files
                  {files.length > 0 ? (
                    <span className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                      ({files.length})
                    </span>
                  ) : null}
                </span>
                {filesOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                )}
              </button>

              {filesOpen ? (
                files.length === 0 ? (
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 px-3.5 py-4 text-center text-[11.5px] text-[var(--uc-text-muted)]">
                    No PDFs or documents shared yet
                  </div>
                ) : (
                  <div className="space-y-2">
                    {files.slice(0, 8).map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() =>
                          onDownloadAttachment(att.file_object_id, att.original_name ?? 'document')
                        }
                        className="group flex w-full items-center gap-3 rounded-[16px] bg-[var(--uc-surface-subtle)]/75 px-3 py-2.5 text-left transition-colors hover:bg-[var(--uc-surface-subtle)] cursor-pointer"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--uc-surface)] text-[var(--uc-text-muted)] shadow-2xs">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-medium text-[var(--uc-text)]">
                            {att.original_name ?? 'Document'}
                          </p>
                          <p className="font-mono-meta text-[10.5px] text-[var(--uc-text-muted)]">
                            {formatBytes(att.size_bytes)}
                          </p>
                        </div>
                        <MoreHorizontal className="h-4 w-4 shrink-0 text-[var(--uc-text-muted)] group-hover:text-[var(--uc-brand)]" />
                      </button>
                    ))}
                  </div>
                )
              ) : null}
            </div>

            {/* SECTION 4: ACADEMIC PROFILE / GROUP MEMBERS */}
            <div className="border-t border-[var(--uc-border)] pt-4">
              <button
                type="button"
                onClick={() => setProfileInfoOpen((p) => !p)}
                className="mb-3 flex w-full items-center justify-between px-1 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2 text-[13px] font-medium text-[var(--uc-text-secondary)]">
                  {profile.type === 'group' ? (
                    <Users className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  ) : (
                    <GraduationCap className="h-4 w-4 text-[var(--uc-text-muted)]" />
                  )}
                  {profile.type === 'group' ? 'Group Details' : 'Academic Profile'}
                </span>
                {profileInfoOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
                )}
              </button>

              {profileInfoOpen && profile.type === 'direct' && profile.peer ? (
                <div className="space-y-3">
                  {/* Quick Controls Row */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onTogglePin}
                      title={profile.preferences.is_pinned ? 'Unpin' : 'Pin'}
                      className={cn(
                        'flex h-8 flex-1 items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer',
                        profile.preferences.is_pinned
                          ? 'bg-[var(--uc-brand-soft)] text-[var(--uc-brand)]'
                          : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                      )}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {profile.preferences.is_pinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      title={profile.preferences.is_muted ? 'Unmute' : 'Mute'}
                      className={cn(
                        'flex h-8 flex-1 items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer',
                        profile.preferences.is_muted
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                      )}
                    >
                      {profile.preferences.is_muted ? (
                        <BellOff className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      {profile.preferences.is_muted ? 'Muted' : 'Mute'}
                    </button>
                    {onToggleBlock ? (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleBlock(profile.peer!.membership_id, profile.peer!.is_blocked_by_me)
                        }
                        title={profile.peer.is_blocked_by_me ? 'Unblock' : 'Block'}
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer',
                          profile.peer.is_blocked_by_me
                            ? 'bg-rose-500/15 text-rose-600'
                            : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-rose-600',
                        )}
                      >
                        <Ban className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {onReport ? (
                      <button
                        type="button"
                        onClick={() =>
                          onReport(profile.peer!.membership_id, profile.peer!.name ?? 'User')
                        }
                        title="Report"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--uc-surface-subtle)] text-[var(--uc-text-muted)] hover:text-amber-600 transition-colors cursor-pointer"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  {/* Institutional Metadata */}
                  <div className="space-y-2.5 rounded-[18px] bg-[var(--uc-surface-subtle)]/75 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={profile.peer.role === 'teacher' ? 'brand' : 'info'}>
                        {formatRoleLabel(profile.peer.role)}
                      </Badge>
                      {profile.peer.availability_status &&
                      profile.peer.availability_status !== 'unavailable' ? (
                        <Badge tone="success">
                          {profile.peer.availability_status.replace(/_/g, ' ')}
                        </Badge>
                      ) : null}
                    </div>

                    {profile.peer.university ? (
                      <div className="flex items-start gap-2">
                        <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                        <p className="text-[12px] text-[var(--uc-text)]">
                          {profile.peer.university.name}
                        </p>
                      </div>
                    ) : null}

                    {profile.peer.teacher ? (
                      <>
                        <div className="flex items-start gap-2">
                          <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                          <p className="text-[12px] text-[var(--uc-text)]">
                            {profile.peer.teacher.designation}
                            {profile.peer.teacher.department
                              ? ` · ${profile.peer.teacher.department.code}`
                              : ''}
                          </p>
                        </div>
                        {profile.peer.teacher.office_room ? (
                          <div className="flex items-start gap-2">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                            <p className="text-[12px] text-[var(--uc-text)]">
                              Office {profile.peer.teacher.office_room}
                            </p>
                          </div>
                        ) : null}
                        {profile.peer.teacher.official_email ? (
                          <div className="flex items-start gap-2">
                            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                            <p className="truncate text-[12px] text-[var(--uc-text)]">
                              {profile.peer.teacher.official_email}
                            </p>
                          </div>
                        ) : null}
                      </>
                    ) : null}

                    {profile.peer.student ? (
                      <>
                        {profile.peer.student.department ? (
                          <div className="flex items-start gap-2">
                            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                            <p className="text-[12px] text-[var(--uc-text)]">
                              {profile.peer.student.department.name}
                            </p>
                          </div>
                        ) : null}
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {profile.peer.student.batch_code ? (
                            <Badge tone="neutral">Batch {profile.peer.student.batch_code}</Badge>
                          ) : null}
                          {profile.peer.student.section_code ? (
                            <Badge tone="info">Sec {profile.peer.student.section_code}</Badge>
                          ) : null}
                          {profile.peer.student.student_id ? (
                            <Badge tone="brand" className="font-mono-meta">
                              {profile.peer.student.student_id}
                            </Badge>
                          ) : null}
                        </div>
                      </>
                    ) : null}
                  </div>

                  {/* Courses */}
                  {(profile.peer.teacher?.courses_taught?.length ?? 0) > 0 ||
                  profile.peer.shared_courses.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-1.5 px-1 text-[11.5px] font-medium text-[var(--uc-text-muted)]">
                        <Clock className="h-3.5 w-3.5" />
                        {profile.peer.teacher ? 'Courses Taught' : 'Shared Courses'}
                      </p>
                      {(profile.peer.teacher?.courses_taught ?? profile.peer.shared_courses).map(
                        (c, idx) => (
                          <div
                            key={`${c.code}-${c.section_code}-${idx}`}
                            className="rounded-2xl bg-[var(--uc-surface-subtle)]/75 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono-meta font-semibold text-[var(--uc-brand)]">
                                {c.code}
                              </span>
                              <span className="font-mono-meta text-[10.5px] text-[var(--uc-text-muted)]">
                                Sec {c.section_code}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11.5px] text-[var(--uc-text-secondary)]">
                              {c.title}
                            </p>
                          </div>
                        ),
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {profileInfoOpen && profile.type === 'group' && profile.group ? (
                <div className="space-y-3">
                  <div className="rounded-[18px] bg-[var(--uc-surface-subtle)]/75 p-3.5 text-xs">
                    <p className="font-semibold text-[var(--uc-text)]">{profile.group.name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge tone="brand">{profile.group.type.replace(/_/g, ' ')}</Badge>
                      <Badge tone="neutral">{profile.group.member_count} members</Badge>
                    </div>
                    {profile.group.description ? (
                      <p className="mt-2 text-[11.5px] text-[var(--uc-text-secondary)]">
                        {profile.group.description}
                      </p>
                    ) : null}
                  </div>

                  {profile.members && profile.members.length > 0 ? (
                    <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                      {profile.members.map((m) => (
                        <div
                          key={m.membership_id}
                          className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--uc-surface-subtle)]/65 px-2.5 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="relative">
                              <AvatarBadge name={m.name ?? 'Member'} size="sm" />
                              {m.presence?.is_online ? (
                                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--uc-surface)]" />
                              ) : null}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[var(--uc-text)]">{m.name}</p>
                              <p className="truncate text-[10px] text-[var(--uc-text-muted)]">
                                {formatLastSeenLabel(m.presence, timezone)}
                              </p>
                            </div>
                          </div>
                          {m.role === 'teacher' ? (
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--uc-brand)]" />
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
