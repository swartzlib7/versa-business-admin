/**
 * I5.6.32c — Record instance fixture CRUD (in-process memory).
 * Storage is fixture-local until Phase 2+ persists records tables.
 * Instances are keyed by type_api_name + parent_kind + parent_api_name.
 */

import { foldRecordTypeApiName } from "@/lib/catalog/name-aliases";
import { isPrimaryAddress, locationOrgKey } from "@/lib/records/location-primary";
import { cleanAutoNumber, nextAutoNumber } from "@/lib/records/auto-number";
import { listFieldDefinitions } from "@/lib/fixtures/catalog";
import { getRecordType } from "@/lib/fixtures/record-types";

export interface RecordInstance {
  id: string;
  type_api_name: string;
  parent_kind: string;
  parent_api_name: string;
  name: string;
  status: string;
  data: Record<string, string>;
  lines?: RecordInstanceLine[];
  /** #249 Slice E2 (rev E section 3.2): outbound relations (record + org targets). */
  relations?: RecordInstanceRelation[];
  /**
   * #249 Slice E2 (rev E section 2.5): owning organization (auto-preset at
   * creation from the user default; user-changeable per record). Fixture path
   * leaves this undefined (single-tenant in-process store).
   */
  org_id?: string;
  created_at: string;
  /**
   * 1.0.20: when the record last changed in the database. Every write sets it, including
   * VBA's own knock-on writes (a bill re-totalled), unlike data.updated_at, which only
   * screens and the API stamp. Integrations read this one.
   */
  updated_at?: string;
}

export interface RecordInstanceLine {
  id: string;
  record_id: string;
  /** #185 Slice A (rev E section 4.2): lines-group key (e.g. 'milestones').
   *  Optional for backward compatibility - undefined reads as the default group. */
  line_group?: string;
  data: Record<string, string>;
  sort_order: number;
}

/**
 * #249 Slice E2 (rev E section 3.2): executive one-to-many relation row.
 * Exactly one of target_record_id / target_organization_id is set (DB CHECK);
 * target_name carries the resolved display name (record name or org name) so
 * the UI renders navigation without a second fetch.
 */
export interface RecordInstanceRelation {
  id: string;
  record_id: string;
  target_record_id?: string;
  target_organization_id?: string;
  target_name?: string;
  target_kind?: 'record' | 'organization';
  relation_kind: string;
  /** 1.0.35: the bridge's own fields. */
  data?: Record<string, unknown>;
}

let mutableInstances: RecordInstance[] = [];
let nextId = 1;

export function resetRecordInstances(): void {
  mutableInstances = [];
  nextId = 1;
}

