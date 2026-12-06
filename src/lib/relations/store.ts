/**
 * Bridging records in the database (1.0.35). Server only.
 *
 * One table, `record_relations`: a source record, a target record or organization, the kind, and
 * the bridge's own fields (`data`). This file reads a record's bridges from either end, grouped by
 * kind for the Related box, and adds, changes and removes one bridge at a time. The checks live
 * here so the screen and the API cannot differ: the kind must exist, the two ends must be of the
 * kind's two types, and the same pair is bridged once per kind.
 */
import { and, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  organizations as organizationsTable,
  record as recordTable,
  recordRelations as relationsTable,
  recordType as recordTypeTable,
} from "@/lib/db/schema";
import { getRecordType } from "@/lib/fixtures/record-types";
import {
  checkBridgeData,
  getRelationKind,
  kindsForType,
  ORGANIZATION_TARGET,
  type KindSide,
  type RelationField,
  type RelationKind,
} from "@/lib/relations/kinds";
import { releaseOtherSingles } from "@/lib/relations/single";

export type RecordRef = {
  id: string;
  type: string;
  name: string;
  status: string;
  org_id: string;
  data: Record<string, unknown>;
  created_at: string;
};

export type RelatedRow = {
  id: string;
  record_id?: string;
  organization_id?: string;
  name: string;
  status?: string;
  data: Record<string, unknown>;
  /** One line about this row from the kind's own rule (e.g. when the integration next runs). */
  summary?: string;
  created_at: string;
};

export type RelatedGroup = {
  kind: string;
  side: KindSide;
  label: string;
  add_label: string;
  /** The type at the other end: a record type api_name, or "organization". */
  other_type: string;
  other_type_label: string;
  fields: RelationField[];
  note?: string;
  rows: RelatedRow[];
};

/** Something that uses a record without a bridge: a setting that names it (1.0.42). */
export type SettingUse = {
  /** What uses it, e.g. "Backups". */
  label: string;
  /** One sentence on how. */
  detail: string;
  /** Where that is set, when there is a screen for it. */
  href?: string;
  link?: string;
};

/**
 * What uses a record (1.0.42): the records bridged to it that follow it (the kind's `user` end)
 * and the settings that name it. `total` is how many things a change to the record reaches.
 */
export type UsedBy = {
  total: number;
  /** Per type that uses it, A to Z, zero counts left out. */
  parts: Array<{ type: string; label: string; count: number }>;
  settings: SettingUse[];
};

export type BridgeRow = {
  id: string;
  kind: string;
  source_record_id: string;
  target_record_id: string | null;
  target_organization_id: string | null;
  data: Record<string, unknown>;
  created_at: string;
};

export type BridgeFail = { ok: false; status: number; code: string; message: string };
export type BridgeResult = { ok: true; bridge: BridgeRow } | BridgeFail;

const fail = (status: number, code: string, message: string): BridgeFail => ({ ok: false, status, code, message });

function typeLabel(apiName: string): string {
  if (apiName === ORGANIZATION_TARGET) return "Organizations";
  return getRecordType(apiName)?.label ?? apiName;
}

function toBridge(row: typeof relationsTable.$inferSelect): BridgeRow {
  return {
    id: row.id,
    kind: row.relationKind,
    source_record_id: row.sourceRecordId,
    target_record_id: row.targetRecordId,
    target_organization_id: row.targetOrganizationId,
    data: (row.data ?? {}) as Record<string, unknown>,
    created_at: row.createdAt.toISOString(),
  };
}

export async function loadRecordRefs(ids: string[]): Promise<Map<string, RecordRef>> {
  const out = new Map<string, RecordRef>();
  const wanted = [...new Set(ids.filter(Boolean))];
  if (!wanted.length) return out;
  const rows = await getDb()
    .select({ id: recordTable.id, header: recordTable.header, orgId: recordTable.orgId, createdAt: recordTable.createdAt, type: recordTypeTable.apiName })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(inArray(recordTable.id, wanted));
  for (const row of rows) {
    const header = (row.header ?? {}) as Record<string, unknown>;
    out.set(row.id, {
      id: row.id,
      type: row.type,
      name: typeof header.name === "string" && header.name ? header.name : row.id,
      status: typeof header.status === "string" ? header.status : "",
      org_id: row.orgId,
      data: header,
      created_at: row.createdAt.toISOString(),
    });
  }
  return out;
}

/** Every record of one type (1.0.54: a list column worked out for each record, such as an Event's next time). */
export async function recordRefsOfType(typeApiName: string): Promise<RecordRef[]> {
  const rows = await getDb()
    .select({ id: recordTable.id })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTypeTable.apiName, typeApiName));
  return [...(await loadRecordRefs(rows.map((row) => row.id))).values()];
}

