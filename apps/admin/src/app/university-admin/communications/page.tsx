'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Send, Trash2 } from 'lucide-react';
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
  cn,
} from '@/components/ui/Primitives';
import {
  apiPaginatedRequest,
  apiRequest,
  ApiClientError,
  formatTimestamp,
} from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface CalendarEventRow {
  id: string;
  event_type: string;
  title: string;
  location: string | null;
  starts_at: string;
}

interface ReportRow {
  id: string;
  target_type: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
  reporter?: { user?: { name: string; email: string } | null } | null;
}

export default function UniversityAdminCommunicationsPage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [tab, setTab] = useState<'announcements' | 'events' | 'reports'>('announcements');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Official Announcement composer
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [sendingAnn, setSendingAnn] = useState(false);

  // University Events
  const [events, setEvents] = useState<CalendarEventRow[]>([]);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState('university_event');
  const [evStarts, setEvStarts] = useState('');
  const [evLocation, setEvLocation] = useState('');
  const [deleteEv, setDeleteEv] = useState<CalendarEventRow | null>(null);

  // University Moderation Reports
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [selectedReport, setSelectedReport] = useState<ReportRow | null>(null);
  const [repStatus, setRepStatus] = useState<'resolved' | 'dismissed'>('resolved');
  const [repAction, setRepAction] = useState('warn');
  const [repNotes, setRepNotes] = useState('');

  const loadData = useCallback(async () => {
    if (!token || !activeUniversityId) return;
    if (tab === 'announcements') return;
    setLoading(true);
    setError(null);
    const opts = { token, universityId: activeUniversityId };
    try {
      if (tab === 'events') {
        const res = await apiRequest<CalendarEventRow[]>('/calendar/events', opts);
        setEvents(res.data);
      } else {
        const res = await apiPaginatedRequest<ReportRow>('/admin/reports?per_page=50', opts);
        setReports(res.data);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : `Unable to load ${tab}.`);
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId, tab]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setSendingAnn(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest('/admin/announcements', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: { title: annTitle.trim(), body: annBody.trim() },
      });
      setAnnTitle('');
      setAnnBody('');
      setSuccess('Official university announcement queued for delivery to approved members.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Broadcast failed.');
    } finally {
      setSendingAnn(false);
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setError(null);
    try {
      await apiRequest('/calendar/events', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          title: evTitle.trim(),
          event_type: evType,
          starts_at: new Date(evStarts).toISOString(),
          location: evLocation.trim() || null,
        },
      });
      setEventModalOpen(false);
      setEvTitle('');
      setEvStarts('');
      setEvLocation('');
      setSuccess('University calendar event published.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not publish event.');
    }
  };

  const handleDeleteEvent = async () => {
    if (!token || !activeUniversityId || !deleteEv) return;
    try {
      await apiRequest(`/calendar/events/${deleteEv.id}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setDeleteEv(null);
      setSuccess('University event deleted.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Delete failed.');
    }
  };

  const handleResolveReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId || !selectedReport) return;
    try {
      await apiRequest(`/admin/reports/${selectedReport.id}/resolve`, {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          status: repStatus,
          action_type: repAction,
          resolution_notes: repNotes.trim(),
        },
      });
      setSelectedReport(null);
      setRepNotes('');
      setSuccess('University moderation report resolved and logged.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Resolution failed.');
    }
  };

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Announcements, University Events & Reports
            </h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Broadcast official notices, schedule university calendar events, and moderate
              campus reports.
            </p>
          </div>
          {tab === 'events' ? (
            <Button onClick={() => setEventModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add University Event
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['announcements', 'Official Announcements'],
              ['events', 'University Events'],
              ['reports', 'Moderation Reports'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer',
                tab === key
                  ? 'border-[var(--uc-brand)] bg-[var(--uc-brand)] text-white'
                  : 'border-[var(--uc-border)] bg-[var(--uc-surface)] text-[var(--uc-text-secondary)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void loadData()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {tab === 'announcements' ? (
          <Card className="max-w-2xl p-5">
            <h2 className="text-sm font-semibold">Broadcast Official University Announcement</h2>
            <p className="mt-1 text-xs text-[var(--uc-text-muted)]">
              Dispatches queued notifications across In-App, Push, and Email channels respecting
              user preferences.
            </p>
            <form onSubmit={handleBroadcast} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Announcement Title</label>
                <Input
                  required
                  minLength={3}
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g. Final Examination Schedule Published"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Message Body</label>
                <Textarea
                  required
                  minLength={3}
                  rows={5}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write the official institutional announcement..."
                />
              </div>
              <Button type="submit" disabled={sendingAnn}>
                <Send className="h-4 w-4" />
                {sendingAnn ? 'Dispatching...' : 'Dispatch Official Announcement'}
              </Button>
            </form>
          </Card>
        ) : loading ? (
          <LoadingRows rows={4} />
        ) : tab === 'events' ? (
          <Card className="divide-y divide-[var(--uc-border)]">
            {events.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                No academic calendar events found.
              </p>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="brand" className="capitalize">
                        {ev.event_type.replace(/_/g, ' ')}
                      </Badge>
                      <span className="font-semibold text-sm">{ev.title}</span>
                    </div>
                    <p className="mt-1 text-[var(--uc-text-muted)]">
                      {formatTimestamp(ev.starts_at)}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteEv(ev)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              ))
            )}
          </Card>
        ) : (
          <div className="space-y-3">
            {reports.length === 0 ? (
              <Card className="p-6 text-center text-xs text-[var(--uc-text-muted)]">
                No moderation reports in this university.
              </Card>
            ) : (
              reports.map((r) => (
                <Card key={r.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone="warning" className="capitalize">
                          {r.reason}
                        </Badge>
                        <Badge tone="neutral">{r.target_type}</Badge>
                        <Badge tone={r.status === 'resolved' ? 'success' : 'danger'}>
                          {r.status}
                        </Badge>
                      </div>
                      <p className="text-sm font-medium">{r.details || 'No details provided.'}</p>
                      <p className="text-[11px] text-[var(--uc-text-muted)]">
                        Reporter: {r.reporter?.user?.email ?? 'Member'} ·{' '}
                        {formatTimestamp(r.created_at)}
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setSelectedReport(r)}>
                      Moderate
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}
      </div>

      <Modal
        open={eventModalOpen}
        title="Schedule University Event"
        onClose={() => setEventModalOpen(false)}
      >
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Event Title</label>
            <Input required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Event Type</label>
              <Select value={evType} onChange={(e) => setEvType(e.target.value)}>
                <option value="university_event">University Event</option>
                <option value="midterm">Midterm</option>
                <option value="final_exam">Final Exam</option>
                <option value="class_schedule">Class Schedule</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Starts At</label>
              <Input
                type="datetime-local"
                required
                value={evStarts}
                onChange={(e) => setEvStarts(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Location (optional)</label>
            <Input value={evLocation} onChange={(e) => setEvLocation(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEventModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish Event</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={selectedReport !== null}
        title="Resolve University Report"
        onClose={() => setSelectedReport(null)}
      >
        <form onSubmit={handleResolveReport} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <Select
                value={repStatus}
                onChange={(e) => setRepStatus(e.target.value as 'resolved' | 'dismissed')}
              >
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Moderation Action</label>
              <Select value={repAction} onChange={(e) => setRepAction(e.target.value)}>
                <option value="warn">Issue Warning</option>
                <option value="delete_message">Delete Content</option>
                <option value="mute_group">Mute in Group</option>
                <option value="suspend_membership">Suspend Membership</option>
                <option value="dismiss">Dismiss</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Resolution Notes</label>
            <Textarea
              required
              minLength={3}
              rows={3}
              value={repNotes}
              onChange={(e) => setRepNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSelectedReport(null)}>
              Cancel
            </Button>
            <Button type="submit">Submit Resolution</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteEv !== null}
        title={`Delete event "${deleteEv?.title}"?`}
        description="This removes the event from university students' academic calendars."
        confirmLabel="Delete Event"
        onCancel={() => setDeleteEv(null)}
        onConfirm={() => void handleDeleteEvent()}
      />
    </PortalShell>
  );
}
