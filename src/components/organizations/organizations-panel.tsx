'use client';

// #248 Slice D (rev E section 4.3 / section 2.7 / C6, 2026-08-31):
// - OrganizationsPanel: the Executive organizations list. Full CRUD on the
//   typed core platform table. One Primary Org (is_primary). Every organization is listed
//   here, with the four ticks that say which Collaboration lists it is in (1.0.53).
// - OrgListPanel: Collaboration zone rendering (C6) - one list per tab (Vendor, Customer,
//   Partner, Branch): the organizations ticked for it. One organization can be in several.
//   Branch also filters by the Primary Org (parent_organization_id).

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { EntityListing, type ListingField } from '@/components/listing/entity-listing';
import { RelatedBox } from '@/components/zones/related-box';
import { theme } from '@/lib/theme';
import type { Organization } from '@/lib/data/types';
import { inList, ORG_LIST_FIELDS, orgListOf, type OrgList } from '@/lib/organizations/lists';
import { primaryOrganization } from '@/lib/organizations/primary-org';
import { listingFieldsFromCatalog, resolvePicklistLabel } from '@/lib/catalog/layout-to-fields';
import { organizationFieldError } from '@/lib/organizations/field-validate';

/** Load all organizations (typed core table, /api/organizations). */
function useOrganizations() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    setLoading(true);
    fetch('/api/organizations')
      .then((r) => {
        if (!r.ok) throw new Error('Not authorized - please sign in.');
        return r.json();
      })
      .then((json) => {
        setOrgs(json.data ?? []);
        setLoading(false);
        setError('');
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : 'Failed to load organizations.');
        setLoading(false);
      });
  }, []);
  useEffect(() => {
    // Defer to a microtask: reload() sets state synchronously, which the
    // set-state-in-effect rule forbids inside the effect body itself.
    void Promise.resolve().then(reload);
  }, [reload]);
  return { orgs, loading, error, reload };
}

function usePrimaryOrgId() {
  const { orgs } = useOrganizations();
  return primaryOrganization(orgs)?.id ?? '';
}

