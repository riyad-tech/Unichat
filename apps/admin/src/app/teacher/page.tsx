'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ClipboardCheck, Megaphone, Users } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingRows,
  Modal,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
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
  const { token, activeUniversityId } = useAdminAuth();
  const [courses, setCourses] = useState<TeacherCourseOffering[]>([]);
  const [groups, setGroups] = useState<TeacherGroup[]>([]);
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
    try {
      const [courseRes, groupRes] = await Promise.all([
        apiRequest<TeacherCourseOffering[]>('/teacher/courses', opts),
        apiRequest<TeacherGroup[]>('/groups/my', opts),
      ]);
      setCourses(courseRes.data);
      setGroups(groupRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load teacher workspace.');
    } finally {
      setLoading(false);
    }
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

  return (
    <PortalShell portal="teacher">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">My Courses & Academic Groups</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Inspect assigned course offerings, student rosters, and linked academic groups.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/teacher/notices"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--uc-brand)] px-3.5 text-xs font-medium text-white hover:bg-[var(--uc-brand-hover)]"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Publish Notice
            </Link>
            <Link
              href="/teacher/assessments"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--uc-border)] bg-[var(--uc-surface)] px-3.5 text-xs font-medium hover:bg-[var(--uc-surface-subtle)]"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Manage Assessments
            </Link>
          </div>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* My Courses */}
            <div className="space-y-3 lg:col-span-8">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="h-4 w-4 text-[var(--uc-brand)]" />
                My Course Offerings ({courses.length})
              </h2>
              {courses.length === 0 ? (
                <Card className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                  No assigned course offerings found for this university.
                </Card>
              ) : (
                courses.map((c) => (
                  <Card key={c.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="brand">{c.course?.code}</Badge>
                          {c.section_code ? (
                            <Badge tone="neutral">Section {c.section_code}</Badge>
                          ) : null}
                          {c.semester ? <Badge tone="info">{c.semester.name}</Badge> : null}
                        </div>
                        <p className="mt-2 text-sm font-semibold">{c.course?.title}</p>
                        <p className="mt-1 text-xs text-[var(--uc-text-muted)]">
                          {c.enrollments_count} enrolled students · {c.tasks_count} assessments
                          {c.room_code ? ` · Room ${c.room_code}` : ''}
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => void openRoster(c.id)}>
                        <Users className="h-3.5 w-3.5" />
                        Student List
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>

            {/* My Groups */}
            <div className="space-y-3 lg:col-span-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4 text-[var(--uc-brand)]" />
                My Groups ({groups.length})
              </h2>
              <Card className="divide-y divide-[var(--uc-border)]">
                {groups.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[var(--uc-text-muted)]">
                    No active groups yet.
                  </p>
                ) : (
                  groups.map((g) => (
                    <div key={g.id} className="p-3.5 text-xs">
                      <p className="font-semibold">{g.name}</p>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--uc-text-muted)]">
                        <span className="capitalize">{g.type.replace(/_/g, ' ')}</span>
                        <span>· {g.member_count} members</span>
                      </div>
                    </div>
                  ))
                )}
              </Card>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={rosterOpen}
        title={
          roster
            ? `Student Roster: ${roster.course_offering.course?.code} (${roster.student_count})`
            : 'Enrolled Student List'
        }
        onClose={() => setRosterOpen(false)}
        maxWidth="max-w-2xl"
      >
        {rosterLoading ? (
          <LoadingRows rows={4} />
        ) : roster ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--uc-border)] text-[var(--uc-text-muted)]">
                <tr>
                  <th className="pb-2 font-semibold">Student ID</th>
                  <th className="pb-2 font-semibold">Name & Email</th>
                  <th className="pb-2 font-semibold">Batch</th>
                  <th className="pb-2 font-semibold">Enrolled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uc-border)]">
                {roster.students.map((s) => (
                  <tr key={s.enrollment_id}>
                    <td className="py-2.5 font-mono font-semibold">{s.student_id ?? '—'}</td>
                    <td className="py-2.5">
                      <p className="font-medium">{s.name}</p>
                      <p className="text-[11px] text-[var(--uc-text-muted)]">{s.email}</p>
                    </td>
                    <td className="py-2.5">{s.batch_code ?? '—'}</td>
                    <td className="py-2.5 text-[var(--uc-text-muted)]">
                      {formatTimestamp(s.enrolled_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Modal>
    </PortalShell>
  );
}
