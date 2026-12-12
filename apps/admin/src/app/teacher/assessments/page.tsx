'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Lock,
  Pencil,
  Percent,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorBanner,
  Input,
  LoadingRows,
  Modal,
  PageHeader,
  Select,
  SuccessBanner,
  Textarea,
  cn,
} from '@/components/ui/Primitives';
import {
  apiRequest,
  ApiClientError,
  downloadProtectedFile,
  formatTimestamp,
} from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface AcademicTaskRow {
  id: string;
  course_offering_id: string;
  group_id: string | null;
  task_type: string;
  title: string;
  instructions: string | null;
  max_score: string | null;
  weight_percentage: string | null;
  due_at: string;
  late_submission_allowed: boolean;
  late_cutoff_at: string | null;
  status: string;
  submissions_count: number;
  graded_submissions_count: number;
  course_offering?: {
    id: string;
    section_code: string | null;
    course?: { code: string; title: string } | null;
  } | null;
}

interface CourseOfferingOption {
  id: string;
  section_code: string | null;
  course?: { code: string; title: string } | null;
  groups?: Array<{ id: string; name: string; type: string }>;
}

interface SubmissionItem {
  id: string;
  attempt_number: number;
  submission_text: string | null;
  status: string;
  is_late: boolean;
  submitted_at: string | null;
  score: string | null;
  feedback: string | null;
  graded_at?: string | null;
  graded_by?: string | null;
  student: {
    name: string | null;
    email: string | null;
    student_id: string | null;
    batch_code?: string | null;
  };
  files?: Array<{
    id: string;
    file_object_id: string;
    original_name: string | null;
    mime_type: string | null;
    size_bytes: number | null;
  }>;
}

const TASK_TYPE_OPTIONS = [
  { value: 'assignment', label: 'Assignment' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'presentation', label: 'Presentation' },
  { value: 'lab_report', label: 'Lab Report' },
  { value: 'project', label: 'Project' },
] as const;

