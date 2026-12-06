import '@/lib/catalog/install-durable';
import { textValues } from '@/lib/records/text-values';
import { takeRecordNumbers } from './record-numbers';
import { decryptSecret, encryptSecret, isEncrypted } from '@/lib/secrets/secret-box';
import { maskSecretFields, sealSecretFields, secretFieldsFor } from '@/lib/secrets/secret-fields';
/**
 * #245 Slice E1 - Horizon 1 core persistence (rev E section 4.2).
 * record_type / record / record_line persistence when DATA_SOURCE is postgres.
 *
 * Contract notes:
 * - The fixture registry (src/lib/fixtures/record-types.ts) stays the type
 *   source of truth this slice; record_type rows mirror it (system types are
 *   migrated here, custom types register lazily on first record write).
 * - record.header JSONB carries the field values; name/status are kept in the
 *   header so the fixture-shaped API contract maps 1:1.
 * - Lines persist in record_line (structural, always cascade). line_group is
 *   the lines-group api_name; NULL reads as the legacy default group and is
 *   backfilled to the type's first group per COA note 3827 (Horizon 1 note
 *   from Slice A Gate 2) so fixture-era rows never split-group on read.
 * - record_relations write paths land with #249 Slice E2 (executive
 *   one-to-many to organizations + record targets); organization-attached
 *   lines (C3 design note) stay schema-ready for the Slice F cutover.
 */

import { and, eq, getTableColumns, inArray } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { getDb } from './client';
import {
  organizations as organizationsTable,
  record as recordTable,
  recordLine as recordLineTable,
  recordRelations as recordRelationsTable,
  recordType as recordTypeTable,
  users as usersTable,
} from './schema';


import { listRecordTypes } from '@/lib/fixtures/record-types';
import { listFieldDefinitions } from '@/lib/fixtures/catalog';
import type {
  CreateInstanceInput,
  CreateInstanceResult,
  RecordInstance,
  RecordInstanceLine,
  RecordInstanceRelation,
  UpdateInstanceInput,
  UpdateInstanceResult,
} from '@/lib/fixtures/record-instances';
import {
  listStatLinesForHeaders,
  restampStatLinesForHeader,
  seedStatLinesForHeader,
} from '@/lib/db/stat-lines-store';
import type { StatLineRow } from '@/lib/db/stat-lines-store';

type LineWrite = { id?: string; line_group?: string; data: Record<string, string> };

/**
 * Keep line ids across saves. Project task lines look up each other by id.
 * Statistics lines use their own store and never call this.
 * An id already on this record is updated. A new id is inserted as given.
 * Rows missing from the array are deleted. Position follows array order.
 * 1.0.49 (OI-37): a line sent with no group is stored under the type's first lines group
 * (`defaultLineGroup`), so no read has to set it afterwards.
 */
async function replaceRecordLines(recordId: string, lines: LineWrite[], defaultGroup: string | null): Promise<void> {
  await getDb().transaction(async (db) => {
    const existing = await db
      .select({ id: recordLineTable.id })
      .from(recordLineTable)
      .where(eq(recordLineTable.recordId, recordId));
    const owned = new Set(existing.map((row) => row.id));
    const seen = new Set<string>();
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const position = (idx + 1) * 10;
      const wanted = line.id?.trim() || "";
      if (wanted && owned.has(wanted) && !seen.has(wanted)) {
        seen.add(wanted);
        await db
          .update(recordLineTable)
          .set({
            lineGroup: line.line_group ?? defaultGroup,
            position,
            data: line.data,
            updatedAt: new Date(),
          })
          .where(eq(recordLineTable.id, wanted));
        continue;
      }
      const inserted = await db
        .insert(recordLineTable)
        .values({
          ...(wanted && !owned.has(wanted) && !seen.has(wanted) ? { id: wanted } : {}),
          recordId,
          lineGroup: line.line_group ?? defaultGroup,
          position,
          data: line.data,
        })
        .returning({ id: recordLineTable.id });
      seen.add(inserted[0].id);
    }
    const drop = existing.map((row) => row.id).filter((id) => !seen.has(id));
    if (drop.length) {
      await db.delete(recordLineTable).where(inArray(recordLineTable.id, drop));
    }
  });
}

function headerToStrings(header: unknown): Record<string, string> {
  return textValues(header);
}

/**
 * First lines-group api_name for a header_lines type (Slice A convention):
 * first list-zone field's api_name prefix + 's'; prefix 'line' keeps the
 * legacy default group (NULL). Mirrors zone-config-view linesGroupApiName.
 */
