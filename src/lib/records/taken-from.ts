/**
 * A field that takes its value from a linked record (1.0.47, state_payee_payments_project_costs.md
 * §4.2, B6). A typed field with `taken_from` names a lookup on the same row and a field of the
 * record that lookup points at: a bill's Withhold % comes from its Counterparty's Withhold %.
 *
 * The value is taken when the record is saved, at three moments only:
 * - the row is new;
 * - a linked record is picked (the first, or another one) and the field is empty or still holds
 *   what the earlier one gave;
 * - someone cleared the field.
 * A value someone typed stays. A row that already exists and is saved with the field left empty, as
 * it was, is not changed: a bill written before its payee had a percentage does not pick one up when
 * it is marked paid. Nothing is taken when a record is read, so a record keeps the value it was
 * written with when the linked record changes later.
 *
 * `when` limits it to rows where one of the row's own fields holds a value (Document kind = bill).
 * A row that comes to meet the condition is treated as one whose linked record was just picked.
 */

export type TakenFrom = { lookup_field: string; field: string; when?: { field: string; value: string } };

/** The data types that can take their value from a linked record: they hold one typed value. */
export const TAKING_TYPES = ["text", "long_text", "number", "currency", "date", "datetime", "picklist", "boolean", "email", "url", "phone"];

/**
 * Lookups that do not point at a record with fields of its own (a user, a record type, any record,
 * a Rendering Driver): nothing can be taken from them.
 */
const NOT_RECORDS = ["user", "record_type", "record", "render_driver"];

/** Can a field be taken from the record this lookup names? */
export function canTakeFromLookup(lookup: { data_type?: string; lookup_object_api_name?: string | null }): boolean {
  return lookup.data_type === "lookup" && !!lookup.lookup_object_api_name && !NOT_RECORDS.includes(lookup.lookup_object_api_name);
}

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

/** A rule as stored: trimmed; null when it names no lookup or no field. */
export function cleanTakenFrom(raw: unknown): TakenFrom | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const lookup = text(r.lookup_field);
  const field = text(r.field);
  if (!lookup || !field) return null;
  const w = r.when && typeof r.when === "object" ? (r.when as Record<string, unknown>) : null;
  const whenField = text(w?.field);
  return { lookup_field: lookup, field, ...(whenField ? { when: { field: whenField, value: text(w?.value) } } : {}) };
}

/** Two stored values that are the same value: "10" and "10.0" are; text is compared as typed. */
function same(a: string, b: string): boolean {
  if (a === b) return true;
  if (a === "" || b === "") return false;
  const x = Number(a);
  const y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) && x === y;
}

/**
 * What the field holds after this save.
 * - `stored`: what this save sends.
 * - `before`: what the field held before this save; null for a new row.
 * - `source`: the linked record's value now.
 * - `previousSource`: when a linked record was picked in this save, the value the earlier one gave
 *   ("" when there was none); null when the lookup did not change, or the row is new.
 */
export function takenValue(args: { stored: string; before: string | null; source: string; previousSource: string | null }): string {
  const stored = text(args.stored);
  if (stored === "") {
    const leftAsItWas = args.before !== null && text(args.before) === "" && args.previousSource === null;
    return leftAsItWas ? "" : text(args.source);
  }
  if (args.previousSource !== null && same(stored, text(args.previousSource))) return text(args.source);
  return stored;
}

type Row = Record<string, string>;
type TakingField = { api_name: string; zone_role?: "header" | "list" | null; active?: boolean; taken_from?: TakenFrom | null };
type LookupField = { api_name: string; lookup_object_api_name?: string | null };

/**
 * Save pipeline step: every field with `taken_from`, on the header and on the lines. `targetOf`
 * loads the record or organization a lookup names (null when it is gone); it is asked once per
 * record. Changes `data` and the lines' data in place.
 */
export async function applyTakenFrom(args: {
  fields: Array<TakingField & LookupField>;
  data: Row;
  before?: Record<string, unknown> | null;
  lines?: Array<{ id?: string; data: Row }>;
  linesBefore?: Map<string, Record<string, unknown>>;
  targetOf: (lookupField: LookupField, id: string) => Promise<Record<string, unknown> | null>;
}): Promise<void> {
  const taking = args.fields.filter((f) => f.active !== false && f.taken_from);
  if (!taking.length) return;
  const cache = new Map<string, Promise<Record<string, unknown> | null>>();
  const valueOf = async (lookup: LookupField, id: string, field: string): Promise<string> => {
    const key = `${lookup.api_name}\n${id}`;
    if (!cache.has(key)) cache.set(key, args.targetOf(lookup, id));
    const row = await cache.get(key)!;
    if (!row) return "";
    const data = (row.data && typeof row.data === "object" ? row.data : {}) as Record<string, unknown>;
    return text(data[field] ?? row[field]);
  };
  const apply = async (f: TakingField, values: Row, before: Record<string, unknown> | null | undefined) => {
    const rule = f.taken_from!;
    if (rule.when && text(values[rule.when.field]) !== rule.when.value) return;
    const lookup = args.fields.find((x) => x.api_name === rule.lookup_field);
    const id = text(values[rule.lookup_field]);
    if (!lookup || !id) return;
    const idBefore = text(before?.[rule.lookup_field]);
    const metBefore = !rule.when || text(before?.[rule.when.field]) === rule.when.value;
    // Picked in this save: another record, the first one, or the row came to meet the condition.
    const picked = !!before && (idBefore !== id || !metBefore);
    const previousSource = picked ? (idBefore && metBefore ? await valueOf(lookup, idBefore, rule.field) : "") : null;
    values[f.api_name] = takenValue({
      stored: text(values[f.api_name]),
      before: before ? text(before[f.api_name]) : null,
      source: await valueOf(lookup, id, rule.field),
      previousSource,
    });
  };
  for (const f of taking.filter((x) => x.zone_role !== "list")) await apply(f, args.data, args.before);
  const onLines = taking.filter((x) => x.zone_role === "list");
  if (onLines.length && args.lines) {
    for (const line of args.lines) {
      for (const f of onLines) await apply(f, line.data, line.id ? args.linesBefore?.get(line.id) ?? null : null);
    }
  }
}
