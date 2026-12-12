'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  MapPin,
  Megaphone,
  MessageSquare,
  Radio,
  Users,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingRows,
  Modal,
  PageHeader,
  SectionHeader,
  cn,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface TeacherCourseOffering {
  id: string;
  section_code: string | null;
  batch_code: string | null;
  room_code: string | null;
  enrollments_count: number;
  tasks_count: number;
  course: { id: string; code: string; title: string } | null;
  semester: { id: string; name: string; code: string } | null;
  groups: Array<{ id: string; name: string; type: string; member_count: number }>;
}

interface TeacherGroup {
  id: string;
  name: string;
  type: string;
  member_count: number;
  is_read_only: boolean;
}

interface TeacherRoutineSummary {
  today_day: string;
  total_classes: number;
  today_classes: Array<{
    id: string;
    start_time: string;
    end_time: string;
    room_number: string;
    section_code: string;
    entry_type: string;
    course: { code: string; title: string } | null;
  }>;
  current_class: { course: { code: string } | null; room_number: string; remaining_minutes?: number } | null;
  next_class: { course: { code: string } | null; day_of_week: string; start_time: string; room_number: string } | null;
}

interface InboxPreview {
  conversation_id: string;
  type: 'direct' | 'group';
  group: { name: string } | null;
  participants: Array<{ membership_id: string; name: string | null; student_id?: string | null }>;
  unread_count: number;
  last_message: { body: string | null; message_type: string } | null;
}

interface StudentRosterResponse {
  course_offering: {
    id: string;
    section_code: string | null;
    course: { code: string; title: string } | null;
  };
  student_count: number;
  students: Array<{
    enrollment_id: string;
    name: string | null;
    email: string | null;
    student_id: string | null;
    batch_code: string | null;
    status: string;
    enrolled_at: string | null;
  }>;
}