export function PrimaryOrgPanel({
  accent,
  children,
}: {
  accent?: string;
  /** Optional content folded into this card, below a divider (#298). */
  children?: ReactNode;
}) {
  const panelAccent = accent ?? theme.colors.brand;
  const { orgs, loading, error } = useOrganizations();
  const primary = primaryOrganization(orgs);

  if (loading) return <LoadingCard label="Loading primary organization..." />;
  if (error) return <ErrorCard message={error} />;

  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <div>
          <p className="text-sm font-medium">Primary Org</p>
          <p className="text-sm text-muted-foreground">
            The selected enterprise this Versa - Business Admin belongs to. Additional
            Orgs are other businesses you operate — not Collaboration parties. All records
            default to the Primary Org. This flag is set once and cannot be moved.
          </p>
        </div>
        <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
          {primary ? (
            <span>
              <span className="font-medium">{primary.name}</span>
              <span className="ml-2 text-xs text-muted-foreground">Primary · Org</span>
            </span>
          ) : (
            <span className="text-muted-foreground">
              No Primary Org yet. Create one organization of type Org on the Executive tab.
              The first Org becomes Primary and cannot be changed.
            </span>
          )}
        </div>
        <span className="sr-only" style={{ color: panelAccent }}>
          {primary?.id}
        </span>
        {children ? (
          <>
            <div className="border-t border-border" />
            {children}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** A Collaboration tab lists the organizations ticked for it. Branch also filters to the Primary Org's children. */
function filterByList(orgs: Organization[], list: OrgList, defaultOrgId: string): Organization[] {
  const ticked = orgs.filter((o) => inList(o, list));
  if (list === 'branch' && defaultOrgId) {
    return ticked.filter((o) => o.parent_organization_id === defaultOrgId);
  }
  return ticked;
}

function LoadingCard({ label }: { label: string }) {
  return (
    <Card>
      <CardContent className='flex flex-col items-center justify-center py-12 text-center'>
        <p className='text-sm text-muted-foreground'>{label}</p>
      </CardContent>
    </Card>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className='flex flex-col items-center justify-center py-12 text-center'>
        <p className='text-sm font-medium text-destructive'>{message}</p>
        <p className='mt-1 text-sm text-muted-foreground'>Please sign in to view organizations.</p>
      </CardContent>
    </Card>
  );
}

const ORG_CORE_KEYS = new Set(["name", "is_person", "parent_organization_id"]);
/** Ticks: a form holds the texts "true" and "false"; they are stored as true and false. */
const ORG_TICK_KEYS = new Set(["is_active", ...ORG_LIST_FIELDS]);
const ORG_READONLY_KEYS = new Set(["created_by", "last_modified_by"]);

function extraOrgData(draft: Record<string, string>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draft)) {
    if (ORG_CORE_KEYS.has(k) || ORG_READONLY_KEYS.has(k)) continue;
    if (ORG_TICK_KEYS.has(k)) data[k] = v === "" ? "" : v === "true";
    else data[k] = v;
  }
  return data;
}

function orgFields(
  _orgs: Organization[],
  opts: { includeLists?: boolean; includeParent?: boolean },
): ListingField[] {
  const visible = new Set(
    [
      'name',
      // 1.0.53: the list of every organization shows which Collaboration lists each is in.
      ...(opts.includeLists ? ORG_LIST_FIELDS : []),
      'is_person',
      opts.includeParent ? 'parent_organization_id' : null,
    ].filter((k): k is string => Boolean(k)),
  );
  return listingFieldsFromCatalog('organization').map((f) => ({
    key: f.key,
    label: f.label,
    kind: f.kind,
    options: f.options,
    optionLabels: f.optionLabels,
    required: f.required,
    lookupObjectApiName: f.lookupObjectApiName,
    readOnly: ORG_READONLY_KEYS.has(f.key),
    column: visible.has(f.key),
    secret: f.secret,
  }));
}

function orgCell(row: Organization, key: string, orgs: Organization[]): string {
  switch (key) {
    case 'name':
      return row.name;
    case 'is_person':
      return row.is_person ? 'true' : 'false';
    case 'parent_organization_id': {
      if (!row.parent_organization_id) return '';
      const parent = orgs.find((o) => o.id === row.parent_organization_id);
      return parent ? parent.id : row.parent_organization_id;
    }
    default: {
      const data = (row.data ?? {}) as Record<string, unknown>;
      const v = (row as unknown as Record<string, unknown>)[key] ?? data[key];
      if (v == null) return '';
      if (typeof v === 'boolean') return v ? 'true' : 'false';
      return String(v);
    }
  }
}

function orgFormat(row: Organization, key: string, raw: string, orgs: Organization[]): string {
  if (key === 'is_person' || ORG_TICK_KEYS.has(key)) return raw === 'true' ? 'Yes' : 'No';
  if (key === 'parent_organization_id' && raw) {
    const parent = orgs.find((o) => o.id === raw);
    return parent ? parent.name : raw;
  }
  if (key === 'logo_url' && raw) return raw.startsWith('data:image/') ? 'Image' : raw;
  const catalog = listingFieldsFromCatalog('organization').find((f) => f.key === key);
  if (catalog?.kind === 'select' && raw) return resolvePicklistLabel(catalog, raw);
  return raw;
}

/** Executive organizations list (self panel replacement, Gate 3 verdict 2). */
export function OrganizationsPanel({ accent }: { accent?: string }) {
  const panelAccent = accent ?? theme.colors.brand;
  const { orgs, loading, error, reload } = useOrganizations();
  const [note, setNote] = useState('');
  const fields = useMemo(() => orgFields(orgs, { includeLists: true, includeParent: true }), [orgs]);

  const onAdd = async (draft: Record<string, string>) => {
    const invalid = organizationFieldError(draft);
    if (invalid) {
      setNote(invalid);
      return false;
    }
    const name = (draft.name ?? '').trim();
    const res = await fetch('/api/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name,
        is_person: draft.is_person === 'true',
        parent_organization_id: draft.parent_organization_id || null,
        data: extraOrgData(draft),
      }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      setNote(j?.error?.message ?? 'Failed to create organization.');
      return false;
    }
    setNote('Organization created.');
    reload();
    return true;
  };

  const onUpdate = async (id: string, draft: Record<string, string>) => {
    const invalid = organizationFieldError(draft);
    if (invalid) {
      setNote(invalid);
      return false;
    }
    const res = await fetch('/api/organizations/' + id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: (draft.name ?? '').trim() || undefined,
        is_person: draft.is_person === 'true',
        parent_organization_id: draft.parent_organization_id || null,
        data: extraOrgData(draft),
      }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      setNote(j?.error?.message ?? 'Failed to update organization.');
      return false;
    }
    setNote('Organization updated.');
    reload();
    return true;
  };

  if (loading) return <LoadingCard label='Loading organizations...' />;
  if (error) return <ErrorCard message={error} />;

  return (
    <div className='space-y-3'>
      <EntityListing<Organization & Record<string, unknown>>
        summary='Every organization. The Primary Org is the selected enterprise. Tick Branch, Customer, Partner or Vendor on an organization to put it in that Collaboration list; one organization can be in several.'
        accent={panelAccent}
        // 1.0.51: an organization's bridges (its Locations, each with Primary address) under its form.
        renderEditExtra={(row) => <RelatedBox key={'related-' + row.id} organizationId={row.id} accent={panelAccent} />}
        columnStorageKey="mc.listing.orgs"
        fields={fields}
        rows={orgs as unknown as (Organization & Record<string, unknown>)[]}
        getRowId={(o) => o.id}
        getCell={(o, key) => orgCell(o, key, orgs)}
        formatCell={(o, key, raw) => orgFormat(o, key, raw, orgs)}
        headerExtra={note ? <span className='text-xs text-muted-foreground'>{note}</span> : null}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={(id) => {
          void (async () => {
            const res = await fetch('/api/organizations/' + id, {
              method: 'DELETE',
              credentials: 'include',
            });
            if (!res.ok) {
              const j = await res.json().catch(() => null);
              setNote(j?.error?.message ?? 'Failed to delete organization.');
              return;
            }
            setNote('Organization deleted.');
            reload();
          })();
        }}
        deleteTitle='Delete this organization?'
        deleteDescription='This permanently deletes the organization and any child branches. Attached integration lines are also removed. The Primary Org cannot be deleted. This cannot be undone.'
        emptyLabel='No organizations yet.'
      />
      {note && <p className='pt-2 text-xs text-muted-foreground'>{note}</p>}
    </div>
  );
}

