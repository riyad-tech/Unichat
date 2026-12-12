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
  Textarea,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface GroupRow {
  id: string;
  name: string;
  type: string;
  join_policy: string;
  is_read_only: boolean;
  member_count: number;
  description: string | null;
}

export default function UniversityAdminGroupsPage() {
  const { token, activeUniversityId } = useAdminAuth();
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState('department');
  const [joinPolicy, setJoinPolicy] = useState('open_university');
  const [readOnly, setReadOnly] = useState(false);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<GroupRow | null>(null);
  const [archiving, setArchiving] = useState(false);

  const load = useCallback(async () => {
    if (!token || !activeUniversityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiPaginatedRequest<GroupRow>('/groups?per_page=100', {
        token,
        universityId: activeUniversityId,
      });
      setGroups(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load academic groups.');
    } finally {
      setLoading(false);
    }
  }, [token, activeUniversityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !activeUniversityId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest('/groups', {
        method: 'POST',
        token,
        universityId: activeUniversityId,
        body: {
          name: name.trim(),
          type,
          join_policy: joinPolicy,
          is_read_only: readOnly,
          description: description.trim() || null,
        },
      });
      setCreateOpen(false);
      setName('');
      setDescription('');
      setSuccess(`Official academic group "${name}" created.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not create group.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!token || !activeUniversityId || !archiveTarget) return;
    setArchiving(true);
    setError(null);
    try {
      await apiRequest(`/groups/${archiveTarget.id}`, {
        method: 'DELETE',
        token,
        universityId: activeUniversityId,
      });
      setSuccess(`Archived group "${archiveTarget.name}".`);
      setArchiveTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not archive group.');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <PortalShell portal="university_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Official Academic Groups</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Create and govern course, section, department, and announcement groups.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Academic Group
          </Button>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Group</th>
                    <th className="px-4 py-3 font-semibold">Type & Policy</th>
                    <th className="px-4 py-3 text-right font-semibold">Members</th>
                    <th className="px-4 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {groups.map((g) => (
                    <tr key={g.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{g.name}</p>
                        {g.description ? (
                          <p className="line-clamp-1 text-[11px] text-[var(--uc-text-muted)]">
                            {g.description}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          <Badge tone="brand" className="capitalize">
                            {g.type.replace(/_/g, ' ')}
                          </Badge>
                          <Badge tone="neutral">{g.join_policy.replace(/_/g, ' ')}</Badge>
                          {g.is_read_only ? <Badge tone="warning">Announcement-only</Badge> : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{g.member_count}</td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setArchiveTarget(g)}>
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
        title="Create Official Academic Group"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Group Name</label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Group Type</label>
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="course">Course Group</option>
                <option value="section">Section Group</option>
                <option value="department">Department Group</option>
                <option value="announcement_channel">Official Announcement Group</option>
                <option value="study_group">Study Group</option>
                <option value="custom">Custom Community</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Join Policy</label>
              <Select value={joinPolicy} onChange={(e) => setJoinPolicy(e.target.value)}>
                <option value="open_university">Open to University</option>
                <option value="approval_required">Approval Required</option>
                <option value="invite_only">Invite Only</option>
                <option value="auto_enrollment">Auto Enrollment</option>
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={readOnly}
              onChange={(e) => setReadOnly(e.target.checked)}
              className="h-4 w-4 accent-[var(--uc-brand)]"
            />
            <span>Announcement-only mode (only moderators/teachers can post)</span>
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium">Description</label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create Group'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={archiveTarget !== null}
        title={`Archive "${archiveTarget?.name}"?`}
        description="Archiving this group removes it from active university listings while preserving audit history."
        confirmLabel="Archive Group"
        loading={archiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleArchive()}
      />
    </PortalShell>
  );
}