/** Every bridge of one kind (the integration engine reads `schedule_integration` this way). */
export async function bridgesOfKind(kind: string): Promise<BridgeRow[]> {
  const rows = await getDb().select().from(relationsTable).where(eq(relationsTable.relationKind, kind)).orderBy(relationsTable.createdAt);
  return rows.map(toBridge);
}

export async function bridgesOfRecord(recordId: string): Promise<BridgeRow[]> {
  const rows = await getDb()
    .select()
    .from(relationsTable)
    .where(or(eq(relationsTable.sourceRecordId, recordId), eq(relationsTable.targetRecordId, recordId)))
    .orderBy(relationsTable.createdAt);
  return rows.map(toBridge);
}

export type GroupNotes = (input: {
  kind: RelationKind;
  side: KindSide;
  record: RecordRef;
  rows: Array<{ bridge: BridgeRow; other: RecordRef | null }>;
}) => Promise<{ note?: string; summaries?: Map<string, string> }> | { note?: string; summaries?: Map<string, string> };

// On globalThis: this module loads once per bundle, and the kind that registers may load in another.
const noteMakers = ((globalThis as Record<string, unknown>).__vbaRelationNotes__ ??= new Map<string, GroupNotes>()) as Map<string, GroupNotes>;

/** A kind's own words for its group in the Related box (when it next runs, which timer applies). */
export function registerGroupNotes(kind: string, make: GroupNotes): void {
  noteMakers.set(kind, make);
}

export type SettingUses = (record: RecordRef) => Promise<SettingUse[]> | SettingUse[];

const settingUses = ((globalThis as Record<string, unknown>).__vbaSettingUses__ ??= new Map<string, Map<string, SettingUses>>()) as Map<string, Map<string, SettingUses>>;

/** A setting that can name a record of this type says here when it does (`key` names the setting). */
export function registerSettingUses(typeApiName: string, key: string, make: SettingUses): void {
  const makers = settingUses.get(typeApiName) ?? new Map<string, SettingUses>();
  makers.set(key, make);
  settingUses.set(typeApiName, makers);
}

/**
 * The record's bridges, one group per kind its type takes part in (empty groups included, so the
 * screen can offer Add), plus `other`: bridges of a kind that is not in the list of kinds, and
 * `used_by`: what uses the record (null for a type nothing can use). 1.0.49 (OI-56): it also
 * counts the records that point at this one through a lookup field.
 */
export async function relatedGroups(recordId: string): Promise<{ record: RecordRef; groups: RelatedGroup[]; other: BridgeRow[]; used_by: UsedBy | null } | null> {
  const record = (await loadRecordRefs([recordId])).get(recordId);
  if (!record) return null;
  const bridges = await bridgesOfRecord(recordId);
  const others = await loadRecordRefs(bridges.map((b) => (b.source_record_id === recordId ? b.target_record_id ?? "" : b.source_record_id)));
  const orgIds = [...new Set(bridges.map((b) => b.target_organization_id).filter((v): v is string => !!v))];
  const orgNames = new Map<string, string>();
  if (orgIds.length) {
    const orgRows = await getDb().select({ id: organizationsTable.id, name: organizationsTable.name }).from(organizationsTable).where(inArray(organizationsTable.id, orgIds));
    for (const org of orgRows) orgNames.set(org.id, org.name);
  }
  const groups: RelatedGroup[] = [];
  const used = new Set<string>();
  const users = new Map<string, { type: string; label: string; count: number }>();
  const makers = [...(settingUses.get(record.type)?.values() ?? [])];
  let usable = makers.length > 0;
  for (const { kind, side } of kindsForType(record.type)) {
    const mine = bridges.filter((b) => b.kind === kind.api_name && (side === "source" ? b.source_record_id === recordId : b.target_record_id === recordId));
    for (const b of mine) used.add(b.id);
    const paired = mine.map((bridge) => ({ bridge, other: others.get(side === "source" ? bridge.target_record_id ?? "" : bridge.source_record_id) ?? null }));
    const words = (await noteMakers.get(kind.api_name)?.({ kind, side, record, rows: paired })) ?? {};
    const otherType = side === "source" ? kind.target_type : kind.source_type;
    if (kind.user !== side) {
      // The other end uses this record.
      usable = true;
      const part = users.get(otherType) ?? { type: otherType, label: typeLabel(otherType), count: 0 };
      part.count += mine.length;
      users.set(otherType, part);
    }
    groups.push({
      kind: kind.api_name,
      side,
      label: side === "source" ? kind.source_label : kind.target_label,
      add_label: side === "source" ? kind.source_add : kind.target_add,
      other_type: otherType,
      other_type_label: typeLabel(otherType),
      fields: kind.fields,
      note: words.note,
      rows: paired.map(({ bridge, other }) => ({
        id: bridge.id,
        ...(bridge.target_organization_id && side === "source"
          ? { organization_id: bridge.target_organization_id, name: orgNames.get(bridge.target_organization_id) ?? bridge.target_organization_id }
          : { record_id: other?.id ?? (side === "source" ? bridge.target_record_id ?? "" : bridge.source_record_id), name: other?.name ?? "(record not found)", status: other?.status }),
        data: bridge.data,
        summary: words.summaries?.get(bridge.id),
        created_at: bridge.created_at,
      })),
    });
  }
  let usedBy: UsedBy | null = null;
  if (usable) {
    const settings = (await Promise.all(makers.map((make) => make(record)))).flat().sort((a, b) => a.label.localeCompare(b.label));
    const { pointedAt } = await import("@/lib/records/linked-from");
    const pointing = (await pointedAt(record.type)).get(recordId) ?? [];
    const parts = [...[...users.values()].filter((part) => part.count > 0), ...pointing].sort((a, b) => a.label.localeCompare(b.label));
    usedBy = { total: settings.length + parts.reduce((sum, part) => sum + part.count, 0), parts, settings };
  }
  return { record, groups, other: bridges.filter((b) => !used.has(b.id)), used_by: usedBy };
}

