'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldPlus } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingRows,
  Modal,
  Select,
  SuccessBanner,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface AdminRow {
  membership_id: string;
  status: string;
  role: string | null;
  role_name: string | null;
  user: { id: string; name: string; email: string; status: string } | null;
  university: { id: string; code: string; name: string } | null;
}

interface SimpleUniversity {
  id: string;
  code: string;
  name: string;
}

interface SimpleUser {
  id: string;
  name: string;
  email: string;
}

export default function SuperAdminAdminsPage() {
  const { token } = useAdminAuth();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [universities, setUniversities] = useState<SimpleUniversity[]>([]);
  const [users, setUsers] = useState<SimpleUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [assignOpen, setAssignOpen] = useState(false);
  const [universityId, setUniversityId] = useState('');
  const [userId, setUserId] = useState('');
  const [institutionalEmail, setInstitutionalEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [adminRes, univRes, userRes] = await Promise.all([
        apiPaginatedRequest<AdminRow>('/super-admin/admins?per_page=50', { token }),
        apiPaginatedRequest<SimpleUniversity>('/super-admin/universities?per_page=100', { token }),
        apiPaginatedRequest<SimpleUser>('/super-admin/users?per_page=100', { token }),
      ]);
      setAdmins(adminRes.data);
      setUniversities(univRes.data);
      setUsers(userRes.data);
      if (!universityId && univRes.data[0]) setUniversityId(univRes.data[0].id);
      if (!userId && userRes.data[0]) setUserId(userRes.data[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load administrators.');
    } finally {
      setLoading(false);
    }
  }, [token, universityId, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !universityId || !userId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/super-admin/universities/${universityId}/admins`, {
        method: 'POST',
        token,
        body: {
          user_id: userId,
          institutional_email: institutionalEmail.trim() || null,
        },
      });
      setSuccess('University administrator assigned and recorded in audit log.');
      setAssignOpen(false);
      setInstitutionalEmail('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not assign administrator.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">University Admin Management</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Delegate tenant-scoped University Admin permissions explicitly — never auto-assigned
              by email domain.
            </p>
          </div>
          <Button onClick={() => setAssignOpen(true)}>
            <ShieldPlus className="h-4 w-4" />
            Assign University Admin
          </Button>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={4} />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--uc-border)] bg-[var(--uc-surface-subtle)]/70 text-[var(--uc-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Administrator</th>
                    <th className="px-4 py-3 font-semibold">University</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {admins.map((a) => (
                    <tr key={a.membership_id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{a.user?.name}</p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">{a.user?.email}</p>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {a.university?.code} — {a.university?.name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone="brand">{a.role_name ?? a.role}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={a.status === 'approved' ? 'success' : 'warning'}>
                          {a.status}
                        </Badge>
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
        open={assignOpen}
        title="Assign University Administrator"
        onClose={() => setAssignOpen(false)}
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">University</label>
            <Select required value={universityId} onChange={(e) => setUniversityId(e.target.value)}>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Existing Platform User</label>
            <Select required value={userId} onChange={(e) => setUserId(e.target.value)}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Institutional Email (optional)
            </label>
            <Input
              type="email"
              value={institutionalEmail}
              onChange={(e) => setInstitutionalEmail(e.target.value)}
              placeholder="admin@university.edu"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Assigning...' : 'Assign Admin'}
            </Button>
          </div>
        </form>
      </Modal>
    </PortalShell>
  );
}