/** Collaboration zone rendering (C6): one list per tab, the organizations ticked for it (1.0.53). */
export function OrgListPanel({
  list,
  accent,
  summary,
}: {
  list: OrgList;
  accent?: string;
  summary?: string;
}) {
  const listLabel = orgListOf(list).label;
  const tick = orgListOf(list).field;
  const panelAccent = accent ?? theme.scene.collaborationColor ?? theme.colors.brand;
  const { orgs, loading, error, reload } = useOrganizations();
  const primaryOrgId = usePrimaryOrgId();
  const [note, setNote] = useState('');
  const fields = useMemo(
    // A new organization made from this list starts ticked for it, and the form shows that.
    () => orgFields(orgs, { includeParent: list === 'branch' }).map((f) => (f.key === tick ? { ...f, defaultValue: 'true' } : f)),
    [orgs, list, tick],
  );
  const rows = useMemo(
    () => filterByList(orgs, list, primaryOrgId),
    [orgs, list, primaryOrgId],
  );

  const onAdd = async (draft: Record<string, string>) => {
    const invalid = organizationFieldError(draft);
    if (invalid) {
      setNote(invalid);
      return false;
    }
    const name = (draft.name ?? '').trim();
    const parentId =
      list === 'branch'
        ? draft.parent_organization_id || primaryOrgId || null
        : draft.parent_organization_id || null;
    if (list === 'branch' && !parentId) {
      setNote('Parent Org is required for a Branch. The Primary Org is used when no parent is chosen.');
      return false;
    }
    const res = await fetch('/api/organizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name,
        is_person: draft.is_person === 'true',
        parent_organization_id: parentId,
        // The form starts ticked for this list (`fields` above); what it holds is what is saved.
        data: extraOrgData(draft),
      }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      setNote(j?.error?.message ?? 'Failed to create organization.');
      return false;
    }
    setNote(listLabel + ' organization created.');
    reload();
    return true;
  };

  const onUpdate = async (id: string, draft: Record<string, string>) => {
    const invalid = organizationFieldError(draft);
    if (invalid) {
      setNote(invalid);
      return false;
    }
    const res = await fetch('/api/organizations/' + id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: (draft.name ?? '').trim() || undefined,
        is_person: draft.is_person === 'true',
        ...(list === 'branch'
          ? { parent_organization_id: draft.parent_organization_id || primaryOrgId || null }
          : {}),
        data: extraOrgData(draft),
      }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      setNote(j?.error?.message ?? 'Failed to update organization.');
      return false;
    }
    setNote('Organization updated.');
    reload();
    return true;
  };

  const onDelete = (id: string) => {
    void (async () => {
      const res = await fetch('/api/organizations/' + id, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setNote(j?.error?.message ?? 'Failed to delete organization.');
        return;
      }
      setNote(listLabel + ' organization deleted.');
      reload();
    })();
  };

  if (loading) return <LoadingCard label={'Loading ' + listLabel.toLowerCase() + ' organizations...'} />;
  if (error) return <ErrorCard message={error} />;

  return (
    <div className='space-y-3'>
      <EntityListing<Organization & Record<string, unknown>>
        summary={summary ?? 'Organizations in this list.'}
        accent={panelAccent}
        // 1.0.51: an organization's bridges (its Locations, each with Primary address) under its form.
        renderEditExtra={(row) => <RelatedBox key={'related-' + row.id} organizationId={row.id} accent={panelAccent} />}
        fields={fields}
        rows={rows as unknown as (Organization & Record<string, unknown>)[]}
        getRowId={(o) => o.id}
        getCell={(o, key) => orgCell(o, key, orgs)}
        formatCell={(o, key, raw) => orgFormat(o, key, raw, orgs)}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
        deleteTitle={'Delete this ' + listLabel.toLowerCase() + '?'}
        deleteDescription={
          (list === 'branch'
            ? 'This permanently deletes the branch. Attached integration lines are also removed. This cannot be undone.'
            : 'This permanently deletes the organization and any child branches. Attached integration lines are also removed. This cannot be undone.') +
          ' It is deleted from every list it is in. To take it off this list only, open it and untick ' + listLabel + '.'
        }
        emptyLabel={'No ' + listLabel.toLowerCase() + ' organizations yet.'}
        columnStorageKey={`mc.listing.orgs.${list}`}
      />
      {note && <p className='pt-2 text-xs text-muted-foreground'>{note}</p>}
    </div>
  );
}
