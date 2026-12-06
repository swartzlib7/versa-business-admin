/**
 * Totals on a record list (1.0.47, state_payee_payments_project_costs.md §4.2, B5;
 * state_listing_toolbar.md §1.8). The records of one type are grouped by one header field and one
 * or more number fields are added up per group: bills per Counterparty, with Amount and Withheld.
 *
 * - `where`: conditions that must all hold (Document kind is bill, Paid date in 2026). They are the
 *   totals' own: the list's Filter matches any of its chips, so it cannot say "bills paid in 2026".
 * - `show`: when the group field is a lookup, fields of the linked record shown beside each group
 *   (a payee's kind and tax form status).
 * - Amounts are added as they stand, whatever their currency (OI-69).
 *
 * The pure part (matching, grouping, adding up) is at the top; `listTotals` reads the records.
 */
import type { FieldDefinition } from "@/lib/fixtures/catalog";

export type TotalsWhere = { field: string; value: string };
export type TotalsPer = "year" | "month" | "day";

export type TotalsRequest = {
  type: string;
  group_by: string;
  /** A date group field is grouped by its year, month (default) or day. */
  per?: TotalsPer;
  total: string[];
  where: TotalsWhere[];
  show: string[];
};

export type TotalsGroup = {
  /** The stored value the group stands for ("" = records with nothing in the group field). */
  key: string;
  /** What a list shows for it: a pick list label, a linked record's name, "Yes"/"No", a period. */
  name: string;
  count: number;
  totals: Record<string, string>;
  /** The linked record's `show` fields, as shown. */
  shown?: Record<string, string>;
};

type NamedField = { api_name: string; label: string };

export type TotalsResult = {
  type: string;
  type_label: string;
  group_by: NamedField & { per?: TotalsPer };
  total: Array<NamedField & { is_money: boolean }>;
  where: Array<TotalsWhere & { label: string }>;
  show: NamedField[];
  groups: TotalsGroup[];
  all: { count: number; totals: Record<string, string> };
};

/** What a caller may choose from, for the type. */
export type TotalsChoices = {
  type: string;
  type_label: string;
  group_fields: Array<NamedField & { kind: string }>;
  total_fields: Array<NamedField & { is_money: boolean }>;
  where_fields: Array<NamedField & { kind: string; options?: Array<{ value: string; label: string }> }>;
  /** Per lookup field that can group: the linked record type's fields that can be shown beside. */
  show_fields: Record<string, NamedField[]>;
};

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const round = (n: number) => Math.round(n * 1_000_000) / 1_000_000;

const GROUP_TYPES = ["picklist", "lookup", "text", "boolean", "date", "datetime"];
const TOTAL_TYPES = ["number", "currency", "summary", "formula"];
const WHERE_TYPES = ["picklist", "multipicklist", "lookup", "multi_lookup", "text", "boolean", "date", "datetime", "number", "currency"];
const isDate = (f: { data_type: string }) => f.data_type === "date" || f.data_type === "datetime";

type Def = Pick<FieldDefinition, "api_name" | "label" | "data_type"> & Partial<FieldDefinition>;

/** Header fields a caller may use: active, not secret, not on the lines. */
export function usableFields<T extends Def>(fields: T[]): T[] {
  return fields.filter((f) => f.active !== false && f.zone_role !== "list" && !f.is_secret);
}
export const canGroupBy = (f: Def) => GROUP_TYPES.includes(f.data_type);
export const canTotal = (f: Def) => TOTAL_TYPES.includes(f.data_type);
export const canFilterOn = (f: Def) => WHERE_TYPES.includes(f.data_type);
/**
 * Is the field an amount of money? Currency; a Formula marked as money; a Summary that adds up one
 * of those on the lines (the rule print templates use, print/values.ts). `all`: every field of the type.
 */
export function isMoneyField(f: Def, all: Def[]): boolean {
  if (f.data_type === "currency" || (f.data_type === "formula" && f.is_money === true)) return true;
  if (f.data_type !== "summary" || f.summary?.aggregate === "count") return false;
  const source = all.find((x) => x.api_name === f.summary?.source_field);
  return source?.data_type === "currency" || (source?.data_type === "formula" && source.is_money === true);
}

/** "field:value" as the API takes it; the value may itself hold ":". */
export function parseWhere(raw: string): TotalsWhere | null {
  const at = raw.indexOf(":");
  if (at <= 0) return null;
  return { field: raw.slice(0, at).trim(), value: raw.slice(at + 1).trim() };
}

function listOf(stored: string): string[] {
  if (!stored.startsWith("[")) return stored ? [stored] : [];
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.map((x) => text(x)).filter(Boolean) : [stored];
  } catch {
    return [stored];
  }
}