/** Can anything follow a record of this type: a bridge whose other end uses it, or a setting that names one? */
export function typeCanBeUsed(typeApiName: string): boolean {
  return (settingUses.get(typeApiName)?.size ?? 0) > 0 || kindsForType(typeApiName).some(({ kind, side }) => kind.user !== side);
}

/**
 * 1.0.49 (OI-56): the "Used by" number of every record of a type, for a column of its list: the
 * same count an open record shows (settings that name it, bridges whose other end uses it, records
 * that point at it through a lookup). Null for a type nothing can use. A record nothing uses is 0.
 */
export async function usedByCounts(typeApiName: string): Promise<Map<string, number> | null> {
  if (!typeCanBeUsed(typeApiName)) return null;
  const rows = await getDb()
    .select({ id: recordTable.id, header: recordTable.header, orgId: recordTable.orgId, createdAt: recordTable.createdAt })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTypeTable.apiName, typeApiName));
  const counts = new Map<string, number>(rows.map((row) => [row.id, 0]));
  const add = (id: string | null, n: number) => {
    if (id && counts.has(id)) counts.set(id, (counts.get(id) ?? 0) + n);
  };
  for (const { kind, side } of kindsForType(typeApiName)) {
    if (kind.user === side) continue;
    for (const bridge of await bridgesOfKind(kind.api_name)) add(side === "source" ? bridge.source_record_id : bridge.target_record_id, 1);
  }
  const makers = [...(settingUses.get(typeApiName)?.values() ?? [])];
  if (makers.length) {
    for (const row of rows) {
      const header = (row.header ?? {}) as Record<string, unknown>;
      const ref: RecordRef = {
        id: row.id,
        type: typeApiName,
        name: typeof header.name === "string" && header.name ? header.name : row.id,
        status: typeof header.status === "string" ? header.status : "",
        org_id: row.orgId,
        data: header,
        created_at: row.createdAt.toISOString(),
      };
      for (const make of makers) add(row.id, (await make(ref)).length);
    }
  }
  const { pointedAt } = await import("@/lib/records/linked-from");
  for (const [id, parts] of await pointedAt(typeApiName)) add(id, parts.reduce((sum, part) => sum + part.count, 0));
  return counts;
}

export type AddBridgeInput = { kind?: unknown; record_id?: unknown; organization_id?: unknown; data?: unknown };