export function listInstances(filters: {
  type_api_name?: string;
  parent_kind?: string;
  parent_api_name?: string;
}): RecordInstance[] {
  let rows = [...mutableInstances];
  if (filters.type_api_name) {
    const want = foldRecordTypeApiName(filters.type_api_name);
    rows = rows.filter((r) => foldRecordTypeApiName(r.type_api_name) === want);
  }
  if (filters.parent_kind) rows = rows.filter((r) => r.parent_kind === filters.parent_kind);
  if (filters.parent_api_name)
    rows = rows.filter((r) => r.parent_api_name === filters.parent_api_name);
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export function getInstance(id: string): RecordInstance | undefined {
  return mutableInstances.find((r) => r.id === id);
}

export interface CreateInstanceInput {
  /** Optional stable id (typed-core fold / sample seed). Generated if omitted. */
  id?: string;
  type_api_name: string;
  parent_kind: string;
  parent_api_name: string;
  name: string;
  status?: string;
  data?: Record<string, string>;
  /**
   * Line entries. `id` is kept when present (Project task lines depend on it).
   * Omitted ids are generated.
   */
  lines?: Array<{ id?: string; line_group?: string; data: Record<string, string> }>;
  /**
   * #249 Slice E2 (rev E section 2.5): explicit organization override for the
   * record (auto-preset resolves user default organization when omitted).
   * Fixture path ignores this (single-tenant in-process store).
   */
  org_id?: string;
  /**
   * #249 Slice E2 (rev E section 3.2): executive one-to-many relations.
   * Exactly one of record_id / organization_id per entry. Fixture path
   * ignores this (relations persist only in the Horizon 1 store).
   */
  relations?: Array<{
    record_id?: string;
    organization_id?: string;
    relation_kind?: string;
    /** 1.0.35: the bridge's own fields (its kind's fields, relations/kinds.ts). */
    data?: Record<string, unknown>;
  }>;
}

export type CreateInstanceResult =
  | { ok: true; instance: RecordInstance }
  | { ok: false; code: string; message: string };

export function createInstance(input: CreateInstanceInput): CreateInstanceResult {
  if (!input.type_api_name?.trim())
    return { ok: false, code: 'TYPE_REQUIRED', message: 'type_api_name is required.' };
  if (!input.parent_kind?.trim())
    return { ok: false, code: 'PARENT_KIND_REQUIRED', message: 'parent_kind is required.' };
  if (!input.parent_api_name?.trim())
    return { ok: false, code: 'PARENT_REQUIRED', message: 'parent_api_name is required.' };
  if (!input.name?.trim())
    return { ok: false, code: 'NAME_REQUIRED', message: 'name is required.' };

  let id = (input.id || '').trim();
  if (id) {
    if (mutableInstances.some((row) => row.id === id)) {
      return { ok: false, code: 'ID_EXISTS', message: `Instance '${id}' already exists.` };
    }
  } else {
    id = `rec-${nextId++}`;
  }
  const now = new Date().toISOString();
  const lines: RecordInstanceLine[] = (input.lines || []).map((lineData, idx) => ({
    id: lineData.id?.trim() || `rec-line-${nextId++}`,
    record_id: id,
    line_group: lineData.line_group,
    data: lineData.data,
    sort_order: (idx + 1) * 10,
  }));

  const incoming = { ...(input.data || {}) };
  // 1.0.26: Number automatically (fixture mode: one process, so the highest number + 1 is safe).
  for (const field of listFieldDefinitions(getRecordType(input.type_api_name.trim())?.object_api_name || input.type_api_name.trim())) {
    if (!field.auto_number || field.zone_role === "list" || String(incoming[field.api_name] ?? "").trim()) continue;
    const rule = cleanAutoNumber(field.auto_number);
    if (rule) incoming[field.api_name] = nextAutoNumber(rule, mutableInstances.filter((r) => r.type_api_name === input.type_api_name.trim()).map((r) => r.data?.[field.api_name]));
  }
  const instance: RecordInstance = {
    id,
    type_api_name: input.type_api_name.trim(),
    parent_kind: input.parent_kind.trim(),
    parent_api_name: input.parent_api_name.trim(),
    name: input.name.trim(),
    status: input.status || String(input.data?.status ?? '').trim() || 'active',
    data: {
      ...incoming,
      id,
      created_at: incoming.created_at || now,
      updated_at: incoming.updated_at || now,
    },
    lines: lines.length ? lines : undefined,
    created_at: now,
  };
  mutableInstances.push(instance);
  demoteOtherPrimaryLocations(instance);
  return { ok: true, instance };
}

export interface UpdateInstanceInput {
  name?: string;
  status?: string;
  data?: Record<string, string>;
  /**
   * Line entries. `id` is kept when present (Project task lines depend on it).
   * Omitted ids are generated.
   */
  lines?: Array<{ id?: string; line_group?: string; data: Record<string, string> }>;
  /**
   * #249 Slice E2: relations replace-in-full (same semantics as lines).
   * Fixture path ignores this (relations persist only in the Horizon 1 store).
   */
  relations?: Array<{
    record_id?: string;
    organization_id?: string;
    relation_kind?: string;
    /** 1.0.35: the bridge's own fields (its kind's fields, relations/kinds.ts). */
    data?: Record<string, unknown>;
  }>;
  /**
   * #249 Slice E2 (rev E section 2.5): move the record to another organization
   * (user-changeable per record). Fixture path ignores this (single-tenant
   * in-process store).
   */
  org_id?: string;
}

export type UpdateInstanceResult =
  | { ok: true; instance: RecordInstance }
  | { ok: false; code: string; message: string };

export function updateInstance(id: string, input: UpdateInstanceInput): UpdateInstanceResult {
  const idx = mutableInstances.findIndex((r) => r.id === id);
  if (idx < 0)
    return { ok: false, code: 'NOT_FOUND', message: `Instance '${id}' not found.` };

  const cur = mutableInstances[idx];
  let lines = cur.lines;
  if (input.lines !== undefined) {
    const owned = new Set((cur.lines ?? []).map((line) => line.id));
    const seen = new Set<string>();
    lines = input.lines.map((lineData, idx2) => {
      const wanted = lineData.id?.trim() || "";
      const keep = wanted && (owned.has(wanted) || !seen.has(wanted)) ? wanted : `rec-line-${nextId++}`;
      seen.add(keep);
      return {
        id: keep,
        record_id: id,
        line_group: lineData.line_group,
        data: lineData.data,
        sort_order: (idx2 + 1) * 10,
      };
    });
    if (lines.length === 0) lines = undefined;
  }

  const now = new Date().toISOString();
  const merged = input.data !== undefined ? input.data : cur.data;
  const next: RecordInstance = {
    ...cur,
    name: input.name !== undefined ? input.name.trim() : cur.name,
    status: input.status !== undefined ? input.status : cur.status,
    data: {
      ...merged,
      id: cur.id,
      created_at: cur.data.created_at || cur.created_at,
      updated_at: now,
    },
    lines,
  };
  mutableInstances[idx] = next;
  demoteOtherPrimaryLocations(next);
  return { ok: true, instance: next };
}

function demoteOtherPrimaryLocations(keep: RecordInstance): void {
  if (foldRecordTypeApiName(keep.type_api_name) !== 'location') return;
  if (!isPrimaryAddress(keep.data.is_primary)) return;
  const orgKey = locationOrgKey(keep.data, keep.org_id ?? '');
  if (!orgKey) return;
  for (const row of mutableInstances) {
    if (row.id === keep.id || foldRecordTypeApiName(row.type_api_name) !== 'location') continue;
    if (locationOrgKey(row.data, row.org_id ?? '') !== orgKey) continue;
    if (!isPrimaryAddress(row.data.is_primary)) continue;
    row.data = { ...row.data, is_primary: 'false' };
  }
}

export function deleteInstance(id: string): boolean {
  const idx = mutableInstances.findIndex((r) => r.id === id);
  if (idx < 0) return false;
  mutableInstances.splice(idx, 1);
  return true;
}

// ---------------------------------------------------------------------------
// #244 Slice F (D1 cutover): organization-attached lines (fixture path).
// Mirrors the postgres org-lines store shape (records-store.ts). Integrations
// are vendor_integration records (1.0.20), not org lines.
// ---------------------------------------------------------------------------

export interface OrgLineRow {
  id: string;
  organization_id: string;
  line_group: string;
  data: Record<string, string>;
  sort_order: number;
}

let mutableOrgLines: OrgLineRow[] = [];
let nextOrgLineId = 1;

export function resetOrgLines(): void {
  mutableOrgLines = [];
  nextOrgLineId = 1;
}

export function listOrgLines(organizationId: string, lineGroup: string): OrgLineRow[] {
  return mutableOrgLines
    .filter((ln) => ln.organization_id === organizationId && ln.line_group === lineGroup)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function createOrgLine(
  organizationId: string,
  lineGroup: string,
  data: Record<string, string>,
): OrgLineRow {
  const next = mutableOrgLines
    .filter((ln) => ln.organization_id === organizationId && ln.line_group === lineGroup)
    .reduce((m, ln) => Math.max(m, ln.sort_order), -1) + 1;
  const line: OrgLineRow = {
    id: 'orgline-' + String(nextOrgLineId++),
    organization_id: organizationId,
    line_group: lineGroup,
    data: { ...data },
    sort_order: next,
  };
  mutableOrgLines.push(line);
  return { ...line };
}

export function updateOrgLine(
  organizationId: string,
  lineId: string,
  lineGroup: string,
  data: Record<string, string>,
): OrgLineRow | null {
  const line = mutableOrgLines.find(
    (ln) => ln.id === lineId && ln.organization_id === organizationId && ln.line_group === lineGroup,
  );
  if (!line) return null;
  line.data = { ...data };
  return { ...line };
}

export function deleteOrgLine(organizationId: string, lineId: string, lineGroup: string): boolean {
  const before = mutableOrgLines.length;
  mutableOrgLines = mutableOrgLines.filter(
    (ln) => !(ln.id === lineId && ln.organization_id === organizationId && ln.line_group === lineGroup),
  );
  return mutableOrgLines.length < before;
}

export function deleteOrgLinesForOrganization(organizationId: string): number {
  const before = mutableOrgLines.length;
  mutableOrgLines = mutableOrgLines.filter((ln) => ln.organization_id !== organizationId);
  return before - mutableOrgLines.length;
}
