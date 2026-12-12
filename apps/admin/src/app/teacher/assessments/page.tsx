'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ClipboardCheck, Plus, Trash2 } from 'lucide-react';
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
  Select,
  SuccessBanner,
  Textarea,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError, formatTimestamp } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface AcademicTaskRow {
  id: string;
  task_type: string;
  title: string;
  instructions: string | null;
  max_score: string | null;
  due_at: string;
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
  student: {
    name: string | null;
    email: string | null;
    student_id: string | null;
  };
}

export default function TeacherAssessmentsPage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [tasks, setTasks] = useState<AcademicTaskRow[]>([]);
  const [offerings, setOfferings] = useState<CourseOfferingOption[]>([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create Task Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [offeringId, setOfferingId] = useState('');
  const [taskType, setTaskType] = useState('assignment');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [maxScore, setMaxScore] = useState('20');
  const [dueAt, setDueAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Submissions & Grading Modal
  const [subModalTask, setSubModalTask] = useState<AcademicTaskRow | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [gradeInputs, setGradeInputs] = useState<
    Record<string, { score: string; feedback: string }>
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
      const qs = typeFilter ? `?task_type=${encodeURIComponent(typeFilter)}` : '';
      const [taskRes, offerRes] = await Promise.all([
        apiRequest<AcademicTaskRow[]>(`/teacher/tasks${qs}`, opts),
        apiRequest<CourseOfferingOption[]>('/teacher/courses', opts),
      ]);
      setTasks(taskRes.data);
      setOfferings(offerRes.data);
      if (!offeringId && offerRes.data[0]) setOfferingId(offerRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load assessments.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, typeFilter, offeringId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest('/teacher/tasks', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          course_offering_id: offeringId,
          task_type: taskType,
          title: title.trim(),
          instructions: instructions.trim() || null,
          max_score: maxScore ? Number(maxScore) : null,
          due_at: new Date(dueAt).toISOString(),
          status: 'published',
        },
      });
      setCreateOpen(false);
      setTitle('');
      setInstructions('');
      setDueAt('');
      setSuccess(`Published ${taskType} "${title}" and synced deadline to academic calendar.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not create assessment.');
    } finally {
      setSaving(false);
    }
  };

  const openSubmissions = async (task: AcademicTaskRow) => {
    if (!token || !activeUniversityId) return;
    setSubModalTask(task);
    setLoadingSubs(true);
    setSubmissions([]);
    try {
      const res = await apiRequest<{ submissions: SubmissionItem[] }>(
        `/teacher/tasks/${task.id}/submissions`,
        { token, universityId: activeUniversityId },
      );
      setSubmissions(res.data.submissions);
      const inputs: Record<string, { score: string; feedback: string }> = {};
      for (const s of res.data.submissions) {
        inputs[s.id] = { score: s.score ?? '', feedback: s.feedback ?? '' };
      }
      setGradeInputs(inputs);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load submissions.');
      setSubModalTask(null);
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleGrade = async (subId: string) => {
    if (!token || !activeUniversityId || !subModalTask) return;
    const input = gradeInputs[subId];
    if (!input || input.score === '') return;
    setError(null);
    try {
      await apiRequest(`/teacher/submissions/${subId}/grade`, {
        method: 'PATCH',
        token,
        universityId: activeUniversityId,
        body: {
          score: Number(input.score),
          feedback: input.feedback.trim() || null,
          status: 'graded',
        },
      });
      setSuccess('Submission graded and logged in audit trail.');
      await openSubmissions(subModalTask);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Grading failed.');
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
      setSuccess('Academic task deleted.');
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Assignments, Quizzes, Presentations & Grading
            </h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Create graded tasks with deadlines synced to student calendars and evaluate
              submissions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-44"
            >
              <option value="">All Types</option>
              <option value="assignment">Assignments</option>
              <option value="quiz">Quizzes</option>
              <option value="presentation">Presentations</option>
              <option value="lab_report">Lab Reports</option>
              <option value="project">Projects</option>
            </Select>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Assessment
            </Button>
          </div>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={4} />
        ) : tasks.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--uc-text-muted)]">
            No assessments created yet.
          </Card>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => (
              <Card key={task.id} className="p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="brand" className="capitalize">
                        {task.task_type.replace(/_/g, ' ')}
                      </Badge>
                      {task.course_offering?.course ? (
                        <Badge tone="info">{task.course_offering.course.code}</Badge>
                      ) : null}
                      <Badge tone={task.status === 'published' ? 'success' : 'neutral'}>
                        {task.status}
                      </Badge>
                    </div>
                    <h2 className="text-sm font-semibold">{task.title}</h2>
                    <p className="text-xs text-[var(--uc-text-muted)]">
                      Deadline: {formatTimestamp(task.due_at)}
                      {task.max_score ? ` · Max Score: ${task.max_score}` : ''} · Submissions:{' '}
                      <strong>{task.submissions_count}</strong> ({task.graded_submissions_count}{' '}
                      graded)
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void openSubmissions(task)}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Submissions ({task.submissions_count})
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(task)}>
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Create Assessment Modal */}
      <Modal
        open={createOpen}
        title="Create Assignment / Quiz / Presentation"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Course Offering</label>
              <Select required value={offeringId} onChange={(e) => setOfferingId(e.target.value)}>
                {offerings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.course?.code} ({o.section_code ?? 'Main'})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Assessment Type</label>
              <Select value={taskType} onChange={(e) => setTaskType(e.target.value)}>
                <option value="assignment">Assignment</option>
                <option value="quiz">Quiz</option>
                <option value="presentation">Presentation</option>
                <option value="lab_report">Lab Report</option>
                <option value="project">Project</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Title</label>
            <Input required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Deadline</label>
              <Input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Max Score</label>
              <Input
                type="number"
                step="0.5"
                min="0"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Instructions</label>
            <Textarea
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Publishing...' : 'Publish Assessment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Submissions & Grading Modal */}
      <Modal
        open={subModalTask !== null}
        title={subModalTask ? `Submissions: ${subModalTask.title}` : 'Submissions'}
        onClose={() => setSubModalTask(null)}
        maxWidth="max-w-3xl"
      >
        {loadingSubs ? (
          <LoadingRows rows={3} />
        ) : submissions.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--uc-text-muted)]">
            No student submissions received yet.
          </p>
        ) : (
          <div className="space-y-3">
            {submissions.map((sub) => {
              const draft = gradeInputs[sub.id] ?? { score: '', feedback: '' };
              return (
                <Card key={sub.id} className="p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {sub.student.name} ({sub.student.student_id ?? sub.student.email})
                      </p>
                      <p className="text-[11px] text-[var(--uc-text-muted)]">
                        Submitted: {formatTimestamp(sub.submitted_at)} · Attempt #
                        {sub.attempt_number}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {sub.is_late ? <Badge tone="warning">Late</Badge> : null}
                      <Badge tone={sub.status === 'graded' ? 'success' : 'info'}>
                        {sub.status}
                      </Badge>
                    </div>
                  </div>

                  {sub.submission_text ? (
                    <p className="mt-2 rounded-lg bg-[var(--uc-surface-subtle)] p-2.5 text-[var(--uc-text-secondary)]">
                      {sub.submission_text}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder={`Score (max ${subModalTask?.max_score ?? 100})`}
                      value={draft.score}
                      onChange={(e) =>
                        setGradeInputs((prev) => ({
                          ...prev,
                          [sub.id]: { ...draft, score: e.target.value },
                        }))
                      }
                      className="sm:w-36"
                    />
                    <Input
                      placeholder="Feedback for student..."
                      value={draft.feedback}
                      onChange={(e) =>
                        setGradeInputs((prev) => ({
                          ...prev,
                          [sub.id]: { ...draft, feedback: e.target.value },
                        }))
                      }
                      className="flex-1"
                    />
                    <Button size="sm" onClick={() => void handleGrade(sub.id)}>
                      Save Grade
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete "${deleteTarget?.title}"?`}
        description="Deleting this assessment removes it from students' calendars and archives the task record."
        confirmLabel="Delete Assessment"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteTask()}
      />
    </PortalShell>
  );
}