function firstLinesGroupForType(typeApiName: string): string | null {
  const defs = listFieldDefinitions(typeApiName);
  const firstList = defs.find((f) => f.zone_role === 'list');
  if (!firstList) return null;
  const prefix = firstList.api_name.split('_')[0];
  return prefix === 'line' ? null : prefix + 's';
}

/** The group a line with none is stored under: the first lines group of a header-and-lines type. */
function defaultLineGroup(type: { apiName: string; structure: string }): string | null {
  return type.structure === 'header_lines' ? firstLinesGroupForType(type.apiName) : null;
}

/** What the registry held when its rows were last brought in line (`ensureRecordTypesFromRegistry`). */
let registrySynced = '';

/**
 * Migrate seeded system types into record_type rows (rev E section 4.2) and
 * register any known fixture type missing from the table (custom types created
 * via the Records Editor register lazily on first record write). Idempotent:
 * inserts missing rows, updates rows that drifted from the fixture registry.
 *
 * 1.0.49 (OI-37): the rows are read only when the registry in memory is not what it was at the
 * last pass (the first read or write after a start, then after a type is made or changed in
 * Records Editor). Before, every record read and write read every row.
 */
export async function ensureRecordTypesFromRegistry(): Promise<void> {
  const registry = JSON.stringify(
    listRecordTypes().map((t) => [t.id, t.api_name, t.label, t.parent_kind, t.parent_api_name, t.structure, t.is_system]),
  );
  if (registry === registrySynced) return;
  const db = getDb();
  const orgRows = await db
    .select({ id: organizationsTable.id })
    .from(organizationsTable)
    .limit(1);
  const orgId = orgRows[0]?.id;
  if (!orgId) return; // no tenant org yet - nothing to attach types to

  const existing = await db.select().from(recordTypeTable);
  const byApiName = new Map(existing.map((r) => [r.apiName, r]));
  const byId = new Map(existing.map((r) => [r.id, r]));

  // 1.0.30: the live registry (seed and the install's own types), not the seed alone. Before, a
  // Custom Record type made in Records Editor never got its row here, so its records were refused
  // ("is not registered").
  for (const t of listRecordTypes()) {
    const cur = byApiName.get(t.api_name) ?? byId.get(t.id);
    if (!cur) {
      await db
        .insert(recordTypeTable)
        .values({
          id: t.id,
          orgId,
          apiName: t.api_name,
          label: t.label,
          parentKind: t.parent_kind,
          parentApiName: t.parent_api_name,
          structure: t.structure,
          isSystem: t.is_system,
        })
        .onConflictDoNothing();
    } else if (
      cur.apiName !== t.api_name ||
      cur.label !== t.label ||
      cur.parentKind !== t.parent_kind ||
      cur.parentApiName !== t.parent_api_name ||
      cur.structure !== t.structure ||
      cur.isSystem !== t.is_system
    ) {
      await db
        .update(recordTypeTable)
        .set({
          apiName: t.api_name,
          label: t.label,
          parentKind: t.parent_kind,
          parentApiName: t.parent_api_name,
          structure: t.structure,
          isSystem: t.is_system,
          updatedAt: new Date(),
        })
        .where(eq(recordTypeTable.id, cur.id));
    }
  }
  registrySynced = registry;
}

/**
 * Upgrade step `line-groups-1-0-49`: lines stored with no group, under a header-and-lines type
 * that has a first lines group, get that group. Until 1.0.48 this ran on every record list and
 * read, because a save could store a line with no group; from 1.0.49 the save sets it
 * (`replaceRecordLines`). Returns how many lines were changed.
 */
export async function stampDefaultLineGroups(): Promise<number> {
  await ensureRecordTypesFromRegistry();
  const db = getDb();
  const types = await db.select().from(recordTypeTable);
  let changed = 0;
  for (const t of types) {
    const group = defaultLineGroup(t);
    if (!group) continue; // the default group of a type whose list fields start with "line" stays NULL
    const rows = await db.execute(sql`
      UPDATE record_line SET line_group = ${group}, updated_at = now()
      WHERE line_group IS NULL
        AND record_id IN (SELECT id FROM record WHERE record_type_id = ${t.id})
      RETURNING id
    `);
    changed += rows.length;
  }
  return changed;
}

async function loadLines(recordIds: string[]): Promise<Map<string, RecordInstanceLine[]>> {
  const map = new Map<string, RecordInstanceLine[]>();
  if (!recordIds.length) return map;
  const db = getDb();
  const rows = await db
    .select()
    .from(recordLineTable)
    .where(inArray(recordLineTable.recordId, recordIds))
    .orderBy(recordLineTable.position, recordLineTable.createdAt);
  for (const ln of rows) {
    if (!ln.recordId) continue;
    const list = map.get(ln.recordId) ?? [];
    list.push({
      id: ln.id,
      record_id: ln.recordId,
      line_group: ln.lineGroup ?? undefined,
      data: textValues(ln.data),
      sort_order: ln.position,
    });
    map.set(ln.recordId, list);
  }
  return map;
}

