'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingRows,
  PageHeader,
  Select,
  cn,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

interface SemesterOpt {
  id: string;
  code: string;
  name: string;
}

interface DepartmentOpt {
  id: string;
  code: string;
  name: string;
}

interface OfferingOpt {
  id: string;
  section_code: string;
  room_code: string | null;
  lead_teacher_membership_id: string | null;
  course?: { id: string; code: string; title: string } | null;
  lead_teacher?: { id: string; user?: { name: string } | null } | null;
}

interface RoutineEntryRow {
  id: string;
  course_offering_id: string;
  section_code: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  room_number: string;
  building: string | null;
  entry_type: string;
  conflict_override_reason: string | null;
  course?: { id: string; code: string; title: string } | null;
  teacher?: { id: string; user?: { name: string } | null } | null;
}

interface RoutineRow {
  id: string;
  title: string;
  description: string | null;
  status: 'draft' | 'published' | 'archived';
  semester?: SemesterOpt | null;
  department?: DepartmentOpt | null;
  entries_count?: number;
  entries?: RoutineEntryRow[];
}

interface ConflictItem {
  conflict_type: string;
  message: string;
  day_of_week?: string;
  start_time?: string;
  end_time?: string;
}

export default function UniversityAdminRoutinesPage() {
  const { token, activeUniversityId } = useAdminAuth();

  const [routines, setRoutines] = useState<RoutineRow[]>([]);
  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(null);
  const [selectedRoutine, setSelectedRoutine] = useState<RoutineRow | null>(null);
  const [routineConflicts, setRoutineConflicts] = useState<ConflictItem[]>([]);

  const [semesters, setSemesters] = useState<SemesterOpt[]>([]);
  const [departments, setDepartments] = useState<DepartmentOpt[]>([]);
  const [offerings, setOfferings] = useState<OfferingOpt[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create Routine Form
  const [newTitle, setNewTitle] = useState('');
  const [newSemesterId, setNewSemesterId] = useState('');
  const [newDepartmentId, setNewDepartmentId] = useState('');
  const [creatingRoutine, setCreatingRoutine] = useState(false);

  // Add Entry Form
  const [offeringId, setOfferingId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<string>('sunday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [roomNumber, setRoomNumber] = useState('');
  const [building, setBuilding] = useState('');
  const [entryType, setEntryType] = useState('lecture');
  const [savingEntry, setSavingEntry] = useState(false);

  // Conflict override state
  const [pendingConflicts, setPendingConflicts] = useState<ConflictItem[]>([]);
  const [overrideReason, setOverrideReason] = useState('');

  const loadAll = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const opts = { token, universityId: activeUniversityId };
    try {
      const [rRes, semRes, deptRes, offRes] = await Promise.all([
        apiRequest<RoutineRow[]>('/routines', opts),
        apiPaginatedRequest<SemesterOpt>('/semesters?per_page=50', opts),
        apiPaginatedRequest<DepartmentOpt>('/departments?per_page=50', opts),
        apiPaginatedRequest<OfferingOpt>('/course-offerings?per_page=100', opts),
      ]);
      setRoutines(rRes.data);
      setSemesters(semRes.data);
      setDepartments(deptRes.data);
      setOfferings(offRes.data);

      if (!newSemesterId && semRes.data[0]) setNewSemesterId(semRes.data[0].id);
      if (!offeringId && offRes.data[0]) {
        setOfferingId(offRes.data[0].id);
        setRoomNumber(offRes.data[0].room_code ?? 'Room-301');
      }
      setSelectedRoutineId((prev) => prev ?? rRes.data[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load routine data.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, newSemesterId, offeringId]);

  const loadRoutineDetail = useCallback(
    async (id: string) => {
      if (!token || !activeUniversityId) return;
      try {
        const res = await apiRequest<{ routine: RoutineRow; conflicts: ConflictItem[] }>(
          `/routines/${id}`,
          { token, universityId: activeUniversityId },
        );
        setSelectedRoutine(res.data.routine);
        setRoutineConflicts(res.data.conflicts ?? []);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load routine details.');
      }
    },
    [token, activeUniversityId],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (selectedRoutineId) {
      void loadRoutineDetail(selectedRoutineId);
    } else {
      setSelectedRoutine(null);
      setRoutineConflicts([]);
    }
  }, [selectedRoutineId, loadRoutineDetail]);

  const handleCreateRoutine = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !newTitle.trim() || !newSemesterId) return;
    setCreatingRoutine(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<RoutineRow>('/routines', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          title: newTitle.trim(),
          semester_id: newSemesterId,
          ...(newDepartmentId ? { department_id: newDepartmentId } : {}),
        },
      });
      setNewTitle('');
      setStatusMsg('Academic routine created as draft.');
      await loadAll();
      setSelectedRoutineId(res.data.id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create routine.');
    } finally {
      setCreatingRoutine(false);
    }
  };

  const handlePublishRoutine = async (id: string) => {
    if (!token || !activeUniversityId) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ notified_users: number }>(`/routines/${id}/publish`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
      });
      setStatusMsg(`Routine published! Notified ${res.data.notified_users} affected students & teachers.`);
      await loadAll();
      await loadRoutineDetail(id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to publish routine.');
    }
  };

  const handleDeleteRoutine = async (id: string) => {
    if (!token || !activeUniversityId) return;
    if (!window.confirm('Delete this academic routine and all its schedule entries?')) return;
    try {
      await apiRequest(`/routines/${id}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setStatusMsg('Routine deleted.');
      setSelectedRoutineId(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to delete routine.');
    }
  };

  const submitEntry = async (override = false) => {
    if (!token || !activeUniversityId || !selectedRoutineId || !offeringId || !roomNumber.trim()) {
      return;
    }
    setSavingEntry(true);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/routines/${selectedRoutineId}/entries`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          course_offering_id: offeringId,
          day_of_week: dayOfWeek,
          start_time: startTime,
          end_time: endTime,
          room_number: roomNumber.trim(),
          building: building.trim() || null,
          entry_type: entryType,
          ...(override ? { override_conflicts: true, override_reason: overrideReason.trim() } : {}),
        },
      });
      setPendingConflicts([]);
      setOverrideReason('');
      setStatusMsg(
        selectedRoutine?.status === 'published'
          ? 'Routine entry saved and affected students/teachers notified.'
          : 'Routine entry added.',
      );
      await loadRoutineDetail(selectedRoutineId);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'SCHEDULE_CONFLICT') {
        const rawConflicts =
          (err.rawError?.fields as { conflicts?: ConflictItem[] } | undefined)?.conflicts ??
          (err.rawError?.details as { conflicts?: ConflictItem[] } | undefined)?.conflicts ??
          (err.rawError?.conflicts as ConflictItem[] | undefined) ??
          [];
        setPendingConflicts(
          rawConflicts.length > 0
            ? rawConflicts
            : [{ conflict_type: 'schedule_conflict', message: err.message }],
        );
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Unable to add routine entry.');
      }
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!token || !activeUniversityId || !selectedRoutineId) return;
    if (!window.confirm('Remove this class from the routine?')) return;
    try {
      await apiRequest(`/routines/${selectedRoutineId}/entries/${entryId}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setStatusMsg('Entry removed.');
      await loadRoutineDetail(selectedRoutineId);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to remove entry.');
    }
  };

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-6">
        <PageHeader
          title="Academic Routine Management"
          subtitle="Create semester timetables, assign classrooms and teachers, detect schedule conflicts, and notify students automatically on publish or update."
        />

        {error ? <ErrorBanner message={error} onRetry={() => void loadAll()} /> : null}
        {statusMsg ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Create + List Routines */}
          <div className="space-y-4 lg:col-span-4">
            <Card className="p-4">
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold">
                <Plus className="h-4 w-4 text-[var(--uc-brand)]" />
                Create Routine
              </h2>
              <form onSubmit={handleCreateRoutine} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium">Routine Title</label>
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. CSE Fall 2026 Routine"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Semester</label>
                  <Select
                    value={newSemesterId}
                    onChange={(e) => setNewSemesterId(e.target.value)}
                    required
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Department (optional)</label>
                  <Select
                    value={newDepartmentId}
                    onChange={(e) => setNewDepartmentId(e.target.value)}
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </Select>
                </div>
                <Button type="submit" disabled={creatingRoutine} className="w-full">
                  {creatingRoutine ? 'Creating...' : 'Create Draft Routine'}
                </Button>
              </form>
            </Card>

            <Card className="overflow-hidden">
              <div className="border-b border-[var(--uc-border)] px-4 py-3">
                <h2 className="text-sm font-bold">University Routines ({routines.length})</h2>
              </div>
              {loading ? (
                <div className="p-4">
                  <LoadingRows rows={3} />
                </div>
              ) : routines.length === 0 ? (
                <p className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                  No routines created yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--uc-border)]">
                  {routines.map((r) => {
                    const active = r.id === selectedRoutineId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRoutineId(r.id)}
                        className={cn(
                          'flex w-full flex-col gap-1 px-4 py-3 text-left text-xs transition-colors cursor-pointer',
                          active ? 'bg-[var(--uc-brand-soft)]/70' : 'hover:bg-[var(--uc-surface-subtle)]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">{r.title}</span>
                          <Badge tone={r.status === 'published' ? 'success' : 'warning'}>
                            {r.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">
                          {r.semester?.name ?? 'Semester'} · {r.entries_count ?? r.entries?.length ?? 0}{' '}
                          entries
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Right Column: Selected Routine Builder + Conflict Scanner */}
          <div className="space-y-4 lg:col-span-8">
            {!selectedRoutine ? (
              <Card className="p-10 text-center text-xs text-[var(--uc-text-muted)]">
                <Clock3 className="mx-auto mb-2 h-6 w-6" />
                Select a routine on the left to manage class slots and check conflicts.
              </Card>
            ) : (
              <>
                <Card className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold">{selectedRoutine.title}</h2>
                        <Badge tone={selectedRoutine.status === 'published' ? 'success' : 'warning'}>
                          {selectedRoutine.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--uc-text-muted)]">
                        {selectedRoutine.semester?.name}
                        {selectedRoutine.department ? ` · ${selectedRoutine.department.name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => void handlePublishRoutine(selectedRoutine.id)}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {selectedRoutine.status === 'published'
                          ? 'Re-Publish & Notify'
                          : 'Publish Routine'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void handleDeleteRoutine(selectedRoutine.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>

                {/* Active Routine Conflict Report */}
                {routineConflicts.length > 0 ? (
                  <Card className="border-amber-300 bg-amber-50/60 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4" />
                      {routineConflicts.length} Schedule Conflict(s) Detected
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-amber-900 dark:text-amber-100">
                      {routineConflicts.map((c, i) => (
                        <li key={i}>
                          • <strong>{c.conflict_type.replace(/_/g, ' ')}:</strong> {c.message}
                        </li>
                      ))}
                    </ul>
                  </Card>
                ) : null}

                {/* Add Class Slot Form */}
                <Card className="p-4">
                  <h3 className="mb-3 text-sm font-bold">Add Class Entry</h3>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitEntry(false);
                    }}
                    className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3"
                  >
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="mb-1 block font-medium">Course Offering &amp; Section</label>
                      <Select
                        value={offeringId}
                        onChange={(e) => {
                          setOfferingId(e.target.value);
                          const found = offerings.find((o) => o.id === e.target.value);
                          if (found?.room_code) setRoomNumber(found.room_code);
                        }}
                        required
                      >
                        {offerings.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.course?.code} — {o.course?.title} (Sec {o.section_code} ·{' '}
                            {o.lead_teacher?.user?.name ?? 'Teacher TBA'})
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="mb-1 block font-medium">Day</label>
                      <Select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)}>
                        {DAYS.map((d) => (
                          <option key={d} value={d}>
                            {d.charAt(0).toUpperCase() + d.slice(1)}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="mb-1 block font-medium">Start Time (HH:MM)</label>
                      <Input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-medium">End Time (HH:MM)</label>
                      <Input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-medium">Room Number</label>
                      <Input
                        value={roomNumber}
                        onChange={(e) => setRoomNumber(e.target.value)}
                        placeholder="e.g. KT-304"
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-medium">Building</label>
                      <Input
                        value={building}
                        onChange={(e) => setBuilding(e.target.value)}
                        placeholder="e.g. Knowledge Tower"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-medium">Class Type</label>
                      <Select value={entryType} onChange={(e) => setEntryType(e.target.value)}>
                        <option value="lecture">Lecture</option>
                        <option value="lab">Lab</option>
                        <option value="tutorial">Tutorial</option>
                        <option value="seminar">Seminar</option>
                      </Select>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <Button type="submit" disabled={savingEntry}>
                        <Plus className="h-4 w-4" />
                        {savingEntry ? 'Validating & Saving...' : 'Add Routine Entry'}
                      </Button>
                    </div>
                  </form>

                  {/* Conflict Validation Alert with Audited Override */}
                  {pendingConflicts.length > 0 ? (
                    <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs dark:border-red-900 dark:bg-red-950/40">
                      <p className="flex items-center gap-1.5 font-bold text-red-700 dark:text-red-300">
                        <AlertTriangle className="h-4 w-4" />
                        Conflict Prevented Save
                      </p>
                      <ul className="mt-1.5 space-y-1 text-red-800 dark:text-red-200">
                        {pendingConflicts.map((c, idx) => (
                          <li key={idx}>• {c.message}</li>
                        ))}
                      </ul>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <Input
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Authorized override reason (logged to Audit Log)..."
                          className="flex-1"
                        />
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={!overrideReason.trim() || savingEntry}
                          onClick={() => void submitEntry(true)}
                        >
                          Override &amp; Audit Log
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </Card>

                {/* Entries Table */}
                <Card className="overflow-hidden">
                  <div className="border-b border-[var(--uc-border)] px-4 py-3">
                    <h3 className="text-sm font-bold">
                      Scheduled Classes ({selectedRoutine.entries?.length ?? 0})
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)] text-[11px] uppercase text-[var(--uc-text-muted)]">
                        <tr>
                          <th className="px-3.5 py-2.5">Day</th>
                          <th className="px-3.5 py-2.5">Time</th>
                          <th className="px-3.5 py-2.5">Course &amp; Section</th>
                          <th className="px-3.5 py-2.5">Teacher</th>
                          <th className="px-3.5 py-2.5">Room</th>
                          <th className="px-3.5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--uc-border)]">
                        {(selectedRoutine.entries ?? []).length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-6 text-center text-[var(--uc-text-muted)]"
                            >
                              No class slots added yet.
                            </td>
                          </tr>
                        ) : (
                          (selectedRoutine.entries ?? []).map((entry) => (
                            <tr key={entry.id}>
                              <td className="px-3.5 py-2.5 font-semibold capitalize">
                                {entry.day_of_week}
                              </td>
                              <td className="px-3.5 py-2.5 font-semibold text-[var(--uc-brand)] tabular-nums">
                                {entry.start_time}–{entry.end_time}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className="font-semibold">{entry.course?.code}</span> (Sec{' '}
                                {entry.section_code})
                                {entry.conflict_override_reason ? (
                                  <Badge tone="warning" className="ml-1.5">
                                    Overridden
                                  </Badge>
                                ) : null}
                              </td>
                              <td className="px-3.5 py-2.5">{entry.teacher?.user?.name ?? 'TBA'}</td>
                              <td className="px-3.5 py-2.5">
                                {entry.room_number}
                                {entry.building ? ` · ${entry.building}` : ''}
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteEntry(entry.id)}
                                  className="rounded p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Delete entry"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
