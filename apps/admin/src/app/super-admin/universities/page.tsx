'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, CheckCircle2, Pencil, Plus, Power, Search } from 'lucide-react';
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
  SuccessBanner,
} from '@/components/ui/Primitives';
import { apiPaginatedRequest, apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface UniversityRecord {
  id: string;
  code: string;
  slug: string;
  name: string;
  short_name: string | null;
  primary_domain: string | null;
  default_timezone: string;
  is_active: boolean;
  departments_count?: number;
  memberships_count?: number;
  groups_count?: number;
}

export default function SuperAdminUniversitiesPage() {
  const { token } = useAdminAuth();
  const [universities, setUniversities] = useState<UniversityRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UniversityRecord | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [primaryDomain, setPrimaryDomain] = useState('');
  const [timezone, setTimezone] = useState('Asia/Dhaka');
  const [saving, setSaving] = useState(false);

  const [confirmToggle, setConfirmToggle] = useState<UniversityRecord | null>(null);
  const [toggling, setToggling] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiPaginatedRequest<UniversityRecord>(`/super-admin/universities${qs}`, {
        token,
      });
      setUniversities(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load universities.');
    } finally {
      setLoading(false);
    }
  }, [token, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setShortName('');
    setPrimaryDomain('');
    setTimezone('Asia/Dhaka');
    setModalOpen(true);
  };

  const openEdit = (u: UniversityRecord) => {
    setEditing(u);
    setCode(u.code);
    setName(u.name);
    setShortName(u.short_name ?? '');
    setPrimaryDomain(u.primary_domain ?? '');
    setTimezone(u.default_timezone || 'Asia/Dhaka');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      if (editing) {
        await apiRequest(`/super-admin/universities/${editing.id}`, {
          method: 'PATCH',
          token,
          body: {
            code: code.trim(),
            name: name.trim(),
            short_name: shortName.trim() || null,
            primary_domain: primaryDomain.trim() || null,
            default_timezone: timezone.trim(),
          },
        });
        setSuccess(`Updated ${name}.`);
      } else {
        await apiRequest('/super-admin/universities', {
          method: 'POST',
          token,
          body: {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            short_name: shortName.trim() || null,
            primary_domain: primaryDomain.trim() || null,
            default_timezone: timezone.trim(),
            is_active: true,
          },
        });
        setSuccess(`Created university ${name}.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not save university.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!token || !confirmToggle) return;
    setToggling(true);
    setError(null);
    setSuccess(null);
    try {
      const nextActive = !confirmToggle.is_active;
      await apiRequest(`/super-admin/universities/${confirmToggle.id}/status`, {
        method: 'PATCH',
        token,
        body: {
          is_active: nextActive,
          reason: nextActive ? 'Approved by Super Admin' : 'Deactivated via Super Admin Console',
        },
      });
      setSuccess(
        `${confirmToggle.name} is now ${nextActive ? 'approved & active' : 'suspended / inactive'}.`,
      );
      setConfirmToggle(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status update failed.');
    } finally {
      setToggling(false);
    }
  };

  return (
    <PortalShell portal="super_admin">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">University Management & Approval</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Onboard universities, update institutional metadata, and approve or suspend tenant
              access.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add University
          </Button>
        </div>

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--uc-text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code or name..."
            className="pl-9"
          />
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
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Institution</th>
                    <th className="px-4 py-3 font-semibold">Domain & TZ</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Members</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uc-border)]">
                  {universities.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{u.code}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-[var(--uc-brand)]" />
                          <div>
                            <p className="font-semibold">{u.name}</p>
                            <p className="text-[11px] text-[var(--uc-text-muted)]">{u.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--uc-text-secondary)]">
                        <p>{u.primary_domain || '—'}</p>
                        <p className="text-[11px] text-[var(--uc-text-muted)]">
                          {u.default_timezone}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.is_active ? 'success' : 'warning'}>
                          {u.is_active ? 'Approved' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {u.memberships_count ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(u)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant={u.is_active ? 'danger' : 'primary'}
                            size="sm"
                            onClick={() => setConfirmToggle(u)}
                          >
                            {u.is_active ? (
                              <>
                                <Power className="h-3.5 w-3.5" />
                                Suspend
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </>
                            )}
                          </Button>
                        </div>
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
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Create University'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">University Code</label>
              <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. BRACU" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Short Name</label>
              <Input value={shortName} onChange={(e) => setShortName(e.target.value)} placeholder="e.g. BRACU" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Full Official Name</label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Primary Domain</label>
              <Input
                value={primaryDomain}
                onChange={(e) => setPrimaryDomain(e.target.value)}
                placeholder="university.edu.bd"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Default Timezone</label>
              <Input required value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save University'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmToggle !== null}
        title={
          confirmToggle?.is_active
            ? `Suspend ${confirmToggle.name}?`
            : `Approve & Activate ${confirmToggle?.name}?`
        }
        description={
          confirmToggle?.is_active
            ? 'Suspending this university blocks tenant operations until reactivated. This action is recorded in the platform audit log.'
            : 'Approving this university enables student registration, academic groups, and administration.'
        }
        confirmLabel={confirmToggle?.is_active ? 'Suspend University' : 'Approve University'}
        loading={toggling}
        onCancel={() => setConfirmToggle(null)}
        onConfirm={() => void handleConfirmToggle()}
      />
    </PortalShell>
  );
}