function statLineToRecordLine(ln: StatLineRow): RecordInstanceLine {
  return {
    id: ln.id,
    record_id: ln.header_id,
    data: {
      line_slot: String(ln.slot),
      line_value: ln.value,
      line_stamp: ln.stamp ?? '',
      series: String(ln.series),
    },
    sort_order: ln.series * 1000 + ln.slot,
  };
}

async function loadLinesForRecords(
  ids: string[],
  typeById: Map<string, string>,
): Promise<Map<string, RecordInstanceLine[]>> {
  const generic = await loadLines(ids);
  const statIds = ids.filter((id) => typeById.get(id) === 'statistics');
  if (!statIds.length) return generic;
  const byHeader = await listStatLinesForHeaders(statIds);
  for (const id of statIds) {
    generic.set((id), (byHeader.get(id) ?? []).map(statLineToRecordLine));
  }
  return generic;
}

/** 1.0.51: after a record's bridges were written, the ticks only one bridge may have on (relations/single.ts). */
async function releaseSinglesOf(recordId: string): Promise<void> {
  const { releaseOtherSingles } = await import('@/lib/relations/single');
  const rows = await getDb().select({ id: recordRelationsTable.id }).from(recordRelationsTable).where(eq(recordRelationsTable.sourceRecordId, recordId));
  for (const row of rows) await releaseOtherSingles(row.id);
}

/**
 * #249 Slice E2 (rev E section 3.2): load outbound relations for a batch of
 * records. Target display names are resolved in the same pass (record header
 * name or organization name) so the UI renders navigation without a second
 * fetch per relation.
 */
async function loadRelations(
  recordIds: string[],
): Promise<Map<string, RecordInstanceRelation[]>> {
  const map = new Map<string, RecordInstanceRelation[]>();
  if (!recordIds.length) return map;
  const db = getDb();
  const rows = await db
    .select({
      id: recordRelationsTable.id,
      sourceRecordId: recordRelationsTable.sourceRecordId,
      targetRecordId: recordRelationsTable.targetRecordId,
      targetOrganizationId: recordRelationsTable.targetOrganizationId,
      relationKind: recordRelationsTable.relationKind,
      data: recordRelationsTable.data,
    })
    .from(recordRelationsTable)
    .where(inArray(recordRelationsTable.sourceRecordId, recordIds))
    .orderBy(recordRelationsTable.createdAt);
  if (!rows.length) return map;
  // Batch-resolve target display names (records carry name in header JSONB).
  const recordTargetIds = [
    ...new Set(rows.map((r) => r.targetRecordId).filter((v): v is string => !!v)),
  ];
  const orgTargetIds = [
    ...new Set(
      rows.map((r) => r.targetOrganizationId).filter((v): v is string => !!v),
    ),
  ];
  const recordNames = new Map<string, string>();
  if (recordTargetIds.length) {
    const recRows = await db
      .select({ id: recordTable.id, header: recordTable.header })
      .from(recordTable)
      .where(inArray(recordTable.id, recordTargetIds));
    for (const rec of recRows) {
      const header = headerToStrings(rec.header);
      recordNames.set(rec.id, header.name ?? header.Name ?? rec.id);
    }
  }
  const orgNames = new Map<string, string>();
  if (orgTargetIds.length) {
    const orgRows = await db
      .select({ id: organizationsTable.id, name: organizationsTable.name })
      .from(organizationsTable)
      .where(inArray(organizationsTable.id, orgTargetIds));
    for (const org of orgRows) orgNames.set(org.id, org.name);
  }
  for (const r of rows) {
    if (!r.sourceRecordId) continue;
    const list = map.get(r.sourceRecordId) ?? [];
    if (r.targetRecordId) {
      list.push({
        id: r.id,
        record_id: r.sourceRecordId,
        target_record_id: r.targetRecordId,
        target_name: recordNames.get(r.targetRecordId) ?? r.targetRecordId,
        target_kind: 'record',
        relation_kind: r.relationKind,
        data: r.data ?? {},
      });
    } else if (r.targetOrganizationId) {
      list.push({
        id: r.id,
        record_id: r.sourceRecordId,
        target_organization_id: r.targetOrganizationId,
        target_name: orgNames.get(r.targetOrganizationId) ?? r.targetOrganizationId,
        target_kind: 'organization',
        relation_kind: r.relationKind,
        data: r.data ?? {},
      });
    }
    map.set(r.sourceRecordId, list);
  }
  return map;
}