/** Add one bridge from either end: `recordId` is the open record, `record_id` / `organization_id` the other end. */
export async function addBridge(recordId: string, input: AddBridgeInput): Promise<BridgeResult> {
  const kindName = typeof input.kind === "string" ? input.kind.trim() : "";
  const kind = getRelationKind(kindName);
  if (!kind) {
    return fail(400, "UNKNOWN_KIND", `"${kindName}" is not a kind of bridge. GET /api/catalog/relation-kinds lists them.`);
  }
  const otherRecordId = typeof input.record_id === "string" ? input.record_id.trim() : "";
  const organizationId = typeof input.organization_id === "string" ? input.organization_id.trim() : "";
  if (!!otherRecordId === !!organizationId) {
    return fail(400, "VALIDATION", 'Send exactly one of "record_id" and "organization_id": the other end of the bridge.');
  }
  const refs = await loadRecordRefs([recordId, otherRecordId]);
  const record = refs.get(recordId);
  if (!record) return fail(404, "NOT_FOUND", `Record '${recordId}' not found.`);
  let sourceId = "";
  let targetRecordId: string | null = null;
  let targetOrgId: string | null = null;
  if (organizationId) {
    if (kind.target_type !== ORGANIZATION_TARGET || kind.source_type !== record.type) {
      return fail(400, "WRONG_TYPES", `${kind.api_name} joins ${typeLabel(kind.source_type)} to ${typeLabel(kind.target_type)}. This record is one of ${typeLabel(record.type)} and the other end is an organization.`);
    }
    const org = await getDb().select({ id: organizationsTable.id }).from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1);
    if (!org.length) return fail(404, "OTHER_NOT_FOUND", `Organization '${organizationId}' not found.`);
    sourceId = record.id;
    targetOrgId = organizationId;
  } else {
    const other = refs.get(otherRecordId);
    if (!other) return fail(404, "OTHER_NOT_FOUND", `Record '${otherRecordId}' not found.`);
    if (record.type === kind.source_type && other.type === kind.target_type) {
      sourceId = record.id;
      targetRecordId = other.id;
    } else if (record.type === kind.target_type && other.type === kind.source_type) {
      sourceId = other.id;
      targetRecordId = record.id;
    } else {
      return fail(400, "WRONG_TYPES", `${kind.api_name} joins ${typeLabel(kind.source_type)} to ${typeLabel(kind.target_type)}. These two records are of ${typeLabel(record.type)} and ${typeLabel(other.type)}.`);
    }
  }
  const checked = checkBridgeData(kind, input.data);
  if (!checked.ok) return fail(400, "VALIDATION", checked.message);
  const db = getDb();
  const same = await db
    .select({ id: relationsTable.id })
    .from(relationsTable)
    .where(
      and(
        eq(relationsTable.relationKind, kind.api_name),
        eq(relationsTable.sourceRecordId, sourceId),
        targetRecordId ? eq(relationsTable.targetRecordId, targetRecordId) : eq(relationsTable.targetOrganizationId, targetOrgId ?? ""),
      ),
    )
    .limit(1);
  if (same.length) return fail(409, "EXISTS", "These two are already bridged this way. Change the bridge that exists, or remove it first.");
  const source = sourceId === record.id ? record : refs.get(sourceId);
  const inserted = await db
    .insert(relationsTable)
    .values({
      orgId: source?.org_id ?? record.org_id,
      sourceRecordId: sourceId,
      targetRecordId,
      targetOrganizationId: targetOrgId,
      relationKind: kind.api_name,
      data: checked.data,
    })
    .returning();
  // 1.0.51: a tick only one bridge may have on (a Primary address) is taken off the others.
  await releaseOtherSingles(inserted[0].id);
  return { ok: true, bridge: toBridge(inserted[0]) };
}

/**
 * 1.0.51: the bridges of an organization, for the Related box on its form: one group per kind
 * that joins a record type to an organization (its Locations), empty ones included. Null when
 * there is no such organization.
 */
export async function relatedGroupsOfOrganization(organizationId: string): Promise<{ groups: RelatedGroup[] } | null> {
  const db = getDb();
  const org = await db.select({ id: organizationsTable.id }).from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1);
  if (!org.length) return null;
  const bridges = (await db.select().from(relationsTable).where(eq(relationsTable.targetOrganizationId, organizationId)).orderBy(relationsTable.createdAt)).map(toBridge);
  const others = await loadRecordRefs(bridges.map((b) => b.source_record_id));
  const groups: RelatedGroup[] = kindsForType(ORGANIZATION_TARGET).map(({ kind }) => ({
    kind: kind.api_name,
    side: "target",
    label: kind.target_label,
    add_label: kind.target_add,
    other_type: kind.source_type,
    other_type_label: typeLabel(kind.source_type),
    fields: kind.fields,
    rows: bridges
      .filter((bridge) => bridge.kind === kind.api_name)
      .map((bridge) => {
        const other = others.get(bridge.source_record_id);
        return { id: bridge.id, record_id: bridge.source_record_id, name: other?.name ?? "(record not found)", status: other?.status, data: bridge.data, created_at: bridge.created_at };
      }),
  }));
  return { groups };
}