export default function TeacherOverviewPage() {
  const { token, user, activeUniversityId, activeMembership } = useAdminAuth();
  const [courses, setCourses] = useState<TeacherCourseOffering[]>([]);
  const [groups, setGroups] = useState<TeacherGroup[]>([]);
  const [routine, setRoutine] = useState<TeacherRoutineSummary | null>(null);
  const [inbox, setInbox] = useState<InboxPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [roster, setRoster] = useState<StudentRosterResponse | null>(null);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const opts = { token, universityId: activeUniversityId };
    const [courseRes, groupRes, routineRes, inboxRes] = await Promise.allSettled([
      apiRequest<TeacherCourseOffering[]>('/teacher/courses', opts),
      apiRequest<TeacherGroup[]>('/groups/my', opts),
      apiRequest<TeacherRoutineSummary>('/routines/teacher', opts),
      apiPaginatedRequest<InboxPreview>('/conversations?per_page=6', opts),
    ]);

    if (courseRes.status === 'fulfilled') setCourses(courseRes.value.data);
    else setError('Unable to load assigned courses.');
    if (groupRes.status === 'fulfilled') setGroups(groupRes.value.data);
    if (routineRes.status === 'fulfilled') setRoutine(routineRes.value.data);
    if (inboxRes.status === 'fulfilled') setInbox(inboxRes.value.data);

    setLoading(false);
  }, [token, activeUniversityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openRoster = async (offeringId: string) => {
    if (!token || !activeUniversityId) return;
    setRosterOpen(true);
    setRosterLoading(true);
    setRoster(null);
    try {
      const res = await apiRequest<StudentRosterResponse>(
        `/teacher/courses/${offeringId}/students`,
        { token, universityId: activeUniversityId },
      );
      setRoster(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load student list.');
      setRosterOpen(false);
    } finally {
      setRosterLoading(false);
    }
  };

  const totalStudents = useMemo(
    () => courses.reduce((sum, c) => sum + (c.enrollments_count || 0), 0),
    [courses],
  );
  const totalTasks = useMemo(
    () => courses.reduce((sum, c) => sum + (c.tasks_count || 0), 0),
    [courses],
  );
  const unreadMessages = useMemo(
    () => inbox.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [inbox],
  );

  return (
    <PortalShell portal="teacher">
      <div className="space-y-6">
        <PageHeader
          meta={
            <>
              <span>{activeMembership?.university?.name ?? 'University'}</span>
              <span>·</span>
              <span>Faculty workspace</span>
            </>
          }
          title={user?.name ?? 'Teacher Overview'}
          subtitle="Today's teaching schedule, active student conversations, course offerings, and assessments."
          actions={
            <>
              <Link
                href="/teacher/chats"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-surface-subtle)]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Student messages
              </Link>
              <Link
                href="/teacher/notices"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--uc-brand)] px-3.5 text-xs font-medium text-white hover:bg-[var(--uc-brand-hover)]"
              >
                <Megaphone className="h-3.5 w-3.5" />
                Publish notice
              </Link>
              <Link
                href="/teacher/assessments"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border-strong)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium hover:bg-[var(--uc-surface-subtle)]"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Assessments
              </Link>
            </>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {/* Hairline Metric Rail */}
        <section className="grid grid-cols-2 divide-y divide-[var(--uc-border)] overflow-hidden rounded-xl border border-[var(--uc-border)] bg-[var(--uc-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Course offerings</span>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{courses.length}</p>
            <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
              {totalStudents} enrolled students
            </p>
          </div>
          <Link
            href="/teacher/routine"
            className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Today&apos;s classes</span>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {routine?.today_classes.length ?? 0}
            </p>
            <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
              {routine?.total_classes ?? 0} weekly sessions
            </p>
          </Link>
          <Link
            href="/teacher/chats"
            className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Unread messages</span>
            <p
              className={cn(
                'mt-2 text-2xl font-semibold tabular-nums',
                unreadMessages > 0 && 'text-[var(--uc-brand)]',
              )}
            >
              {unreadMessages}
            </p>
            <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
              {inbox.length} active threads
            </p>
          </Link>
          <Link
            href="/teacher/assessments"
            className="p-4 transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
          >
            <span className="text-xs font-medium text-[var(--uc-text-muted)]">Active assessments</span>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{totalTasks}</p>
            <p className="mt-0.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
              Quizzes, assignments &amp; labs
            </p>
          </Link>
        </section>

        {loading ? (
          <LoadingRows rows={5} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* LEFT 8 COLS: Today's Routine + My Courses */}
            <div className="space-y-6 lg:col-span-8">
              <section>
                <SectionHeader
                  title="Today's teaching schedule"
                  count={routine?.today_classes.length ?? 0}
                  action={
                    <Link
                      href="/teacher/routine"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--uc-brand)] hover:underline"
                    >
                      Weekly routine <ArrowRight className="h-3 w-3" />
                    </Link>
                  }
                />
                <Card className="overflow-hidden">
                  {routine?.current_class || routine?.next_class ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--uc-border)] bg-[var(--uc-brand-soft)]/55 px-4 py-2.5 text-xs">
                      {routine.current_class ? (
                        <span className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-300">
                          <Radio className="h-3.5 w-3.5" />
                          In class: {routine.current_class.course?.code} · Room{' '}
                          {routine.current_class.room_number}
                        </span>
                      ) : routine.next_class ? (
                        <span className="flex items-center gap-2 font-medium text-[var(--uc-brand)]">
                          <Clock className="h-3.5 w-3.5" />
                          Next: {routine.next_class.course?.code} ({routine.next_class.day_of_week}{' '}
                          {routine.next_class.start_time} · Room {routine.next_class.room_number})
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {(routine?.today_classes.length ?? 0) === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-[var(--uc-text-muted)]">
                      No teaching sessions scheduled for today.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--uc-border)]">
                      {(routine?.today_classes ?? []).map((cls) => (
                        <div
                          key={cls.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                        >
                          <div className="flex items-center gap-3.5">
                            <span className="font-mono-meta w-24 text-[var(--uc-brand)]">
                              {cls.start_time}–{cls.end_time}
                            </span>
                            <div>
                              <p className="font-medium">
                                <span className="font-mono-meta mr-1.5">{cls.course?.code}</span>
                                {cls.course?.title}
                              </p>
                              <p className="text-[11px] text-[var(--uc-text-muted)]">
                                Section {cls.section_code} · {cls.entry_type}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 font-mono-meta text-[11px] text-[var(--uc-text-secondary)]">
                            <MapPin className="h-3 w-3 text-[var(--uc-text-muted)]" />
                            {cls.room_number}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </section>

              <section>
                <SectionHeader title="Assigned course offerings" count={courses.length} />
                {courses.length === 0 ? (
                  <Card className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                    No assigned course offerings found for this university.
                  </Card>
                ) : (
                  <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                    {courses.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-meta text-xs font-semibold text-[var(--uc-brand)]">
                              {c.course?.code ?? 'COURSE'}
                            </span>
                            <p className="text-sm font-medium text-[var(--uc-text)]">
                              {c.course?.title}
                            </p>
                            {c.section_code ? <Badge tone="neutral">Sec {c.section_code}</Badge> : null}
                          </div>
                          <p className="mt-1 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                            {c.semester?.name ?? 'Semester'} · Room {c.room_code ?? 'TBA'} ·{' '}
                            {c.enrollments_count} students · {c.tasks_count} tasks
                          </p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => void openRoster(c.id)}>
                          <Users className="h-3.5 w-3.5" />
                          Roster
                        </Button>
                      </div>
                    ))}
                  </Card>
                )}
              </section>
            </div>

            {/* RIGHT 4 COLS: Student Messages Inbox + My Groups */}
            <div className="space-y-6 lg:col-span-4">
              <section>
                <SectionHeader
                  title="Recent student messages"
                  count={unreadMessages > 0 ? `${unreadMessages} unread` : undefined}
                  action={
                    <Link
                      href="/teacher/chats"
                      className="text-xs font-medium text-[var(--uc-brand)] hover:underline"
                    >
                      Open inbox
                    </Link>
                  }
                />
                <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                  {inbox.length === 0 ? (
                    <p className="p-5 text-center text-xs text-[var(--uc-text-muted)]">
                      No student conversations yet.
                    </p>
                  ) : (
                    inbox.slice(0, 5).map((conv) => {
                      const peer =
                        conv.type === 'direct'
                          ? conv.participants.find((p) => p.membership_id !== activeMembership?.id)
                          : null;
                      const title = conv.type === 'group' ? conv.group?.name : peer?.name;
                      return (
                        <Link
                          key={conv.conversation_id}
                          href="/teacher/chats"
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-[var(--uc-surface-subtle)]/50"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--uc-text)]">
                              {title ?? 'Conversation'}
                              {peer?.student_id ? (
                                <span className="ml-1.5 font-mono-meta text-[10px] text-[var(--uc-text-muted)]">
                                  {peer.student_id}
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-[11px] text-[var(--uc-text-muted)]">
                              {conv.last_message?.body || 'No messages'}
                            </p>
                          </div>
                          {conv.unread_count > 0 ? (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--uc-brand)] px-1.5 font-mono-meta text-[10px] font-semibold text-white">
                              {conv.unread_count}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })
                  )}
                </Card>
              </section>

              <section>
                <SectionHeader title="Academic groups" count={groups.length} />
                <Card className="divide-y divide-[var(--uc-border)] overflow-hidden">
                  {groups.length === 0 ? (
                    <p className="p-5 text-center text-xs text-[var(--uc-text-muted)]">
                      No groups joined yet.
                    </p>
                  ) : (
                    groups.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--uc-text-muted)]" />
                          <span className="truncate font-medium">{g.name}</span>
                        </div>
                        <span className="font-mono-meta shrink-0 text-[11px] text-[var(--uc-text-muted)]">
                          {g.member_count}
                        </span>
                      </div>
                    ))
                  )}
                </Card>
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Enrolled Student Roster Modal */}
      <Modal
        open={rosterOpen}
        title={
          roster?.course_offering.course
            ? `${roster.course_offering.course.code} — Student roster (${roster.student_count})`
            : 'Student roster'
        }
        onClose={() => setRosterOpen(false)}
        maxWidth="max-w-2xl"
      >
        {rosterLoading ? (
          <LoadingRows rows={4} />
        ) : !roster || roster.students.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
            No students enrolled in this course offering yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--uc-border)] text-[11px] text-[var(--uc-text-muted)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Student</th>
                  <th className="py-2 pr-3 font-medium">Student ID</th>
                  <th className="py-2 pr-3 font-medium">Batch</th>
                  <th className="py-2 font-medium">Enrolled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uc-border)]">
                {roster.students.map((st) => (
                  <tr key={st.enrollment_id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium">{st.name}</p>
                      <p className="text-[11px] text-[var(--uc-text-muted)]">{st.email}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-meta">{st.student_id ?? '—'}</td>
                    <td className="py-2.5 pr-3 font-mono-meta">{st.batch_code ?? '—'}</td>
                    <td className="py-2.5 font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                      {formatTimestamp(st.enrolled_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </PortalShell>
  );
}