function toInstance(
  row: typeof recordTable.$inferSelect,
  type: typeof recordTypeTable.$inferSelect,
  lines: RecordInstanceLine[],
  relations: RecordInstanceRelation[] = [],
): RecordInstance {
  // 1.0.18: secret fields are never read out; server code uses readRecordSecretDb.
  const header = maskSecretFields(type.apiName, headerToStrings(row.header));
  const name = header.name ?? header.Name ?? '';
  const status = header.status ?? header.Status ?? 'active';
  const createdAt = row.createdAt.toISOString();
  const updatedAt = row.updatedAt.toISOString();
  return {
    id: row.id,
    type_api_name: type.apiName,
    parent_kind: type.parentKind,
    parent_api_name: type.parentApiName,
    name,
    status,
    data: {
      ...header,
      id: header.id || row.id,
      created_at: header.created_at || createdAt,
      updated_at: header.updated_at || updatedAt,
      ...(row.createdBy && !header.created_by ? { created_by: row.createdBy } : {}),
    },
    lines: lines.length ? lines : undefined,
    relations: relations.length ? relations : undefined,
    org_id: row.orgId,
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

/**
 * Organization auto-preset: explicit org_id, else the Primary Org, else the type tenant root.
 */
async function resolveOrgIdForCreate(
  explicitOrgId: string | undefined,
  createdBy: string | null,
  typeOrgId: string,
): Promise<{ ok: true; orgId: string } | { ok: false; code: string; message: string }> {
  const db = getDb();
  if (explicitOrgId) {
    const rows = await db
      .select({ id: organizationsTable.id })
      .from(organizationsTable)
      .where(eq(organizationsTable.id, explicitOrgId))
      .limit(1);
    if (!rows.length)
      return {
        ok: false,
        code: 'ORG_NOT_FOUND',
        message: 'org_id does not reference an existing organization.',
      };
    return { ok: true, orgId: explicitOrgId };
  }
  const orgs = await db.select().from(organizationsTable);
  const primary = orgs.find((row) => (row.data as Record<string, unknown> | null)?.is_primary === true);
  if (primary) return { ok: true, orgId: primary.id };
  void createdBy;
  return { ok: true, orgId: typeOrgId };
}

export type DbRecordFilters = {
  type_api_name?: string;
  parent_kind?: string;
  parent_api_name?: string;
};

export async function listRecordsDb(
  filters: DbRecordFilters,
): Promise<RecordInstance[]> {
  await ensureRecordTypesFromRegistry();
  const db = getDb();
  const conds = [];
  if (filters.type_api_name)
    conds.push(eq(recordTypeTable.apiName, filters.type_api_name));
  if (filters.parent_kind)
    conds.push(eq(recordTypeTable.parentKind, filters.parent_kind));
  if (filters.parent_api_name)
    conds.push(eq(recordTypeTable.parentApiName, filters.parent_api_name));
  const rows = await db
    .select({ record: recordTable, type: recordTypeTable })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(recordTable.createdAt);
  const ids = rows.map((r) => r.record.id);
  const typeById = new Map(rows.map((r) => [r.record.id, r.type.apiName]));
  const linesMap = await loadLinesForRecords(ids, typeById);
  const relationsMap = await loadRelations(ids);
  return rows.map((r) =>
    toInstance(
      r.record,
      r.type,
      linesMap.get(r.record.id) ?? [],
      relationsMap.get(r.record.id) ?? [],
    ),
  );
}

/**
 * The records of one type holding only the named fields, on the record and on its lines, and no
 * relations (1.0.49, OI-46). For work that reads every record of a type for a few of its fields:
 * a save refreshing the statistics its type feeds read every record whole before. The database
 * picks the fields out; the values are the stored ones, and a record is built by the same
 * `toInstance` as a whole read, in the same order, so what is worked out from them is the same.
 * Not for Statistics, whose lines live in their own table.
 */
export async function listRecordFieldsDb(typeApiName: string, fields: string[]): Promise<RecordInstance[]> {
  await ensureRecordTypesFromRegistry();
  const db = getDb();
  // What `toInstance` itself reads from a header, besides the fields asked for.
  const headerKeys = [...new Set([...fields, 'name', 'Name', 'status', 'Status', 'id', 'created_at', 'updated_at', 'created_by'])];
  const only = (column: typeof recordTable.header | typeof recordLineTable.data, keys: string[]) =>
    keys.length
      ? sql<unknown>`jsonb_strip_nulls(jsonb_build_object(${sql.join(keys.map((key) => sql`${key}::text, ${column} -> ${key}::text`), sql`, `)}))`
      : sql<unknown>`'{}'::jsonb`;
  const rows = await db
    .select({ record: { ...getTableColumns(recordTable), header: only(recordTable.header, headerKeys) }, type: recordTypeTable })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTypeTable.apiName, typeApiName))
    .orderBy(recordTable.createdAt);
  const lineKeys = [...new Set(fields)];
  const lineRows = await db
    .select({ id: recordLineTable.id, recordId: recordLineTable.recordId, lineGroup: recordLineTable.lineGroup, position: recordLineTable.position, data: only(recordLineTable.data, lineKeys) })
    .from(recordLineTable)
    .innerJoin(recordTable, eq(recordLineTable.recordId, recordTable.id))
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTypeTable.apiName, typeApiName))
    .orderBy(recordLineTable.position, recordLineTable.createdAt);
  const linesMap = new Map<string, RecordInstanceLine[]>();
  for (const ln of lineRows) {
    if (!ln.recordId) continue;
    const list = linesMap.get(ln.recordId) ?? [];
    list.push({ id: ln.id, record_id: ln.recordId, line_group: ln.lineGroup ?? undefined, data: textValues(ln.data), sort_order: ln.position });
    linesMap.set(ln.recordId, list);
  }
  return rows.map((r) => toInstance(r.record as typeof recordTable.$inferSelect, r.type, linesMap.get(r.record.id) ?? []));
}