/** 1.0.51: add one bridge from the organization's end: `record_id` is the record at the other end. */
export async function addBridgeToOrganization(organizationId: string, input: AddBridgeInput): Promise<BridgeResult> {
  const recordId = typeof input.record_id === "string" ? input.record_id.trim() : "";
  if (!recordId) return fail(400, "VALIDATION", 'Send "record_id": the record to bridge to this organization.');
  return addBridge(recordId, { kind: input.kind, organization_id: organizationId, data: input.data });
}

export async function getBridge(id: string): Promise<BridgeRow | null> {
  const rows = await getDb().select().from(relationsTable).where(eq(relationsTable.id, id)).limit(1);
  return rows.length ? toBridge(rows[0]) : null;
}

/** Change a bridge's own fields. Its two ends and its kind never change: remove it and add another. */
export async function updateBridge(id: string, data: unknown): Promise<BridgeResult> {
  const bridge = await getBridge(id);
  if (!bridge) return fail(404, "NOT_FOUND", `Bridge '${id}' not found.`);
  const kind = getRelationKind(bridge.kind);
  if (!kind) return fail(400, "UNKNOWN_KIND", `This bridge is of a kind ("${bridge.kind}") that has no fields to change.`);
  const checked = checkBridgeData(kind, data, bridge.data);
  if (!checked.ok) return fail(400, "VALIDATION", checked.message);
  const rows = await getDb().update(relationsTable).set({ data: checked.data, updatedAt: new Date() }).where(eq(relationsTable.id, id)).returning();
  await releaseOtherSingles(id);
  return { ok: true, bridge: toBridge(rows[0]) };
}

export async function removeBridge(id: string): Promise<BridgeResult> {
  const rows = await getDb().delete(relationsTable).where(eq(relationsTable.id, id)).returning();
  if (!rows.length) return fail(404, "NOT_FOUND", `Bridge '${id}' not found.`);
  return { ok: true, bridge: toBridge(rows[0]) };
}

export type RelationListItem = { record_id?: string; organization_id?: string; relation_kind?: string; data?: Record<string, unknown> };

/**
 * The `relations` list of a record save (POST/PATCH /api/records): every item of a kind in the
 * list of kinds must start at a record of the kind's source type, end at one of its target type,
 * and carry only the kind's fields. Items of a kind that is not in the list pass as before.
 * Returns the list with each item's fields checked, or what is wrong with it.
 */
export async function checkRelationList(sourceType: string, list: RelationListItem[] | undefined): Promise<{ ok: true; relations: RelationListItem[] | undefined } | BridgeFail> {
  if (!Array.isArray(list)) return { ok: true, relations: undefined };
  const known = list.filter((item) => getRelationKind(item?.relation_kind ?? ""));
  if (!known.length) return { ok: true, relations: list };
  const refs = await loadRecordRefs(known.map((item) => item.record_id ?? ""));
  // 1.0.51: an organization named in the list must exist (a Location's organizations are bridges now).
  const orgIds = [...new Set(known.filter((item) => item.organization_id && !item.record_id).map((item) => item.organization_id as string))];
  const orgs = new Set(orgIds.length ? (await getDb().select({ id: organizationsTable.id }).from(organizationsTable).where(inArray(organizationsTable.id, orgIds))).map((o) => o.id) : []);
  const out: RelationListItem[] = [];
  for (const item of list) {
    const kind = getRelationKind(item?.relation_kind ?? "");
    if (!kind) {
      out.push(item);
      continue;
    }
    if (item.organization_id && !item.record_id && !orgs.has(item.organization_id)) return fail(404, "OTHER_NOT_FOUND", `relations: organization '${item.organization_id}' not found.`);
    const targetType = item.organization_id && !item.record_id ? ORGANIZATION_TARGET : refs.get(item.record_id ?? "")?.type;
    if (!targetType) return fail(404, "OTHER_NOT_FOUND", `relations: record '${item.record_id ?? ""}' not found.`);
    if (kind.source_type !== sourceType || kind.target_type !== targetType) {
      return fail(400, "WRONG_TYPES", `relations: ${kind.api_name} starts at one of ${typeLabel(kind.source_type)} and ends at one of ${typeLabel(kind.target_type)}. Here it starts at one of ${typeLabel(sourceType)} and ends at one of ${typeLabel(targetType)}. From the other end, add it with POST /api/records/<id>/relations.`);
    }
    if (item.data === undefined) {
      out.push(item);
      continue;
    }
    const checked = checkBridgeData(kind, item.data);
    if (!checked.ok) return fail(400, "VALIDATION", `relations: ${checked.message}`);
    out.push({ ...item, data: checked.data });
  }
  return { ok: true, relations: out };
}
