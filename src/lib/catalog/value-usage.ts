/**
 * Where a picklist value is used, and renaming or replacing it everywhere (1.0.32, open item OI-20).
 *
 * A picklist value has a developer value (`api_value`, what records store) and a label (what people
 * see). Changing the label touches nothing else. Changing the developer value, or deleting a value
 * with a replacement, must follow every record and line that holds it: `valueUsage` counts them and
 * `replaceValueInRecords` rewrites them, straight in the store (nothing else about the records
 * changes, so no calculation or stock posting runs).
 *
 * Before 1.0.32 the count and the rewrite looked only at records held in memory, so on a database
 * install a deleted value stayed on its records.
 */
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import type { RecordInstance } from "@/lib/fixtures/record-instances";

// The store is loaded when needed, so the pure helpers below can be tested without a database.
async function store() {
  const [{ adapter }, catalog, instances, types] = await Promise.all([
    import("@/lib/data/adapter"),
    import("@/lib/fixtures/catalog"),
    import("@/lib/fixtures/record-instances"),
    import("@/lib/fixtures/record-types"),
  ]);
  return { adapter, catalog, instances, types };
}

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const SPLIT = /\s*[;,]\s*/;

/** Does a stored field value hold `value` (alone, or as one of a multi-picklist's values)? */
export function holdsValue(stored: unknown, value: string): boolean {
  const s = text(stored);
  if (!s) return false;
  return s === value || s.split(SPLIT).includes(value);
}

/** The stored value with `from` swapped for `to` (a multi-picklist keeps its other values and its separator). */
export function swapValue(stored: unknown, from: string, to: string): string {
  const s = text(stored);
  if (s === from) return to;
  const sep = s.includes(";") ? ";" : ",";
  const parts = s.split(SPLIT).map((p) => (p === from ? to : p));
  return [...new Set(parts)].join(sep);
}

type Use = { type_api_name: string; label: string; records: number; lines: number };
/** `rules` (1.0.33): filters, buttons and posting values that name the value (`valueRules`). */
export type ValueUsage = { records: number; lines: number; defaults: number; rules: number; by_type: Use[] };
export type RuleHits = { fields: number; types: number; statistics: number };

async function fieldsOf(valueSetApiName: string): Promise<FieldDefinition[]> {
  const { catalog } = await store();
  return catalog.listAllFieldDefinitionsEverywhere().filter((f) => f.value_set_api_name === valueSetApiName);
}

async function recordsOf(typeApiName: string): Promise<RecordInstance[]> {
  const { adapter, instances } = await store();
  return adapter.listRecords ? adapter.listRecords({ type_api_name: typeApiName }) : instances.listInstances({ type_api_name: typeApiName });
}

/** Walk every record whose type has a field on this picklist. `visit` returns the changed record, or null. */
async function walk(
  valueSetApiName: string,
  visit: (record: RecordInstance, header: string[], lines: string[]) => Promise<{ records: number; lines: number }>,
): Promise<Use[]> {
  const fields = await fieldsOf(valueSetApiName);
  const { types } = await store();
  const byObject = new Map<string, FieldDefinition[]>();
  for (const f of fields) byObject.set(f.object_api_name, [...(byObject.get(f.object_api_name) ?? []), f]);
  const out: Use[] = [];
  for (const type of types.listRecordTypes({ active_only: false })) {
    const own = byObject.get(type.object_api_name || type.api_name);
    if (!own?.length) continue;
    const header = own.filter((f) => f.zone_role !== "list").map((f) => f.api_name);
    const lines = own.filter((f) => f.zone_role === "list").map((f) => f.api_name);
    const use: Use = { type_api_name: type.api_name, label: type.label, records: 0, lines: 0 };
    for (const record of await recordsOf(type.api_name)) {
      const hit = await visit(record, header, lines);
      use.records += hit.records;
      use.lines += hit.lines;
    }
    if (use.records || use.lines) out.push(use);
  }
  return out;
}

/** How many records and lines hold this value, by record type; and how many fields default to it. */
export async function valueUsage(valueSetApiName: string, apiValue: string): Promise<ValueUsage> {
  const by_type = await walk(valueSetApiName, async (record, header, lines) => ({
    records: header.some((f) => holdsValue(record.data?.[f], apiValue)) || (header.includes("status") && text(record.status) === apiValue) ? 1 : 0,
    lines: (record.lines ?? []).filter((l) => lines.some((f) => holdsValue(l.data?.[f], apiValue))).length,
  }));
  return {
    records: by_type.reduce((n, u) => n + u.records, 0),
    lines: by_type.reduce((n, u) => n + u.lines, 0),
    defaults: (await fieldsOf(valueSetApiName)).filter((f) => holdsValue(f.default_value, apiValue)).length,
    rules: ruleCount(await valueRules(valueSetApiName, apiValue, null)),
    by_type,
  };
}