/** A problem with a date condition's value, or null. Accepted: 2026, 2026-03, 2026-03-15, and two of those joined by "..". */
export function dateValueProblem(value: string): string | null {
  const one = /^\d{4}(-\d{2}(-\d{2})?)?$/;
  const parts = value.split("..");
  if (value === "" || (parts.length <= 2 && parts.every((p) => one.test(p)))) return null;
  return `"${value}" is not a period. Use a year (2026), a month (2026-03), a day (2026-03-15), or two of them joined by two dots (2026-01-01..2026-03-31).`;
}

/** Does a stored value meet a condition? An empty wanted value means "is empty". */
export function matchesWhere(field: Def, storedRaw: unknown, wantRaw: string): boolean {
  const stored = text(storedRaw);
  const want = text(wantRaw);
  if (want === "") return field.data_type === "boolean" ? stored !== "true" : stored === "";
  if (isDate(field)) {
    if (!stored) return false;
    const day = stored.slice(0, 10);
    const [from, to] = want.includes("..") ? want.split("..") : [want, want];
    // "2026" starts at 2026-01-01 and ends with every day that begins "2026".
    return day >= from && (day <= to || day.startsWith(to));
  }
  if (field.data_type === "boolean") return (stored === "true") === (want.toLowerCase() === "true" || want.toLowerCase() === "yes");
  if (field.data_type === "multipicklist" || field.data_type === "multi_lookup") return listOf(stored).some((v) => v.toLowerCase() === want.toLowerCase());
  if (field.data_type === "number" || field.data_type === "currency") {
    const a = Number(stored);
    const b = Number(want);
    return stored !== "" && Number.isFinite(a) && Number.isFinite(b) && a === b;
  }
  return stored.toLowerCase() === want.toLowerCase();
}

/** The group a record falls in: its stored value, or the period of a date. */
export function groupKeyOf(field: Def, storedRaw: unknown, per: TotalsPer = "month"): string {
  const stored = text(storedRaw);
  if (field.data_type === "boolean") return stored === "true" ? "true" : "false";
  if (!isDate(field) || !stored) return stored;
  return stored.slice(0, per === "year" ? 4 : per === "day" ? 10 : 7);
}

export type TotalsRow = Record<string, unknown>;

/** Group and add up. `fields` are the type's usable fields; the request is already checked. */
export function addUpGroups(
  rows: TotalsRow[],
  fields: Def[],
  req: Pick<TotalsRequest, "group_by" | "per" | "total" | "where">,
): { groups: Array<{ key: string; count: number; totals: Record<string, string> }>; all: { count: number; totals: Record<string, string> } } {
  const by = new Map(fields.map((f) => [f.api_name, f]));
  const groupField = by.get(req.group_by)!;
  const conditions = req.where.map((w) => ({ field: by.get(w.field)!, value: w.value }));
  const sums = new Map<string, { count: number; totals: Record<string, number> }>();
  const all = { count: 0, totals: Object.fromEntries(req.total.map((t) => [t, 0])) as Record<string, number> };
  for (const row of rows) {
    if (!conditions.every((c) => matchesWhere(c.field, row[c.field.api_name], c.value))) continue;
    const key = groupKeyOf(groupField, row[req.group_by], req.per);
    let group = sums.get(key);
    if (!group) sums.set(key, (group = { count: 0, totals: Object.fromEntries(req.total.map((t) => [t, 0])) }));
    group.count += 1;
    all.count += 1;
    for (const t of req.total) {
      const n = Number(text(row[t]));
      if (text(row[t]) === "" || !Number.isFinite(n)) continue;
      group.totals[t] += n;
      all.totals[t] += n;
    }
  }
  const asText = (totals: Record<string, number>) => Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, String(round(v))]));
  return {
    groups: [...sums.entries()].map(([key, g]) => ({ key, count: g.count, totals: asText(g.totals) })),
    all: { count: all.count, totals: asText(all.totals) },
  };
}

/** Groups in the order a list reads: by name, numbers by size, the empty group last. */
export function sortGroups<T extends { key: string; name: string }>(groups: T[]): T[] {
  return [...groups].sort((a, b) => {
    if ((a.key === "") !== (b.key === "")) return a.key === "" ? 1 : -1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  });
}

export type TotalsProblem = { code: "INVALID_TOTALS" | "NOT_FOUND"; message: string };

