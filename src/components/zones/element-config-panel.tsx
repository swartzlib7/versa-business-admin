'use client';

// #249 Slice E2 (rev E section 4.5 / 2.6 / 3.2, 2026-09-01):
// - DivisionConfigPanel: element_config singleton per division - the appointed
//   staff member in charge (head) + deputy, user lookups saved to
//   PUT /api/element-config/[element]. Rendered on division self panels
//   (Executive keeps its OrganizationsPanel per Gate 3 verdict 2).
// (The read-only RecordRelationsPanel that lived here was replaced in 1.0.35 by
//  the Related box, zones/related-box.tsx, which also adds and removes bridges.)

import { sortByLabel } from "@/lib/ui/sort-options";
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { theme } from '@/lib/theme';

export interface DivisionConfigShape {
  element_api_name: string;
  head_user_id: string | null;
  deputy_user_id: string | null;
  config: Record<string, unknown>;
}

export interface UserOption {
  id: string;
  name: string;
}

export function DivisionConfigPanel({
  divisionId,
  divisionLabel,
  accent,
  embedded = false,
}: {
  divisionId: string;
  divisionLabel: string;
  accent?: string;
  /** Render inline without the Card wrapper — for folding into another card (#298). */
  embedded?: boolean;
}) {
  const panelAccent = accent ?? theme.colors.brand;
  const [users, setUsers] = useState<UserOption[]>([]);
  const [headUserId, setHeadUserId] = useState<string>('');
  const [deputyUserId, setDeputyUserId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/users', { credentials: 'include', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json: { data?: Array<{ id: string; name?: string }> }) => {
        setUsers((json.data ?? []).map((u) => ({ id: u.id, name: u.name ?? u.id })));
      })
      .catch(() => setUsers([]));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/element-config/' + encodeURIComponent(divisionId), {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((json: { data?: DivisionConfigShape | null }) => {
        setHeadUserId(json.data?.head_user_id ?? '');
        setDeputyUserId(json.data?.deputy_user_id ?? '');
        setLoading(false);
      })
      .catch(() => setLoading(false));
    return () => controller.abort();
  }, [divisionId]);

  const onSave = async () => {
    setSaving(true);
    setNote('');
    try {
      const res = await fetch('/api/element-config/' + encodeURIComponent(divisionId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          head_user_id: headUserId || null,
          deputy_user_id: deputyUserId || null,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setNote(j?.error?.message ?? 'Failed to save division configuration.');
      } else {
        setNote('Division configuration saved.');
      }
    } catch {
      setNote('Failed to save division configuration.');
    } finally {
      setSaving(false);
    }
  };

  const selectClass =
    'w-full rounded-md border border-border bg-background px-3 py-2 text-sm';

  const body = (
    <>
      <p className='text-sm text-muted-foreground'>
          Appointed staff member in charge of the {divisionLabel} division and their deputy.
        </p>
        {loading ? (
          <p className='mt-4 text-sm text-muted-foreground'>Loading configuration...</p>
        ) : (
          <div className='mt-4 grid gap-4 sm:grid-cols-2'>
            <label className='space-y-1.5'>
              <span className='text-xs font-medium text-muted-foreground'>Division head</span>
              <select
                className={selectClass}
                value={headUserId}
                onChange={(e) => setHeadUserId(e.target.value)}
              >
                <option value=''>- none -</option>
                {sortByLabel(users, (u) => u.name).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label className='space-y-1.5'>
              <span className='text-xs font-medium text-muted-foreground'>Deputy</span>
              <select
                className={selectClass}
                value={deputyUserId}
                onChange={(e) => setDeputyUserId(e.target.value)}
              >
                <option value=''>- none -</option>
                {sortByLabel(users, (u) => u.name).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <div className='flex items-center gap-3 sm:col-span-2'>
              <button
                type='button'
                onClick={() => void onSave()}
                disabled={saving}
                className='rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-60'
                style={{ backgroundColor: panelAccent }}
              >
                {saving ? 'Saving...' : 'Save configuration'}
              </button>
              {note && <span className='text-sm text-muted-foreground'>{note}</span>}
            </div>
          </div>
        )}
    </>
  );

  if (embedded) return body;

  return (
    <Card className='overflow-hidden'>
      <CardContent className='p-6'>{body}</CardContent>
    </Card>
  );
}