export async function getRecordDb(id: string): Promise<RecordInstance | null> {
  await ensureRecordTypesFromRegistry();
  const db = getDb();
  const rows = await db
    .select({ record: recordTable, type: recordTypeTable })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTable.id, id))
    .limit(1);
  if (!rows.length) return null;
  const typeById = new Map([[id, rows[0].type.apiName]]);
  if (rows[0].type.apiName === "statistics") {
    await seedStatLinesForHeader(id);
  }
  const linesMap = await loadLinesForRecords([id], typeById);
  const relationsMap = await loadRelations([id]);
  return toInstance(
    rows[0].record,
    rows[0].type,
    linesMap.get(id) ?? [],
    relationsMap.get(id) ?? [],
  );
}

export async function createRecordDb(
  input: CreateInstanceInput,
  opts?: { createdBy?: string | null },
): Promise<CreateInstanceResult> {
  if (!input.type_api_name?.trim())
    return { ok: false, code: 'TYPE_REQUIRED', message: 'type_api_name is required.' };
  if (!input.parent_kind?.trim())
    return { ok: false, code: 'PARENT_KIND_REQUIRED', message: 'parent_kind is required.' };
  if (!input.parent_api_name?.trim())
    return { ok: false, code: 'PARENT_REQUIRED', message: 'parent_api_name is required.' };
  if (!input.name?.trim())
    return { ok: false, code: 'NAME_REQUIRED', message: 'name is required.' };

  await ensureRecordTypesFromRegistry();
  const db = getDb();
  const typeRows = await db
    .select()
    .from(recordTypeTable)
    .where(eq(recordTypeTable.apiName, input.type_api_name.trim()))
    .limit(1);
  const type = typeRows[0];
  if (!type)
    return {
      ok: false,
      code: 'TYPE_NOT_FOUND',
      message: `Record type '${input.type_api_name}' is not registered.`,
    };

  const orgResolved = await resolveOrgIdForCreate(
    input.org_id,
    opts?.createdBy ?? null,
    type.orgId,
  );
  if (!orgResolved.ok) {
    return { ok: false, code: orgResolved.code, message: orgResolved.message };
  }

  let header: Record<string, string> = { ...(input.data ?? {}) };
  header.name = input.name.trim();
  // 1.0.26: a Status sent in data (or its default, set by the save pipeline) counts when none is sent beside it.
  header.status = input.status || String(header.status ?? '').trim() || 'active';
  header = sealSecretFields(type.apiName, header, null);


  const stableId = input.id?.trim();
  let recordId: string;
  try {
    // 1.0.26: Number automatically fields take their number in the same transaction as the
    // insert (record-numbers.ts): never shared by two saves, given back when the insert fails.
    recordId = await db.transaction(async (tx) => {
      await takeRecordNumbers(tx, { id: type.id, apiName: type.apiName }, header);
      const inserted = await tx
        .insert(recordTable)
        .values({
          ...(stableId ? { id: stableId } : {}),
          orgId: orgResolved.orgId,
          recordTypeId: type.id,
          header,
          createdBy: opts?.createdBy ?? null,
        })
        .returning({ id: recordTable.id });
      return inserted[0].id;
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (stableId && /unique|duplicate/i.test(msg)) {
      return { ok: false, code: 'ID_EXISTS', message: `Instance '${stableId}' already exists.` };
    }
    throw e;
  }

  if (type.apiName === 'statistics') {
    await seedStatLinesForHeader(recordId);
  } else {
    const lines = input.lines ?? [];
    if (lines.length) await replaceRecordLines(recordId, lines, defaultLineGroup(type));
  }

  // #249 Slice E2 (rev E section 3.2): executive one-to-many relations.
  // Exactly one of record_id / organization_id per relation row (CHECK).
  const relations = input.relations ?? [];
  if (relations.length) {
    for (const rel of relations) {
      if (rel.record_id) {
        await db.insert(recordRelationsTable).values({
          orgId: orgResolved.orgId,
          sourceRecordId: recordId,
          targetRecordId: rel.record_id,
          relationKind: rel.relation_kind ?? 'related',
          data: rel.data ?? {},
        });
      } else if (rel.organization_id) {
        await db.insert(recordRelationsTable).values({
          orgId: orgResolved.orgId,
          sourceRecordId: recordId,
          targetOrganizationId: rel.organization_id,
          relationKind: rel.relation_kind ?? 'related',
          data: rel.data ?? {},
        });
      }
    }
  }

  // 1.0.51: a tick one bridge may have on per organization (a Location's Primary address) is taken off the others.
  if (relations.length) await releaseSinglesOf(recordId);

  const instance = await getRecordDb(recordId);
  return instance
    ? { ok: true, instance }
    : { ok: false, code: 'CREATE_FAILED', message: 'Record insert did not return a row.' };
}

export async function updateRecordDb(
  id: string,
  input: UpdateInstanceInput,
): Promise<UpdateInstanceResult> {
  await ensureRecordTypesFromRegistry();
  const db = getDb();
  const cur = await db.select().from(recordTable).where(eq(recordTable.id, id)).limit(1);
  if (!cur.length)
    return { ok: false, code: 'NOT_FOUND', message: `Instance '${id}' not found.` };

  const curHeader = headerToStrings(cur[0].header);
  let nextHeader: Record<string, string> = { ...curHeader };
  if (input.data !== undefined) {
    // Fixture semantics: data replaces wholesale; name/status re-stamped below.
    for (const k of Object.keys(nextHeader)) {
      if (k !== 'name' && k !== 'Name' && k !== 'status' && k !== 'Status') delete nextHeader[k];
    }
    Object.assign(nextHeader, input.data);
  }
  if (input.name !== undefined) nextHeader.name = input.name.trim();
  if (input.status !== undefined) nextHeader.status = input.status;

  const curType = await db
    .select({ apiName: recordTypeTable.apiName })
    .from(recordTypeTable)
    .where(eq(recordTypeTable.id, cur[0].recordTypeId))
    .limit(1);
  if (curType[0]?.apiName) nextHeader = sealSecretFields(curType[0].apiName, nextHeader, curHeader);

  // #249 Slice E2 (rev E section 2.5): org field is user-changeable per record.
  // Validate the target organization exists before moving the record.
  let orgUpdate: { orgId: string } | undefined;
  if (input.org_id !== undefined) {
    if (!input.org_id.trim()) {
      return {
        ok: false,
        code: 'ORG_REQUIRED',
        message: 'org_id cannot be empty; omit it to keep the current organization.',
      };
    }
    const orgRows = await db
      .select({ id: organizationsTable.id })
      .from(organizationsTable)
      .where(eq(organizationsTable.id, input.org_id.trim()))
      .limit(1);
    if (!orgRows.length) {
      return {
        ok: false,
        code: 'ORG_NOT_FOUND',
        message: 'org_id does not reference an existing organization.',
      };
    }
    orgUpdate = { orgId: orgRows[0].id };
  }

  await db
    .update(recordTable)
    .set({
      header: nextHeader,
      updatedAt: new Date(),
      ...(orgUpdate ? { orgId: orgUpdate.orgId } : {}),
    })
    .where(eq(recordTable.id, id));


  if (input.lines !== undefined) {
    const typeRows = await db
      .select({ apiName: recordTypeTable.apiName, structure: recordTypeTable.structure })
      .from(recordTypeTable)
      .where(eq(recordTypeTable.id, cur[0].recordTypeId))
      .limit(1);
    if (typeRows[0] && typeRows[0].apiName !== 'statistics') {
      await replaceRecordLines(id, input.lines, defaultLineGroup(typeRows[0]));
    }
  }

  // #249 Slice E2: relations replace-in-full (same fixture semantics as lines).
  // 1.0.35: a bridge that is in the new list already (same kind, same other end) is kept as it is,
  // with its own fields and the moment it was made (an integration's Timing on a Schedule, and the
  // rule that a Schedule's past times do not run for it). Only the others are removed and added.
  if (input.relations !== undefined) {
    const kindOf = (rel: { relation_kind?: string }) => rel.relation_kind ?? 'related';
    const keyOf = (kind: string, recordId?: string | null, orgId?: string | null) => `${kind}|${recordId ?? ''}|${orgId ?? ''}`;
    const existing = await db
      .select()
      .from(recordRelationsTable)
      .where(eq(recordRelationsTable.sourceRecordId, id));
    const kept = new Map(existing.map((row) => [keyOf(row.relationKind, row.targetRecordId, row.targetOrganizationId), row]));
    const wanted = new Set<string>();
    for (const rel of input.relations) {
      if (!rel.record_id && !rel.organization_id) continue;
      const key = keyOf(kindOf(rel), rel.record_id ?? null, rel.record_id ? null : rel.organization_id);
      wanted.add(key);
      const row = kept.get(key);
      if (row) {
        if (rel.data !== undefined) {
          await db.update(recordRelationsTable).set({ data: rel.data, updatedAt: new Date() }).where(eq(recordRelationsTable.id, row.id));
        }
        continue;
      }
      await db.insert(recordRelationsTable).values({
        orgId: cur[0].orgId,
        sourceRecordId: id,
        ...(rel.record_id ? { targetRecordId: rel.record_id } : { targetOrganizationId: rel.organization_id }),
        relationKind: kindOf(rel),
        data: rel.data ?? {},
      });
    }
    for (const [key, row] of kept) {
      if (!wanted.has(key)) await db.delete(recordRelationsTable).where(eq(recordRelationsTable.id, row.id));
    }
    await releaseSinglesOf(id);
  }

  const typeAfter = await db
    .select({ apiName: recordTypeTable.apiName })
    .from(recordTypeTable)
    .where(eq(recordTypeTable.id, cur[0].recordTypeId))
    .limit(1);
  if (typeAfter[0]?.apiName === 'statistics') {
    await restampStatLinesForHeader(id);
  }

  const instance = await getRecordDb(id);
  return instance
    ? { ok: true, instance }
    : { ok: false, code: 'UPDATE_FAILED', message: 'Record update did not return a row.' };
}

/**
 * 1.0.18: the plain value of a secret field, for server code only (system mail,
 * integrations). Null when the record or value is missing, or it cannot be decrypted.
 */
export async function readRecordSecretDb(id: string, field: string): Promise<string | null> {
  const db = getDb();
  const rows = await db
    .select({ header: recordTable.header, type: recordTypeTable.apiName })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTable.id, id))
    .limit(1);
  if (!rows.length) return null;
  const raw = headerToStrings(rows[0].header)[field];
  if (!raw) return null;
  const plain = decryptSecret(raw);
  if (plain === null) console.warn(`Secret ${rows[0].type}.${field} on ${id} could not be decrypted (data key changed?).`);
  return plain;
}