/** The request against the type's fields: the first problem, or null. */
export function totalsRequestProblem(fields: Def[], typeLabel: string, req: TotalsRequest): string | null {
  const by = new Map(fields.map((f) => [f.api_name, f]));
  const group = by.get(req.group_by);
  if (!req.group_by) return "Say what to group by: group_by=<field>.";
  if (!group) return `${typeLabel} has no field "${req.group_by}" to group by.`;
  if (!canGroupBy(group)) return `"${group.label}" cannot group a list: use a pick list, a lookup, a text field, a tick or a date.`;
  if (req.per && !["year", "month", "day"].includes(req.per)) return `per must be year, month or day ("${req.per}" was sent).`;
  if (req.total.length > 6) return "At most six fields can be totalled at once.";
  for (const name of req.total) {
    const f = by.get(name);
    if (!f) return `${typeLabel} has no field "${name}" to total.`;
    if (!canTotal(f)) return `"${f.label}" cannot be totalled: it is not a number.`;
  }
  if (req.where.length > 8) return "At most eight conditions.";
  for (const w of req.where) {
    const f = by.get(w.field);
    if (!f) return `${typeLabel} has no field "${w.field}" for a condition.`;
    if (!canFilterOn(f)) return `"${f.label}" cannot be used in a condition.`;
    if (isDate(f)) {
      const problem = dateValueProblem(w.value);
      if (problem) return `${f.label}: ${problem}`;
    }
  }
  if (req.show.length && group.data_type !== "lookup") return "show applies only when the list is grouped by a lookup field: it shows fields of the linked record.";
  if (req.show.length > 4) return "At most four fields can be shown beside a group.";
  return null;
}

// ── Reading the records ─────────────────────────────────────────────────────────────────────

type Named = Map<string, { name: string; values: Record<string, unknown> }>;

async function catalog() {
  const [cat, types, { adapter }, instances] = await Promise.all([
    import("@/lib/fixtures/catalog"),
    import("@/lib/fixtures/record-types"),
    import("@/lib/data/adapter"),
    import("@/lib/fixtures/record-instances"),
  ]);
  return { cat, types, adapter, instances };
}

/** The records or organizations a lookup points at, by id: name and values. */
async function targetsOf(lookupObject: string): Promise<Named> {
  const { types, adapter, instances } = await catalog();
  const out: Named = new Map();
  if (lookupObject === "organization") {
    for (const o of (await adapter.listOrganizations?.()) ?? []) out.set(o.id, { name: o.name, values: { ...(o.data ?? {}), name: o.name, is_person: String(o.is_person) } });
    return out;
  }
  if (lookupObject === "user") {
    for (const u of (await adapter.listUsers?.()) ?? []) out.set(u.id, { name: u.name, values: { name: u.name } });
    return out;
  }
  const type = types.getRecordType(lookupObject)?.api_name ?? lookupObject;
  const rows = adapter.listRecords ? await adapter.listRecords({ type_api_name: type }) : instances.listInstances({ type_api_name: type });
  for (const r of rows) out.set(r.id, { name: r.name, values: { ...(r.data ?? {}), name: r.name, status: r.status } });
  return out;
}

/** The object a lookup field points at ("organization", "user", or a record type's object). */
async function lookupObjectOf(field: Def): Promise<string> {
  const { types } = await catalog();
  const target = field.lookup_object_api_name ?? "";
  return types.getRecordType(target)?.object_api_name || target;
}

async function labelsOf(field: Def): Promise<Map<string, string>> {
  const { cat } = await catalog();
  const set = field.value_set_api_name ? cat.getValueSetByApiName(field.value_set_api_name) : undefined;
  return new Map((set ? cat.listValueSetItemsAll(set.id) : []).map((i) => [i.api_value.toLowerCase(), i.label]));
}

/** A stored value as a list shows it. */
async function shownValue(field: Def, stored: string, targets?: Named): Promise<string> {
  if (stored === "") return "";
  if (field.data_type === "picklist") return (await labelsOf(field)).get(stored.toLowerCase()) ?? stored;
  if (field.data_type === "boolean") return stored === "true" ? "Yes" : "No";
  if (field.data_type === "lookup") return targets?.get(stored)?.name ?? "(record not found)";
  return stored;
}

async function fieldsOfType(typeApiName: string): Promise<{ label: string; object: string; fields: Def[]; all: Def[] } | null> {
  const { cat, types } = await catalog();
  const type = types.getRecordType(typeApiName);
  if (!type) return null;
  const object = type.object_api_name || typeApiName;
  const all = cat.listFieldDefinitions(object);
  return { label: type.label, object, fields: usableFields(all), all };
}

