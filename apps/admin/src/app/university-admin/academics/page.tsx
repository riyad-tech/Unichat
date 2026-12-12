'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
  cn,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

type AcademicTab = 'departments' | 'programs' | 'semesters' | 'courses';

interface DepartmentRow {
  id: string;
  code: string;
  name: string;
  short_name: string | null;
  is_active: boolean;
}
interface ProgramRow {
  id: string;
  code: string;
  name: string;
  degree_level: string;
  duration_years: number;
  department?: { code: string; name: string } | null;
}
interface AcademicYearRow {
  id: string;
  code: string;
  name: string;
  is_current: boolean;
}
interface SemesterRow {
  id: string;
  code: string;
  name: string;
  starts_on: string;
  ends_on: string;
  is_current: boolean;
  academic_year?: { code: string; name: string } | null;
}
interface CourseRow {
  id: string;
  code: string;
  title: string;
  credits: number;
  department?: { code: string; name: string } | null;
}

export default function UniversityAdminAcademicsPage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [tab, setTab] = useState<AcademicTab>('departments');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [years, setYears] = useState<AcademicYearRow[]>([]);
  const [semesters, setSemesters] = useState<SemesterRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [deptId, setDeptId] = useState('');
  const [yearId, setYearId] = useState('');
  const [degreeLevel, setDegreeLevel] = useState('undergraduate');
  const [credits, setCredits] = useState('3');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    endpoint: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const opts = { token, universityId: activeUniversityId };
    try {
      const [deptRes, progRes, yearRes, semRes, courseRes] = await Promise.all([
        apiRequest<DepartmentRow[]>('/departments', opts),
        apiRequest<ProgramRow[]>('/programs', opts),
        apiRequest<AcademicYearRow[]>('/academic-years', opts),
        apiRequest<SemesterRow[]>('/semesters', opts),
        apiPaginatedRequest<CourseRow>('/courses?per_page=100', opts),
      ]);
      setDepartments(deptRes.data);
      setPrograms(progRes.data);
      setYears(yearRes.data);
      setSemesters(semRes.data);
      setCourses(courseRes.data);
      if (!deptId && deptRes.data[0]) setDeptId(deptRes.data[0].id);
      if (!yearId && yearRes.data[0]) setYearId(yearRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load academic structure.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, deptId, yearId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    const opts = { token, universityId: activeUniversityId, method: 'POST' as const };
    try {
      if (tab === 'departments') {
        await apiRequest('/departments', {
          ...opts,
          body: { code: code.trim(), name: name.trim(), short_name: code.trim() },
        });
      } else if (tab === 'programs') {
        await apiRequest('/programs', {
          ...opts,
          body: {
            department_id: deptId,
            code: code.trim(),
            name: name.trim(),
            degree_level: degreeLevel,
            duration_years: 4,
          },
        });
      } else if (tab === 'semesters') {
        await apiRequest('/semesters', {
          ...opts,
          body: {
            academic_year_id: yearId,
            code: code.trim(),
            name: name.trim(),
            starts_on: startsOn,
            ends_on: endsOn,
          },
        });
      } else {
        await apiRequest('/courses', {
          ...opts,
          body: {
            department_id: deptId,
            code: code.trim(),
            title: name.trim(),
            credits: Number(credits),
          },
        });
      }
      setCreateOpen(false);
      setCode('');
      setName('');
      setSuccess(`Created new ${tab.slice(0, -1)} successfully.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Creation failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !activeUniversityId || !deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(deleteTarget.endpoint, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setSuccess(`Archived ${deleteTarget.label}.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Academic Structure Management</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Configure departments, programs, semesters, and courses inside your university.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add {tab === 'semesters' ? 'Semester' : tab.slice(0, -1)}
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['departments', 'programs', 'semesters', 'courses'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'rounded-lg border px-3.5 py-1.5 text-xs font-semibold capitalize cursor-pointer',
                tab === key
                  ? 'border-[var(--uc-brand)] bg-[var(--uc-brand)] text-white'
                  : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)]',
              )}
            >
              {key}
            </button>
          ))}
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void loadAll()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Name / Title</th>
                    <th className="px-4 py-3 font-semibold">Details</th>
                    <th className="px-4 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {tab === 'departments'
                    ? departments.map((d) => (
                        <tr key={d.id}>
                          <td className="px-4 py-3 font-mono font-semibold">{d.code}</td>
                          <td className="px-4 py-3 font-medium">{d.name}</td>
                          <td className="px-4 py-3">
                            <Badge tone={d.is_active ? 'success' : 'neutral'}>
                              {d.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setDeleteTarget({
                                  endpoint: `/departments/${d.id}`,
                                  label: d.name,
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    : tab === 'programs'
                      ? programs.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3 font-mono font-semibold">{p.code}</td>
                            <td className="px-4 py-3 font-medium">{p.name}</td>
                            <td className="px-4 py-3 text-[var(--uc-text-secondary)]">
                              {p.department?.code} · {p.degree_level} ({p.duration_years}y)
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setDeleteTarget({
                                    endpoint: `/programs/${p.id}`,
                                    label: p.name,
                                  })
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                              </Button>
                            </td>
                          </tr>
                        ))
                      : tab === 'semesters'
                        ? semesters.map((s) => (
                            <tr key={s.id}>
                              <td className="px-4 py-3 font-mono font-semibold">{s.code}</td>
                              <td className="px-4 py-3 font-medium">
                                {s.name}{' '}
                                {s.is_current ? <Badge tone="success">Current</Badge> : null}
                              </td>
                              <td className="px-4 py-3 text-[var(--uc-text-secondary)]">
                                {s.academic_year?.name} · {s.starts_on} → {s.ends_on}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setDeleteTarget({
                                      endpoint: `/semesters/${s.id}`,
                                      label: s.name,
                                    })
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </td>
                            </tr>
                          ))
                        : courses.map((c) => (
                            <tr key={c.id}>
                              <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                              <td className="px-4 py-3 font-medium">{c.title}</td>
                              <td className="px-4 py-3 text-[var(--uc-text-secondary)]">
                                {c.department?.code} · {c.credits} credits
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setDeleteTarget({
                                      endpoint: `/courses/${c.id}`,
                                      label: `${c.code} ${c.title}`,
                                    })
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </td>
                            </tr>
                          ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <Modal
        open={createOpen}
        title={`Create ${tab.slice(0, -1)}`}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {tab === 'programs' || tab === 'courses' ? (
            <div>
              <label className="mb-1 block text-xs font-medium">Department</label>
              <Select required value={deptId} onChange={(e) => setDeptId(e.target.value)}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          {tab === 'semesters' ? (
            <div>
              <label className="mb-1 block text-xs font-medium">Academic Year</label>
              <Select required value={yearId} onChange={(e) => setYearId(e.target.value)}>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.code} — {y.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Code</label>
              <Input required value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                {tab === 'courses' ? 'Course Title' : 'Name'}
              </label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          </div>

          {tab === 'programs' ? (
            <div>
              <label className="mb-1 block text-xs font-medium">Degree Level</label>
              <Select value={degreeLevel} onChange={(e) => setDegreeLevel(e.target.value)}>
                <option value="undergraduate">Undergraduate</option>
                <option value="graduate">Graduate</option>
                <option value="diploma">Diploma</option>
                <option value="doctorate">Doctorate</option>
              </Select>
            </div>
          ) : null}

          {tab === 'courses' ? (
            <div>
              <label className="mb-1 block text-xs font-medium">Credit Hours</label>
              <Input
                type="number"
                step="0.5"
                min="0.5"
                max="12"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
              />
            </div>
          ) : null}

          {tab === 'semesters' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Starts On</label>
                <Input
                  type="date"
                  required
                  value={startsOn}
                  onChange={(e) => setStartsOn(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Ends On</label>
                <Input
                  type="date"
                  required
                  value={endsOn}
                  onChange={(e) => setEndsOn(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Archive ${deleteTarget?.label}?`}
        description="This action soft-deletes the academic record within your university and is logged in the audit trail."
        confirmLabel="Archive Record"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </PortalShell>
  );
}
