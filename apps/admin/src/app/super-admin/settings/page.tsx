'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingRows,
  SuccessBanner,
} from '@/components/ui/Primitives';
import { apiRequest, ApiClientError } from '@/lib/api/client';
import { useAdminAuth } from '@/providers/AdminAuthProvider';

interface GlobalSettingItem {
  key: string;
  group: string;
  value: unknown;
  description: string | null;
}

export default function SuperAdminSettingsPage() {
  const { token } = useAdminAuth();
  const [settings, setSettings] = useState<GlobalSettingItem[]>([]);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<GlobalSettingItem[]>('/super-admin/settings', { token });
      setSettings(res.data);
      const map: Record<string, string> = {};
      for (const s of res.data) {
        map[s.key] = typeof s.value === 'string' ? s.value : JSON.stringify(s.value ?? '');
      }
      setDraftValues(map);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load system settings.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = settings.map((s) => {
        const raw = draftValues[s.key] ?? '';
        let parsed: unknown = raw;
        if (raw === 'true') parsed = true;
        else if (raw === 'false') parsed = false;
        else if (raw !== '' && !Number.isNaN(Number(raw))) parsed = Number(raw);
        return {
          key: s.key,
          group: s.group,
          value: parsed,
          description: s.description,
        };
      });

      await apiRequest('/super-admin/settings', {
        method: 'PUT',
        token,
        body: { settings: payload },
      });
      setSuccess('Global platform configuration saved and recorded in audit log.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update system settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalShell portal="super_admin">
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">System Configuration</h1>
            <p className="mt-0.5 text-xs text-[var(--uc-text-secondary)]">
              Manage platform-wide settings stored in global_settings with full before/after audit
              trails.
            </p>
          </div>
          <Button type="submit" disabled={saving || loading}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </Button>
        </div>

        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
        {success ? <SuccessBanner message={success} /> : null}

        {loading ? (
          <LoadingRows rows={5} />
        ) : (
          <Card className="divide-y divide-[var(--uc-border)]">
            {settings.map((s) => (
              <div
                key={s.key}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold">{s.key}</span>
                    <Badge tone="neutral">{s.group}</Badge>
                  </div>
                  {s.description ? (
                    <p className="mt-1 text-xs text-[var(--uc-text-muted)]">{s.description}</p>
                  ) : null}
                </div>
                <Input
                  value={draftValues[s.key] ?? ''}
                  onChange={(e) =>
                    setDraftValues((prev) => ({ ...prev, [s.key]: e.target.value }))
                  }
                  className="sm:w-72 font-mono text-xs"
                />
              </div>
            ))}
          </Card>
        )}
      </form>
    </PortalShell>
  );
}