/**
 * 1.0.18: encrypt secret values stored in plain text before 1.0.18. Runs at
 * start-up; touches only the secret fields, and not updated_at. Returns the count.
 */
export async function encryptPlainSecretsDb(typeApiNames: string[]): Promise<number> {
  const db = getDb();
  let count = 0;
  for (const typeApiName of typeApiNames) {
    const fields = secretFieldsFor(typeApiName);
    if (!fields.length) continue;
    const rows = await db
      .select({ id: recordTable.id, header: recordTable.header })
      .from(recordTable)
      .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
      .where(eq(recordTypeTable.apiName, typeApiName));
    for (const row of rows) {
      const header = headerToStrings(row.header);
      const plain = fields.filter((f) => header[f] && !isEncrypted(header[f]));
      if (!plain.length) continue;
      const before = JSON.stringify(row.header);
      for (const f of plain) header[f] = encryptSecret(header[f]);
      // Only when nobody saved the record in between.
      await db
        .update(recordTable)
        .set({ header })
        .where(and(eq(recordTable.id, row.id), sql`${recordTable.header}::text = ${before}::jsonb::text`));
      count++;
    }
  }
  return count;
}

/**
 * 1.0.20: set one plain header field without a save (no pipeline, no updated_at),
 * for bookkeeping such as a credential's Last used. Never for secret fields.
 */