function toLocalDateTimeInput(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TeacherAssessmentsPage() {
  const { token, activeUniversityId, user } = useAdminAuth();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [tasks, setTasks] = useState<AcademicTaskRow[]>([]);
  const [offerings, setOfferings] = useState<CourseOfferingOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'closed'>('all');
  const [typeFilter, setTypeFilter] = useState('');
  const [offeringFilter, setOfferingFilter] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<AcademicTaskRow | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [offeringId, setOfferingId] = useState('');
  const [taskType, setTaskType] = useState('assignment');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [maxScore, setMaxScore] = useState('20');
  const [weightPct, setWeightPct] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [taskStatus, setTaskStatus] = useState<'draft' | 'published' | 'closed'>('published');
  const [lateAllowed, setLateAllowed] = useState(false);
  const [lateCutoffAt, setLateCutoffAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Submissions & Grading Modal
  const [subModalTask, setSubModalTask] = useState<AcademicTaskRow | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);
  const [subSuccess, setSubSuccess] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'all' | 'ungraded' | 'graded' | 'late'>('all');
  const [subSearch, setSubSearch] = useState('');
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeInputs, setGradeInputs] = useState<
    Record<string, { score: string; feedback: string; status: 'graded' | 'returned' }>
  >({});

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<AcademicTaskRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const opts = { token, universityId: activeUniversityId };
    try {
      const [taskRes, offerRes] = await Promise.all([
        apiRequest<AcademicTaskRow[]>('/teacher/tasks', opts),
        apiRequest<CourseOfferingOption[]>('/teacher/courses', opts),
      ]);
      setTasks(taskRes.data);
      setOfferings(offerRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load assessments.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void load();
  }, [load]);

  // KPI Metrics
  const metrics = useMemo(() => {
    const total = tasks.length;
    const published = tasks.filter((t) => t.status === 'published').length;
    const totalSubs = tasks.reduce((sum, t) => sum + t.submissions_count, 0);
    const gradedSubs = tasks.reduce((sum, t) => sum + t.graded_submissions_count, 0);
    const pendingGrading = Math.max(0, totalSubs - gradedSubs);
    const gradingPct = totalSubs > 0 ? Math.round((gradedSubs / totalSubs) * 100) : 0;
    return { total, published, totalSubs, pendingGrading, gradingPct };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (typeFilter && t.task_type !== typeFilter) return false;
      if (offeringFilter && t.course_offering_id !== offeringFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.instructions ?? '').toLowerCase().includes(q) ||
        (t.course_offering?.course?.code ?? '').toLowerCase().includes(q) ||
        (t.course_offering?.section_code ?? '').toLowerCase().includes(q)
      );
    });
  }, [tasks, search, statusFilter, typeFilter, offeringFilter]);

  const filteredSubmissions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return submissions.filter((s) => {
      const isGraded = s.status === 'graded' || s.status === 'returned';
      if (subTab === 'ungraded' && isGraded) return false;
      if (subTab === 'graded' && !isGraded) return false;
      if (subTab === 'late' && !s.is_late) return false;
      if (!q) return true;
      return (
        (s.student.name ?? '').toLowerCase().includes(q) ||
        (s.student.student_id ?? '').toLowerCase().includes(q) ||
        (s.student.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [submissions, subTab, subSearch]);

  const openCreateModal = () => {
    setEditingTask(null);
    setModalError(null);
    setOfferingId(offerings[0]?.id ?? '');
    setTaskType('assignment');
    setTitle('');
    setInstructions('');
    setMaxScore('20');
    setWeightPct('');
    setDueAt('');
    setTaskStatus('published');
    setLateAllowed(false);
    setLateCutoffAt('');
    setModalOpen(true);
  };

  const openEditModal = (task: AcademicTaskRow) => {
    setEditingTask(task);
    setModalError(null);
    setOfferingId(task.course_offering_id);
    setTaskType(task.task_type);
    setTitle(task.title);
    setInstructions(task.instructions ?? '');
    setMaxScore(task.max_score ?? '');
    setWeightPct(task.weight_percentage ?? '');
    setDueAt(toLocalDateTimeInput(task.due_at));
    setTaskStatus(
      task.status === 'draft' || task.status === 'closed' ? task.status : 'published',
    );
    setLateAllowed(Boolean(task.late_submission_allowed));
    setLateCutoffAt(toLocalDateTimeInput(task.late_cutoff_at));
    setModalOpen(true);
  };

  const handleSaveTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;

    if (!editingTask && !offeringId) {
      setModalError('Please select a course offering.');
      return;
    }
    if (title.trim().length < 3) {
      setModalError('Title must be at least 3 characters.');
      return;
    }
    if (!dueAt) {
      setModalError('Please set a valid deadline.');
      return;
    }
    if (lateAllowed && lateCutoffAt && new Date(lateCutoffAt) < new Date(dueAt)) {
      setModalError('Late submission cutoff must be after the main deadline.');
      return;
    }

    setSaving(true);
    setModalError(null);
    setSuccess(null);

    try {
      const selectedOffering = offerings.find((o) => o.id === offeringId);
      const linkedGroupId = selectedOffering?.groups?.[0]?.id ?? null;

      if (editingTask) {
        await apiRequest(`/teacher/tasks/${editingTask.id}`, {
          method: 'PATCH',
          token,
          universityId: activeUniversityId,
          body: {
            task_type: taskType,
            title: title.trim(),
            instructions: instructions.trim() || null,
            max_score: maxScore !== '' ? Number(maxScore) : null,
            weight_percentage: weightPct !== '' ? Number(weightPct) : null,
            due_at: new Date(dueAt).toISOString(),
            late_submission_allowed: lateAllowed,
            late_cutoff_at: lateAllowed && lateCutoffAt ? new Date(lateCutoffAt).toISOString() : null,
            status: taskStatus,
          },
        });
        setSuccess(`Updated "${title.trim()}" and synced deadline changes to calendars.`);
      } else {
        await apiRequest('/teacher/tasks', {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: {
            course_offering_id: offeringId,
            group_id: linkedGroupId,
            task_type: taskType,
            title: title.trim(),
            instructions: instructions.trim() || null,
            max_score: maxScore !== '' ? Number(maxScore) : null,
            weight_percentage: weightPct !== '' ? Number(weightPct) : null,
            due_at: new Date(dueAt).toISOString(),
            late_submission_allowed: lateAllowed,
            late_cutoff_at: lateAllowed && lateCutoffAt ? new Date(lateCutoffAt).toISOString() : null,
            status: taskStatus,
          },
        });
        setSuccess(
          taskStatus === 'published'
            ? `Published ${taskType.replace(/_/g, ' ')} "${title.trim()}" and synced deadline to academic calendar.`
            : `Saved "${title.trim()}" as ${taskStatus}.`,
        );
      }

      setModalOpen(false);
      setEditingTask(null);
      await load();
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) {
        const firstField = Object.values(err.fields)[0]?.[0];
        setModalError(firstField ?? err.message);
      } else {
        setModalError(err instanceof ApiClientError ? err.message : 'Could not save assessment.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusToggle = async (task: AcademicTaskRow, nextStatus: 'published' | 'closed') => {
    if (!token || !activeUniversityId) return;
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/teacher/tasks/${task.id}`, {
        method: 'PATCH',
        token,
        universityId: activeUniversityId,
        body: { status: nextStatus },
      });
      setSuccess(
        nextStatus === 'published'
          ? `Published "${task.title}" and synced to student calendars.`
          : `Closed submissions for "${task.title}".`,
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed.');
    }
  };

  const openSubmissions = async (task: AcademicTaskRow) => {
    if (!token || !activeUniversityId) return;
    setSubModalTask(task);
    setLoadingSubs(true);
    setSubError(null);
    setSubSuccess(null);
    setSubTab('all');
    setSubSearch('');
    setSubmissions([]);
    try {
      const res = await apiRequest<{ submissions: SubmissionItem[] }>(
        `/teacher/tasks/${task.id}/submissions`,
        { token, universityId: activeUniversityId },
      );
      setSubmissions(res.data.submissions);
      const inputs: Record<string, { score: string; feedback: string; status: 'graded' | 'returned' }> = {};
      for (const s of res.data.submissions) {
        inputs[s.id] = {
          score: s.score ?? '',
          feedback: s.feedback ?? '',
          status: s.status === 'returned' ? 'returned' : 'graded',
        };
      }
      setGradeInputs(inputs);
    } catch (err) {
      setSubError(err instanceof ApiClientError ? err.message : 'Unable to load submissions.');
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleGrade = async (subId: string) => {
    if (!token || !activeUniversityId || !subModalTask) return;
    const input = gradeInputs[subId];
    if (!input || input.score === '') {
      setSubError('Enter a numeric score before saving.');
      return;
    }

    const numericScore = Number(input.score);
    const maxAllowed = subModalTask.max_score ? Number(subModalTask.max_score) : 1000;
    if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > maxAllowed) {
      setSubError(`Score must be between 0 and ${maxAllowed}.`);
      return;
    }

    setGradingId(subId);
    setSubError(null);
    setSubSuccess(null);
    try {
      await apiRequest(`/teacher/submissions/${subId}/grade`, {
        method: 'PATCH',
        token,
        universityId: activeUniversityId,
        body: {
          score: numericScore,
          feedback: input.feedback.trim() || null,
          status: input.status,
        },
      });
      setSubSuccess('Grade saved and recorded in the audit log.');
      // Refresh submissions quietly without clearing modal feedback
      const res = await apiRequest<{ submissions: SubmissionItem[] }>(
        `/teacher/tasks/${subModalTask.id}/submissions`,
        { token, universityId: activeUniversityId },
      );
      setSubmissions(res.data.submissions);
      await load();
    } catch (err) {
      setSubError(err instanceof ApiClientError ? err.message : 'Grading failed.');
    } finally {
      setGradingId(null);
    }
  };

  const handleDeleteTask = async () => {
    if (!token || !activeUniversityId || !deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/teacher/tasks/${deleteTarget.id}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setDeleteTarget(null);
      setSuccess('Academic assessment deleted and removed from student calendars.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PortalShell portal="teacher">
      <div className="space-y-5">
        <PageHeader
          title="Assignments, Quizzes, Presentations & Grading"
          subtitle="Create graded tasks, configure weights and late-submission policies, sync deadlines to student calendars, and evaluate submissions."
          actions={
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              New Assessment
            </Button>
          }
        />

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {/* KPI Rail */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-[var(--uc-border)] bg-[var(--uc-border)] lg:grid-cols-4 shadow-[var(--uc-shadow-sm)]">
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Total assessments</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight">
              {metrics.total}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Published</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
              {metrics.published}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Pending grading</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-[var(--uc-brand)]">
              {metrics.pendingGrading}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Graded coverage</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight">
              {metrics.gradingPct}%
            </p>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <Card className="flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All'],
                ['published', 'Published'],
                ['draft', 'Draft'],
                ['closed', 'Closed'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  statusFilter === k
                    ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                    : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assessments..."
                className="h-9 rounded-full pl-8 text-xs"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-full sm:w-40 text-xs"
            >
              <option value="">All types</option>
              {TASK_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
            {offerings.length > 1 ? (
              <Select
                value={offeringFilter}
                onChange={(e) => setOfferingFilter(e.target.value)}
                className="h-9 rounded-full sm:w-44 text-xs"
              >
                <option value="">All sections</option>
                {offerings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.course?.code} ({o.section_code ?? 'Main'})
                  </option>
                ))}
              </Select>
            ) : null}
          </div>
        </Card>

        {/* Assessment Cards */}
        {loading ? (
          <Card className="p-5">
            <LoadingRows rows={4} />
          </Card>
        ) : filteredTasks.length === 0 ? (
          <Card className="p-10 text-center">
            <ClipboardCheck className="mx-auto mb-2.5 h-7 w-7 text-[var(--uc-text-muted)]" />
            <p className="text-sm font-semibold text-[var(--uc-text)]">
              {tasks.length === 0 ? 'No assessments created yet' : 'No assessments match your filters'}
            </p>
            <p className="mt-1 text-xs text-[var(--uc-text-muted)]">
              {tasks.length === 0
                ? 'Publish an assignment, quiz, presentation, or lab report to sync deadlines to student calendars.'
                : 'Try adjusting your status, course, or search filter.'}
            </p>
            {tasks.length === 0 ? (
              <div className="mt-4">
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="h-3.5 w-3.5" />
                  New Assessment
                </Button>
              </div>
            ) : null}
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const isPastDue = new Date(task.due_at).getTime() < Date.now();
              const gradedPct =
                task.submissions_count > 0
                  ? Math.round((task.graded_submissions_count / task.submissions_count) * 100)
                  : 0;
              const pendingCount = Math.max(0, task.submissions_count - task.graded_submissions_count);

              return (
                <Card key={task.id} className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      {/* Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="brand" className="capitalize">
                          {task.task_type.replace(/_/g, ' ')}
                        </Badge>
                        {task.course_offering?.course ? (
                          <Badge tone="info" className="font-mono-meta">
                            {task.course_offering.course.code}
                            {task.course_offering.section_code
                              ? ` · ${task.course_offering.section_code}`
                              : ''}
                          </Badge>
                        ) : null}
                        <Badge
                          tone={
                            task.status === 'published'
                              ? 'success'
                              : task.status === 'closed'
                                ? 'neutral'
                                : 'warning'
                          }
                          className="capitalize"
                        >
                          {task.status}
                        </Badge>
                        {isPastDue && task.status === 'published' ? (
                          <Badge tone="danger">Past deadline</Badge>
                        ) : null}
                        {task.late_submission_allowed ? (
                          <Badge tone="neutral">Late allowed</Badge>
                        ) : null}
                      </div>

                      {/* Title & Instructions */}
                      <div>
                        <h2 className="text-[15px] font-semibold text-[var(--uc-text)]">
                          {task.title}
                        </h2>
                        {task.instructions ? (
                          <p className="mt-1 line-clamp-2 whitespace-pre-line text-[13px] leading-relaxed text-[var(--uc-text-secondary)]">
                            {task.instructions}
                          </p>
                        ) : null}
                      </div>

                      {/* Metadata Row */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--uc-text-muted)]">
                        <span className="inline-flex items-center gap-1 font-mono-meta text-[11.5px] font-medium text-[var(--uc-brand)]">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Due {formatTimestamp(task.due_at, tz)}
                        </span>
                        {task.max_score ? (
                          <span className="font-mono-meta text-[11.5px]">
                            Max: <strong className="text-[var(--uc-text)]">{task.max_score}</strong> pts
                          </span>
                        ) : null}
                        {task.weight_percentage ? (
                          <span className="inline-flex items-center gap-0.5 font-mono-meta text-[11.5px]">
                            <Percent className="h-3 w-3" />
                            Weight: {task.weight_percentage}%
                          </span>
                        ) : null}
                      </div>

                      {/* Grading Progress Bar */}
                      <div className="max-w-md pt-0.5">
                        <div className="mb-1 flex items-center justify-between text-[11.5px] text-[var(--uc-text-muted)]">
                          <span>
                            Submissions:{' '}
                            <strong className="font-mono-meta text-[var(--uc-text)]">
                              {task.submissions_count}
                            </strong>
                            {' · '}Graded:{' '}
                            <strong className="font-mono-meta text-emerald-600 dark:text-emerald-400">
                              {task.graded_submissions_count}
                            </strong>
                            {pendingCount > 0 ? (
                              <span className="ml-1.5 text-[var(--uc-brand)]">
                                ({pendingCount} pending)
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono-meta text-[11px]">{gradedPct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--uc-surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${gradedPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void openSubmissions(task)}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Grade ({task.submissions_count})
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => openEditModal(task)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      {task.status === 'published' ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleQuickStatusToggle(task, 'closed')}
                          title="Close submissions"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Close
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleQuickStatusToggle(task, 'published')}
                          title="Publish assessment"
                        >
                          Publish
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(task)}
                        title="Delete assessment"
                        aria-label="Delete assessment"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* ================================================================
          CREATE / EDIT ASSESSMENT MODAL
          ================================================================ */}
      <Modal
        open={modalOpen}
        title={editingTask ? 'Edit Assessment' : 'Create Assignment / Quiz / Presentation'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          {modalError ? <ErrorBanner message={modalError} /> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Course Offering
              </label>
              <Select
                required
                disabled={Boolean(editingTask)}
                value={offeringId}
                onChange={(e) => setOfferingId(e.target.value)}
              >
                {offerings.length === 0 ? (
                  <option value="">No assigned courses</option>
                ) : (
                  offerings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.course?.code} ({o.section_code ?? 'Main'}) — {o.course?.title}
                    </option>
                  ))
                )}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Assessment Type
              </label>
              <Select value={taskType} onChange={(e) => setTaskType(e.target.value)}>
                {TASK_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Title
            </label>
            <Input
              required
              minLength={3}
              maxLength={240}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Assignment 2: Normalization & SQL Indexing"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Max Score
              </label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="1000"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                placeholder="20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Weight % (optional)
              </label>
              <Input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={weightPct}
                onChange={(e) => setWeightPct(e.target.value)}
                placeholder="10"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Status
              </label>
              <Select
                value={taskStatus}
                onChange={(e) => setTaskStatus(e.target.value as 'draft' | 'published' | 'closed')}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="closed">Closed</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Deadline
              </label>
              <Input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
                Late Cutoff (if late allowed)
              </label>
              <Input
                type="datetime-local"
                disabled={!lateAllowed}
                value={lateCutoffAt}
                onChange={(e) => setLateCutoffAt(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--uc-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={lateAllowed}
              onChange={(e) => setLateAllowed(e.target.checked)}
              className="h-4 w-4 accent-[var(--uc-brand)]"
            />
            <span>Allow late submissions after deadline (flagged as Late)</span>
          </label>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--uc-text-secondary)]">
              Instructions / Rubric
            </label>
            <Textarea
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Include problem statement, formatting requirements, or grading rubric..."
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--uc-border)] pt-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || offerings.length === 0}>
              {saving
                ? editingTask
                  ? 'Saving...'
                  : 'Publishing...'
                : editingTask
                  ? 'Save Changes'
                  : taskStatus === 'published'
                    ? 'Publish Assessment'
                    : 'Save Draft'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ================================================================
          SUBMISSIONS & GRADING MODAL
          ================================================================ */}
      <Modal
        open={subModalTask !== null}
        title={subModalTask ? `Submissions & Grading — ${subModalTask.title}` : 'Submissions'}
        onClose={() => setSubModalTask(null)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          {subError ? <ErrorBanner message={subError} /> : null}
          {subSuccess ? <SuccessBanner message={subSuccess} /> : null}

          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', `All (${submissions.length})`],
                  [
                    'ungraded',
                    `Ungraded (${submissions.filter((s) => s.status !== 'graded' && s.status !== 'returned').length})`,
                  ],
                  [
                    'graded',
                    `Graded (${submissions.filter((s) => s.status === 'graded' || s.status === 'returned').length})`,
                  ],
                  ['late', `Late (${submissions.filter((s) => s.is_late).length})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSubTab(k)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    subTab === k
                      ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                      : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative sm:w-52">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
              <Input
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                placeholder="Search student or ID..."
                className="h-8 rounded-full pl-8 text-xs"
              />
            </div>
          </div>

          {loadingSubs ? (
            <LoadingRows rows={3} />
          ) : filteredSubmissions.length === 0 ? (
            <div className="rounded-2xl bg-[var(--uc-surface-subtle)]/60 p-8 text-center text-xs text-[var(--uc-text-muted)]">
              <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-[var(--uc-text-muted)]" />
              {submissions.length === 0
                ? 'No student submissions received yet.'
                : 'No submissions match this filter.'}
            </div>
          ) : (
            <div className="max-h-[58vh] space-y-3 overflow-y-auto pr-1">
              {filteredSubmissions.map((sub) => {
                const draft = gradeInputs[sub.id] ?? {
                  score: sub.score ?? '',
                  feedback: sub.feedback ?? '',
                  status: sub.status === 'returned' ? 'returned' : 'graded',
                };
                const isSavingThis = gradingId === sub.id;

                return (
                  <Card key={sub.id} className="p-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-semibold text-[var(--uc-text)]">
                          {sub.student.name ?? 'Student'}{' '}
                          {sub.student.student_id ? (
                            <span className="font-mono-meta text-xs font-medium text-[var(--uc-brand)]">
                              ({sub.student.student_id})
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--uc-text-muted)]">
                          <span className="inline-flex items-center gap-1 font-mono-meta">
                            <Clock className="h-3 w-3" />
                            Submitted {formatTimestamp(sub.submitted_at, tz)}
                          </span>
                          <span>· Attempt #{sub.attempt_number}</span>
                          {sub.graded_at ? (
                            <span>· Graded {formatTimestamp(sub.graded_at, tz)}</span>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        {sub.is_late ? <Badge tone="warning">Late</Badge> : null}
                        <Badge
                          tone={
                            sub.status === 'graded' || sub.status === 'returned'
                              ? 'success'
                              : 'info'
                          }
                          className="capitalize"
                        >
                          {sub.status}
                        </Badge>
                      </div>
                    </div>

                    {sub.submission_text ? (
                      <div className="mt-2.5 whitespace-pre-wrap rounded-2xl bg-[var(--uc-surface-subtle)] p-3 text-[12.5px] leading-relaxed text-[var(--uc-text-secondary)]">
                        {sub.submission_text}
                      </div>
                    ) : null}

                    {sub.files && sub.files.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {sub.files.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              if (!token || !activeUniversityId) return;
                              void downloadProtectedFile(
                                `/submissions/${sub.id}/files/${f.file_object_id}`,
                                f.original_name ?? 'submission-file',
                                { token, universityId: activeUniversityId },
                              ).catch(() => setSubError('Unable to download student submission file.'));
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--uc-text)] hover:border-[var(--uc-brand)] cursor-pointer"
                          >
                            <FileText className="h-3 w-3 text-[var(--uc-brand)]" />
                            <span className="max-w-[180px] truncate">
                              {f.original_name ?? 'Submitted file'}
                            </span>
                            <Download className="h-3 w-3 text-[var(--uc-text-muted)]" />
                          </button>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-3 grid gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <Input
                          type="number"
                          step="0.5"
                          min="0"
                          max={subModalTask?.max_score ?? '1000'}
                          placeholder={`Score / ${subModalTask?.max_score ?? 100}`}
                          value={draft.score}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, score: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <Input
                          placeholder="Feedback for student..."
                          value={draft.feedback}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, feedback: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Select
                          value={draft.status}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: {
                                ...draft,
                                status: e.target.value as 'graded' | 'returned',
                              },
                            }))
                          }
                        >
                          <option value="graded">Graded</option>
                          <option value="returned">Returned</option>
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <Button
                          size="sm"
                          disabled={isSavingThis}
                          onClick={() => void handleGrade(sub.id)}
                          className="h-9 w-full"
                        >
                          {isSavingThis ? 'Saving...' : 'Save'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        description="Deleting this assessment removes it from students' calendars and archives the task record."
        confirmLabel="Delete Assessment"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteTask()}
      />
    </PortalShell>
  );
}