/** Rewrite every record and line that holds `from` to hold `to`. Returns what changed. */
export async function replaceValueInRecords(valueSetApiName: string, from: string, to: string): Promise<{ records: number; lines: number }> {
  const by_type = await walk(valueSetApiName, async (record, header, lines) => {
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(record.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
    let headerHit = false;
    for (const f of header) {
      if (!holdsValue(data[f], from)) continue;
      data[f] = swapValue(data[f], from, to);
      headerHit = true;
    }
    const statusHit = header.includes("status") && text(record.status) === from;
    let lineHits = 0;
    const nextLines = (record.lines ?? []).map((line) => {
      const lineData: Record<string, string> = {};
      for (const [k, v] of Object.entries(line.data ?? {})) lineData[k] = v === null || v === undefined ? "" : String(v);
      let hit = false;
      for (const f of lines) {
        if (!holdsValue(lineData[f], from)) continue;
        lineData[f] = swapValue(lineData[f], from, to);
        hit = true;
      }
      if (hit) lineHits++;
      return { id: line.id, line_group: line.line_group ?? undefined, data: lineData };
    });
    if (!headerHit && !statusHit && !lineHits) return { records: 0, lines: 0 };
    const { adapter, instances } = await store();
    if (adapter.updateRecord) {
      await adapter.updateRecord(record.id, { ...(statusHit ? { status: to } : {}), data, ...(lineHits ? { lines: nextLines } : {}) });
    } else {
      instances.updateInstance(record.id, { ...(statusHit ? { status: to } : {}), data, ...(lineHits ? { lines: nextLines } : {}) });
    }
    return { records: headerHit || statusHit ? 1 : 0, lines: lineHits };
  });
  return { records: by_type.reduce((n, u) => n + u.records, 0), lines: by_type.reduce((n, u) => n + u.lines, 0) };
}

export const ruleCount = (hits: RuleHits) => hits.fields + hits.types + hits.statistics;

/**
 * 1.0.33 (OI-22): the rules that name a value, counted (`to: null`) or rewritten to name `to`.
 *   fields      a lookup field's filter, a summary field's filter
 *   types       a Custom Record type's stock posting values, statistic feed filter, buttons, and
 *               the kinds its Money rule counts as In, Out or Made (1.0.46)
 *   statistics  a statistic's filters ("Only where", "And only where"); each one is recomputed
 * A rule counts only when the field it tests takes its values from this picklist.
 */
export async function valueRules(valueSetApiName: string, from: string, to: string | null): Promise<RuleHits> {
  const { adapter, catalog, instances, types } = await store();
  const { renameInSlot } = await import("@/lib/catalog/value-rules");
  const fields = catalog.renameValueInFieldRules(valueSetApiName, from, to);
  const usesSet = (object: string, field: string) => catalog.fieldUsesValueSet(object, field, valueSetApiName);
  const typeHits = types.renameValueInTypeRules(usesSet, from, to);

  let statistics = 0;
  const all = adapter.listRecords ? await adapter.listRecords({ type_api_name: "statistics" }) : instances.listInstances({ type_api_name: "statistics" });
  for (const statistic of all) {
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(statistic.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
    const sourceType = types.getRecordType(text(data.source_record_type));
    if (!sourceType) continue;
    const object = sourceType.object_api_name || sourceType.api_name;
    let hit = 0;
    for (const [fieldKey, valueKey] of [["source_filter_field", "source_filter_value"], ["source_filter_field_2", "source_filter_value_2"]]) {
      if (!usesSet(object, text(data[fieldKey]))) continue;
      hit += renameInSlot(data[valueKey], (next) => { data[valueKey] = next; }, from, to);
    }
    if (!hit) continue;
    statistics += 1;
    if (to === null) continue;
    if (adapter.updateRecord) {
      await adapter.updateRecord(statistic.id, { data });
      // Its records already hold the new value: recompute, so its graph is as it was.
      const { refreshStatisticFromSource } = await import("@/lib/statistics/record-source");
      await refreshStatisticFromSource(statistic.id);
    } else {
      instances.updateInstance(statistic.id, { data });
    }
  }
  return { fields, types: typeHits, statistics };
}