export async function touchRecordFieldDb(id: string, field: string, value: string): Promise<void> {
  const db = getDb();
  await db
    .update(recordTable)
    .set({ header: sql`jsonb_set(${recordTable.header}, ${`{${field}}`}::text[], to_jsonb(${value}::text))` })
    .where(eq(recordTable.id, id));
}

/** Set one field in a line's data without touching updated_at (a Users line's Last used, 1.0.20). */
export async function touchLineFieldDb(lineId: string, field: string, value: string): Promise<void> {
  const db = getDb();
  await db
    .update(recordLineTable)
    .set({ data: sql`jsonb_set(${recordLineTable.data}, ${`{${field}}`}::text[], to_jsonb(${value}::text))` })
    .where(eq(recordLineTable.id, lineId));
}

export async function deleteRecordDb(id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(recordTable)
    .where(eq(recordTable.id, id))
    .returning({ id: recordTable.id });
  return deleted.length > 0;
}

// ---------------------------------------------------------------------------
// #244 Slice F (D1 cutover): organization-attached lines (C3 design note):
// record_line rows attached to an organization (record_line.organization_id +
// line_group). Integrations are NOT stored here any more: they are
// vendor_integration records (1.0.20 migration 0023 moved the old
// line_group='integrations' rows into records). The E1 XOR CHECK
// (record_line_parent_check) guarantees exactly one of record_id /
// organization_id per row, so org-attached lines never collide with
// record-attached lines.
// ---------------------------------------------------------------------------