/** What the type offers: fields to group by, to total, to put a condition on, and to show beside. */
export async function totalsChoices(typeApiName: string): Promise<TotalsChoices | null> {
  const own = await fieldsOfType(typeApiName);
  if (!own) return null;
  const { cat } = await catalog();
  const named = (f: Def) => ({ api_name: f.api_name, label: f.label });
  const where_fields: TotalsChoices["where_fields"] = [];
  for (const f of own.fields.filter(canFilterOn)) {
    const labels = f.data_type === "picklist" || f.data_type === "multipicklist" ? await labelsOf(f) : null;
    const set = labels && f.value_set_api_name ? cat.getValueSetByApiName(f.value_set_api_name) : undefined;
    const options = set ? cat.listValueSetItems(set.id).map((i) => ({ value: i.api_value, label: i.label })) : undefined;
    where_fields.push({ ...named(f), kind: f.data_type, ...(options ? { options } : {}) });
  }
  const show_fields: TotalsChoices["show_fields"] = {};
  for (const f of own.fields.filter((x) => x.data_type === "lookup" && canGroupBy(x))) {
    const target = await lookupObjectOf(f);
    show_fields[f.api_name] = usableFields(cat.listFieldDefinitions(target))
      .filter((x) => ["picklist", "text", "boolean", "date", "number", "currency", "email", "phone"].includes(x.data_type) && x.api_name !== "name")
      .map(named);
  }
  const byLabel = <T extends NamedField>(list: T[]) => [...list].sort((a, b) => a.label.localeCompare(b.label));
  return {
    type: typeApiName,
    type_label: own.label,
    group_fields: byLabel(own.fields.filter(canGroupBy).map((f) => ({ ...named(f), kind: f.data_type }))),
    total_fields: byLabel(own.fields.filter(canTotal).map((f) => ({ ...named(f), is_money: isMoneyField(f, own.all) }))),
    where_fields: byLabel(where_fields),
    show_fields: Object.fromEntries(Object.entries(show_fields).map(([k, v]) => [k, byLabel(v)])),
  };
}

/** The totals of a type's records, by the request. */
export async function listTotals(req: TotalsRequest): Promise<{ ok: true; result: TotalsResult } | ({ ok: false } & TotalsProblem)> {
  const own = await fieldsOfType(req.type);
  if (!own) return { ok: false, code: "NOT_FOUND", message: `Unknown record type '${req.type}'.` };
  const problem = totalsRequestProblem(own.fields, own.label, req);
  if (problem) return { ok: false, code: "INVALID_TOTALS", message: problem };
  const { cat, adapter, instances } = await catalog();
  const by = new Map(own.fields.map((f) => [f.api_name, f]));
  const groupField = by.get(req.group_by)!;
  const targetObject = groupField.data_type === "lookup" ? await lookupObjectOf(groupField) : "";
  const showDefs = targetObject ? usableFields(cat.listFieldDefinitions(targetObject)) : [];
  for (const name of req.show) {
    if (!showDefs.some((f) => f.api_name === name)) {
      return { ok: false, code: "INVALID_TOTALS", message: `${cat.getObject(targetObject)?.label ?? targetObject} has no field "${name}" to show.` };
    }
  }
  const records = adapter.listRecords ? await adapter.listRecords({ type_api_name: req.type }) : instances.listInstances({ type_api_name: req.type });
  const rows: TotalsRow[] = records.map((r) => ({ ...(r.data ?? {}), name: r.name, status: r.status }));
  const added = addUpGroups(rows, own.fields, req);
  const targets = targetObject ? await targetsOf(targetObject) : undefined;
  const groups: TotalsGroup[] = [];
  for (const g of added.groups) {
    const name = g.key === "" ? "(none)" : await shownValue(groupField, g.key, targets);
    const group: TotalsGroup = { ...g, name };
    if (req.show.length) {
      group.shown = {};
      const values = targets?.get(g.key)?.values ?? {};
      for (const s of req.show) group.shown[s] = await shownValue(showDefs.find((f) => f.api_name === s)!, text(values[s]));
    }
    groups.push(group);
  }
  const whereShown: TotalsResult["where"] = [];
  for (const w of req.where) whereShown.push({ ...w, label: by.get(w.field)!.label });
  return {
    ok: true,
    result: {
      type: req.type,
      type_label: own.label,
      group_by: { api_name: groupField.api_name, label: groupField.label, ...(isDate(groupField) ? { per: req.per ?? "month" } : {}) },
      total: req.total.map((t) => ({ api_name: t, label: by.get(t)!.label, is_money: isMoneyField(by.get(t)!, own.all) })),
      where: whereShown,
      show: req.show.map((s) => ({ api_name: s, label: showDefs.find((f) => f.api_name === s)!.label })),
      groups: sortGroups(groups),
      all: added.all,
    },
  };
}
