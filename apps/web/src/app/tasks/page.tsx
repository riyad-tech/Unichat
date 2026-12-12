'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Paperclip,
  Percent,
  Search,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { CountdownBadge } from '@/components/ui/CountdownBadge';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  Textarea,
  cn,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError, downloadProtectedFile } from '@/lib/api/client';
import { formatUtcTimestamp } from '@/lib/time/format';
import { useApp } from '@/providers/AppProviders';

interface SubmissionFileItem {
  id: string;
  file_object_id: string;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

interface StudentSubmissionItem {
  id: string;
  attempt_number: number;
  submission_text: string | null;
  status: string;
  is_late: boolean;
  submitted_at: string | null;
  score: string | null;
  feedback: string | null;
  graded_at: string | null;
  graded_by: string | null;
  files: SubmissionFileItem[];
}

interface StudentTaskItem {
  id: string;
  course_offering_id: string;
  task_type: string;
  title: string;
  instructions: string | null;
  max_score: string | null;
  weight_percentage: string | null;
  published_at: string | null;
  due_at: string | null;
  late_submission_allowed: boolean;
  late_cutoff_at: string | null;
  status: string;
  student_status: 'pending' | 'submitted' | 'graded';
  is_overdue: boolean;
  can_submit: boolean;
  course_offering: {
    id: string | null;
    section_code: string | null;
    course: { id: string; code: string; title: string } | null;
    teacher_name: string | null;
  };
  latest_submission: StudentSubmissionItem | null;
  attempts_count: number;
  submissions: StudentSubmissionItem[];
}

interface StudentTasksResponse {
  summary: {
    total: number;
    pending: number;
    submitted: number;
    graded: number;
    overdue: number;
  };
  tasks: StudentTaskItem[];
}

const TASK_TYPES = [
  { value: '', label: 'All types' },
  { value: 'assignment', label: 'Assignment' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'presentation', label: 'Presentation' },
  { value: 'lab_report', label: 'Lab Report' },
  { value: 'project', label: 'Project' },
] as const;

function formatBytes(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function StudentTasksPage() {
  const { token, user, activeUniversityId, t } = useApp();
  const tz = user?.preferred_timezone ?? 'Asia/Dhaka';

  const [data, setData] = useState<StudentTasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [statusTab, setStatusTab] = useState<'all' | 'pending' | 'submitted' | 'graded' | 'overdue'>('all');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');

  // Submit / Details Modal
  const [activeTask, setActiveTask] = useState<StudentTaskItem | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<StudentTasksResponse>('/tasks', {
        token,
        universityId: activeUniversityId,
      });
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load your assignments & quizzes.',
      );
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const filteredTasks = useMemo(() => {
    const list = data?.tasks ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((task) => {
      if (statusTab === 'pending' && task.student_status !== 'pending') return false;
      if (statusTab === 'submitted' && task.student_status !== 'submitted') return false;
      if (statusTab === 'graded' && task.student_status !== 'graded') return false;
      if (statusTab === 'overdue' && !task.is_overdue) return false;
      if (typeFilter && task.task_type !== typeFilter) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        (task.instructions ?? '').toLowerCase().includes(q) ||
        (task.course_offering.course?.code ?? '').toLowerCase().includes(q) ||
        (task.course_offering.course?.title ?? '').toLowerCase().includes(q) ||
        (task.course_offering.teacher_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, statusTab, typeFilter, search]);

  const openSubmitModal = (task: StudentTaskItem) => {
    setActiveTask(task);
    setSubmissionText(task.latest_submission?.submission_text ?? '');
    setFiles([]);
    setModalError(null);
  };

  const handleSubmitWork = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !activeTask) return;

    if (!submissionText.trim() && files.length === 0) {
      setModalError('Enter your answer/notes or attach at least one file to submit.');
      return;
    }

    setSubmitting(true);
    setModalError(null);
    setSuccessMsg(null);

    try {
      if (files.length > 0) {
        const formData = new FormData();
        if (submissionText.trim()) {
          formData.append('submission_text', submissionText.trim());
        }
        files.forEach((f) => formData.append('files[]', f));
        await apiRequest(`/tasks/${activeTask.id}/submit`, {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: formData,
        });
      } else {
        await apiRequest(`/tasks/${activeTask.id}/submit`, {
          method: 'POST',
          token,
          universityId: activeUniversityId,
          body: { submission_text: submissionText.trim() },
        });
      }

      setSuccessMsg(`Submitted "${activeTask.title}" successfully! Your teacher can now review and grade it.`);
      setActiveTask(null);
      setSubmissionText('');
      setFiles([]);
      await loadTasks();
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) {
        const firstField = Object.values(err.fields)[0]?.[0];
        setModalError(firstField ?? err.message);
      } else {
        setModalError(err instanceof ApiClientError ? err.message : 'Submission failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSubmissionFile = async (submissionId: string, file: SubmissionFileItem) => {
    if (!token || !activeUniversityId) return;
    try {
      await downloadProtectedFile(
        `/submissions/${submissionId}/files/${file.file_object_id}`,
        file.original_name ?? 'submission-file',
        { token, universityId: activeUniversityId },
      );
    } catch {
      setError('Unable to download submitted file.');
    }
  };

  const summary = data?.summary ?? { total: 0, pending: 0, submitted: 0, graded: 0, overdue: 0 };

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title={t.nav.tasks}
          subtitle="View published assignments, quizzes, presentations, and lab reports for your enrolled courses, submit your work, and inspect grades & feedback."
        />

        {error ? (
          <ErrorBanner message={error} onRetry={() => void loadTasks()} retryLabel={t.common.retry} />
        ) : null}

        {successMsg ? (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        ) : null}

        {/* KPI Rail */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-[var(--uc-border)] bg-[var(--uc-border)] shadow-[var(--uc-shadow-sm)] lg:grid-cols-4">
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Total assigned</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight">
              {summary.total}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">To do</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-[var(--uc-brand)]">
              {summary.pending}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Submitted</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-sky-600 dark:text-sky-400">
              {summary.submitted}
            </p>
          </div>
          <div className="bg-[var(--uc-surface)] p-4">
            <p className="text-[12px] text-[var(--uc-text-muted)]">Graded</p>
            <p className="mt-1.5 font-mono-meta text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
              {summary.graded}
            </p>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <Card className="flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `All (${summary.total})`],
                ['pending', `To Do (${summary.pending})`],
                ['submitted', `Submitted (${summary.submitted})`],
                ['graded', `Graded (${summary.graded})`],
                ['overdue', `Overdue (${summary.overdue})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusTab(k)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  statusTab === k
                    ? 'bg-[var(--uc-ink-solid)] text-[var(--uc-ink-solid-text)]'
                    : 'bg-[var(--uc-surface-subtle)] text-[var(--uc-text-secondary)] hover:text-[var(--uc-text)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--uc-text-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search course or task..."
                className="h-9 rounded-full pl-8 text-xs"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-full sm:w-40 text-xs"
            >
              {TASK_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        {/* Task List */}
        {loading ? (
          <Card className="p-5">
            <LoadingSkeleton rows={4} />
          </Card>
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" />}
            title={
              summary.total === 0
                ? 'No assignments or quizzes yet'
                : 'No tasks match your filter'
            }
            description={
              summary.total === 0
                ? 'When your teachers publish assignments, quizzes, lab reports, or presentations for your enrolled courses, they will appear here automatically.'
                : 'Try switching tabs or clearing the search query.'
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const latest = task.latest_submission;
              const isGraded = task.student_status === 'graded';
              const isSubmitted = task.student_status === 'submitted';
              const scorePct =
                latest?.score && task.max_score && Number(task.max_score) > 0
                  ? Math.round((Number(latest.score) / Number(task.max_score)) * 100)
                  : null;

              return (
                <Card key={task.id} className="p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      {/* Meta Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="brand" className="capitalize">
                          {task.task_type.replace(/_/g, ' ')}
                        </Badge>
                        {task.course_offering.course ? (
                          <Badge tone="info" className="font-mono-meta">
                            {task.course_offering.course.code}
                            {task.course_offering.section_code
                              ? ` · ${task.course_offering.section_code}`
                              : ''}
                          </Badge>
                        ) : null}
                        {isGraded ? (
                          <Badge tone="success">
                            <Award className="h-3 w-3" />
                            Graded
                          </Badge>
                        ) : isSubmitted ? (
                          <Badge tone={latest?.is_late ? 'warning' : 'info'}>
                            {latest?.is_late ? 'Submitted (Late)' : 'Submitted'}
                          </Badge>
                        ) : task.is_overdue ? (
                          <Badge tone="danger">Overdue</Badge>
                        ) : (
                          <Badge tone="neutral">To Do</Badge>
                        )}
                        {task.status === 'closed' ? (
                          <Badge tone="neutral">Closed</Badge>
                        ) : null}
                        {task.due_at ? (
                          <CountdownBadge
                            deadlineAtUtc={task.due_at}
                            isCompleted={isSubmitted || isGraded}
                            displayTimezone={tz}
                            compact
                          />
                        ) : null}
                      </div>

                      {/* Title & Instructions */}
                      <div>
                        <h2 className="text-[15px] font-semibold text-[var(--uc-text)]">
                          {task.title}
                        </h2>
                        {task.instructions ? (
                          <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[var(--uc-text-secondary)]">
                            {task.instructions}
                          </p>
                        ) : null}
                      </div>

                      {/* Course & Deadline Meta */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--uc-text-muted)]">
                        {task.course_offering.teacher_name ? (
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="h-3.5 w-3.5" />
                            {task.course_offering.teacher_name}
                          </span>
                        ) : null}
                        {task.due_at ? (
                          <span className="inline-flex items-center gap-1 font-mono-meta text-[11.5px] text-[var(--uc-brand)]">
                            <CalendarClock className="h-3.5 w-3.5" />
                            Due {formatUtcTimestamp(task.due_at, tz)}
                          </span>
                        ) : null}
                        {task.max_score ? (
                          <span className="font-mono-meta text-[11.5px]">
                            Max: <strong className="text-[var(--uc-text)]">{task.max_score}</strong> pts
                          </span>
                        ) : null}
                        {task.weight_percentage ? (
                          <span className="inline-flex items-center gap-0.5 font-mono-meta text-[11.5px]">
                            <Percent className="h-3 w-3" />
                            {task.weight_percentage}%
                          </span>
                        ) : null}
                      </div>

                      {/* Graded Result & Feedback Box */}
                      {isGraded && latest ? (
                        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-3.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-200">
                              <Award className="h-4 w-4" />
                              Score:{' '}
                              <span className="font-mono-meta text-sm">
                                {latest.score ?? '—'}
                                {task.max_score ? ` / ${task.max_score}` : ''}
                              </span>
                              {scorePct !== null ? (
                                <span className="font-mono-meta text-[11px] opacity-80">
                                  ({scorePct}%)
                                </span>
                              ) : null}
                            </span>
                            {latest.graded_at ? (
                              <span className="font-mono-meta text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                                Graded {formatUtcTimestamp(latest.graded_at, tz)}
                              </span>
                            ) : null}
                          </div>
                          {latest.feedback ? (
                            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--uc-text)]">
                              <strong>Teacher feedback:</strong> {latest.feedback}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Latest Submission Summary */}
                      {latest ? (
                        <div className="rounded-2xl bg-[var(--uc-surface-subtle)]/75 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--uc-text-muted)]">
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--uc-text-secondary)]">
                              <Clock className="h-3 w-3" />
                              Attempt #{latest.attempt_number} submitted{' '}
                              {latest.submitted_at ? formatUtcTimestamp(latest.submitted_at, tz) : ''}
                            </span>
                            {task.attempts_count > 1 ? (
                              <span>{task.attempts_count} total attempts</span>
                            ) : null}
                          </div>
                          {latest.submission_text ? (
                            <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap text-[12.5px] text-[var(--uc-text-secondary)]">
                              {latest.submission_text}
                            </p>
                          ) : null}
                          {latest.files.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {latest.files.map((file) => (
                                <button
                                  key={file.id}
                                  type="button"
                                  onClick={() => void handleDownloadSubmissionFile(latest.id, file)}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--uc-text)] hover:border-[var(--uc-brand)] cursor-pointer"
                                >
                                  <FileText className="h-3 w-3 text-[var(--uc-brand)]" />
                                  <span className="max-w-[160px] truncate">
                                    {file.original_name ?? 'File'}
                                  </span>
                                  <Download className="h-3 w-3 text-[var(--uc-text-muted)]" />
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* Action Column */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {task.can_submit ? (
                        <Button
                          variant={latest ? 'secondary' : 'primary'}
                          size="sm"
                          onClick={() => openSubmitModal(task)}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {latest ? 'Resubmit Work' : 'Submit Work'}
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openSubmitModal(task)}
                        >
                          View Details
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* ================================================================
          SUBMIT / VIEW TASK MODAL
          ================================================================ */}
      <Modal
        open={activeTask !== null}
        title={activeTask ? activeTask.title : 'Submit Assessment'}
        onClose={() => setActiveTask(null)}
        maxWidth="max-w-2xl"
      >
        {activeTask ? (
          <div className="space-y-4">
            {/* Task Details Summary */}
            <div className="rounded-2xl bg-[var(--uc-surface-subtle)] p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="brand" className="capitalize">
                  {activeTask.task_type.replace(/_/g, ' ')}
                </Badge>
                {activeTask.course_offering.course ? (
                  <Badge tone="info" className="font-mono-meta">
                    {activeTask.course_offering.course.code}
                    {activeTask.course_offering.section_code
                      ? ` · ${activeTask.course_offering.section_code}`
                      : ''}
                  </Badge>
                ) : null}
                {activeTask.max_score ? (
                  <Badge tone="neutral" className="font-mono-meta">
                    Max {activeTask.max_score} pts
                  </Badge>
                ) : null}
              </div>
              {activeTask.instructions ? (
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-[var(--uc-text)]">
                  {activeTask.instructions}
                </p>
              ) : (
                <p className="text-[var(--uc-text-muted)]">No additional instructions provided.</p>
              )}
              {activeTask.due_at ? (
                <p className="font-mono-meta text-[11px] text-[var(--uc-text-muted)]">
                  Deadline: {formatUtcTimestamp(activeTask.due_at, tz)}
                </p>
              ) : null}
            </div>

            {activeTask.can_submit ? (
              <form onSubmit={handleSubmitWork} className="space-y-4">
                {modalError ? <ErrorBanner message={modalError} /> : null}

                {activeTask.is_overdue && activeTask.late_submission_allowed ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      The deadline has passed. Your submission will be accepted and marked as{' '}
                      <strong>Late</strong>.
                    </span>
                  </div>
                ) : null}

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                    Your Answer / Submission Notes
                  </label>
                  <Textarea
                    rows={5}
                    value={submissionText}
                    onChange={(e) => setSubmissionText(e.target.value)}
                    placeholder="Write your answer, GitHub/Drive links, or presentation summary..."
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--uc-text-secondary)]">
                    Attach Files (optional, up to 5 files — PDF, DOCX, PPTX, Images, ZIP)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] px-3.5 text-xs font-medium text-[var(--uc-text)] hover:bg-[var(--uc-bg-subtle)]">
                      <Paperclip className="h-3.5 w-3.5" />
                      Choose files
                      <input
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip"
                        className="hidden"
                        onChange={(e) => {
                          const next = Array.from(e.target.files ?? []).slice(0, 5);
                          setFiles((prev) => [...prev, ...next].slice(0, 5));
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {files.map((f, idx) => (
                      <Badge key={`${f.name}-${idx}`} tone="brand">
                        <span className="max-w-[170px] truncate">{f.name}</span>
                        <span className="font-mono-meta text-[10px] opacity-80">
                          {formatBytes(f.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[var(--uc-border)] pt-3">
                  <Button variant="secondary" onClick={() => setActiveTask(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    <Send className="h-3.5 w-3.5" />
                    {submitting
                      ? 'Submitting...'
                      : activeTask.latest_submission
                        ? 'Submit New Attempt'
                        : 'Submit Work'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                Submissions are closed for this assessment.
              </div>
            )}

            {/* Submission History */}
            {activeTask.submissions.length > 0 ? (
              <div className="space-y-2 border-t border-[var(--uc-border)] pt-3">
                <p className="text-xs font-semibold text-[var(--uc-text-secondary)]">
                  Previous Attempts ({activeTask.submissions.length})
                </p>
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {activeTask.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-[var(--uc-border)] bg-[var(--uc-surface)] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">
                          Attempt #{sub.attempt_number} ·{' '}
                          {sub.submitted_at ? formatUtcTimestamp(sub.submitted_at, tz) : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {sub.score !== null ? (
                            <Badge tone="success" className="font-mono-meta">
                              {sub.score}
                              {activeTask.max_score ? ` / ${activeTask.max_score}` : ''}
                            </Badge>
                          ) : null}
                          <Badge tone={sub.is_late ? 'warning' : 'neutral'} className="capitalize">
                            {sub.status}
                          </Badge>
                        </div>
                      </div>
                      {sub.submission_text ? (
                        <p className="mt-1.5 whitespace-pre-wrap text-[var(--uc-text-secondary)]">
                          {sub.submission_text}
                        </p>
                      ) : null}
                      {sub.files.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {sub.files.map((file) => (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => void handleDownloadSubmissionFile(sub.id, file)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--uc-surface-subtle)] px-2.5 py-1 text-[11px] font-medium hover:text-[var(--uc-brand)] cursor-pointer"
                            >
                              <FileText className="h-3 w-3" />
                              <span className="max-w-[160px] truncate">{file.original_name}</span>
                              <Download className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}