export interface OrgLineRow {
  id: string;
  organization_id: string;
  line_group: string;
  data: Record<string, string>;
  sort_order: number;
}

function mapOrgLineRow(ln: typeof recordLineTable.$inferSelect): OrgLineRow {
  return {
    id: ln.id,
    organization_id: ln.organizationId ?? '',
    line_group: ln.lineGroup ?? '',
    data: textValues(ln.data),
    sort_order: ln.position,
  };
}

export async function listOrgLinesDb(
  organizationId: string,
  lineGroup: string,
): Promise<OrgLineRow[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(recordLineTable)
    .where(
      and(
        eq(recordLineTable.organizationId, organizationId),
        eq(recordLineTable.lineGroup, lineGroup),
      ),
    )
    .orderBy(recordLineTable.position, recordLineTable.createdAt);
  return rows.map(mapOrgLineRow);
}

export async function createOrgLineDb(
  organizationId: string,
  lineGroup: string,
  data: Record<string, string>,
): Promise<{ ok: true; line: OrgLineRow } | { ok: false; code: string; message: string }> {
  const db = getDb();
  const org = await db
    .select({ id: organizationsTable.id })
    .from(organizationsTable)
    .where(eq(organizationsTable.id, organizationId))
    .limit(1);
  if (!org.length) {
    return { ok: false, code: 'ORG_NOT_FOUND', message: 'Organization not found.' };
  }
  const next = await db
    .select({ m: sql`coalesce(max(${recordLineTable.position}), -1) + 1` })
    .from(recordLineTable)
    .where(
      and(
        eq(recordLineTable.organizationId, organizationId),
        eq(recordLineTable.lineGroup, lineGroup),
      ),
    );
  const inserted = await db
    .insert(recordLineTable)
    .values({
      organizationId,
      lineGroup,
      position: Number(next[0]?.m ?? 0),
      data,
    })
    .returning();
  return { ok: true, line: mapOrgLineRow(inserted[0]) };
}

export async function updateOrgLineDb(
  organizationId: string,
  lineId: string,
  lineGroup: string,
  data: Record<string, string>,
): Promise<{ ok: true; line: OrgLineRow } | { ok: false; code: string; message: string }> {
  const db = getDb();
  const updated = await db
    .update(recordLineTable)
    .set({ data, updatedAt: new Date() })
    .where(
      and(
        eq(recordLineTable.id, lineId),
        eq(recordLineTable.organizationId, organizationId),
        eq(recordLineTable.lineGroup, lineGroup),
      ),
    )
    .returning();
  if (!updated.length) {
    return { ok: false, code: 'NOT_FOUND', message: 'Line not found.' };
  }
  return { ok: true, line: mapOrgLineRow(updated[0]) };
}

export async function deleteOrgLineDb(
  organizationId: string,
  lineId: string,
  lineGroup: string,
): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(recordLineTable)
    .where(
      and(
        eq(recordLineTable.id, lineId),
        eq(recordLineTable.organizationId, organizationId),
        eq(recordLineTable.lineGroup, lineGroup),
      ),
    )
    .returning({ id: recordLineTable.id });
  return deleted.length > 0;
}
