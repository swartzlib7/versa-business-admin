/**
 * A pick list field holds a value of its pick list (1.0.49, OI-41).
 *
 * Before 1.0.49 a save stored whatever text it was sent in a pick list field: `document_kind:
 * "banana"`, or a shipment's Status set to `active`, a value its list (Draft, Packed, Shipped,
 * Delivered) does not have. The screens only offer the list, so this came from scripts and agents,
 * and the record then showed an empty Status and matched no rule that names a value.
 *
 * - Checked: every pick list field of the header and of the lines that has a pick list, and the
 *   record's Status (the `status` sent beside `data` is the same field).
 * - Any value the list has is accepted, also one no longer offered: a record may be copied or put
 *   back to it. Only a text the list does not have is refused.
 * - Only new or changed values are checked. A record that already holds such a value keeps it and
 *   still saves (the rule of known-fields.ts).
 * - A value with several entries (Multi-picklist: a JSON list, or entries with commas between
 *   them) is checked entry by entry.
 * - When the text is the label of a value, the message says which developer value to send.
 * - `alsoAccepted`: values a field takes beside its list. The save pipeline names the record
 *   statuses (Active, Archived) for Status: the store gives a new record `active` when nothing else
 *   is said, also on a type whose own Status list is a process (Draft, Shipped), and every screen
 *   can archive a record. OI-78 is the row for those two meanings in one field.
 */

export type PickValue = { api_value: string; label: string };
type CheckedField = { api_name: string; label: string; data_type: string; zone_role?: "header" | "list" | null; value_set_api_name?: string | null; active?: boolean };
type LineIn = { id?: string; data: Record<string, string> };
type StoredLine = { id: string; data?: Record<string, unknown> | null };

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

/** The entries of a stored value: one for a Picklist, each of the list for a Multi-picklist. */
function entriesOf(field: CheckedField, stored: string): string[] {
  if (field.data_type !== "multipicklist") return [stored];
  if (stored.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed)) return parsed.map(text).filter(Boolean);
    } catch {
      // Not a list: read as text with commas.
    }
  }
  return stored.split(/[,;]/).map(text).filter(Boolean);
}

function refusal(field: CheckedField, sent: string, values: PickValue[], where: string): string {
  const byLabel = values.find((v) => v.label.trim().toLowerCase() === sent.toLowerCase() || v.api_value.toLowerCase() === sent.toLowerCase());
  const shown = values.slice(0, 30).map((v) => v.api_value).join(", ") + (values.length > 30 ? ", …" : "");
  const hint = byLabel ? ` Send "${byLabel.api_value}" (the developer value of "${byLabel.label}").` : "";
  return `${field.label}${where}: "${sent}" is not a value of this pick list. Its values: ${shown}.${hint} Nothing was saved.`;
}

/**
 * The first pick list value this save sets that its list does not have, as a message; null when
 * all are fine. `valuesOf` answers every value of a pick list, offered or not (null: no such list).
 */
export function pickListProblem(args: {
  fields: CheckedField[];
  data: Record<string, string>;
  lines?: LineIn[];
  baseline?: Record<string, unknown> | null;
  baselineLines?: StoredLine[] | null;
  valuesOf: (valueSetApiName: string) => PickValue[] | null;
  alsoAccepted?: Record<string, string[]>;
}): string | null {
  const picks = args.fields.filter((f) => f.active !== false && (f.data_type === "picklist" || f.data_type === "multipicklist") && f.value_set_api_name);
  if (!picks.length) return null;
  const cache = new Map<string, PickValue[] | null>();
  const values = (f: CheckedField) => {
    const key = f.value_set_api_name!;
    if (!cache.has(key)) cache.set(key, args.valuesOf(key));
    return cache.get(key) ?? null;
  };
  const check = (f: CheckedField, row: Record<string, string>, before: Record<string, unknown> | null | undefined, where: string): string | null => {
    const sent = text(row[f.api_name]);
    if (!sent || sent === text(before?.[f.api_name])) return null;
    const list = values(f);
    if (!list) return null;
    const known = new Set([...list.map((v) => v.api_value), ...(args.alsoAccepted?.[f.api_name] ?? [])]);
    const held = new Set(entriesOf(f, text(before?.[f.api_name])));
    for (const entry of entriesOf(f, sent)) {
      if (!known.has(entry) && !held.has(entry)) return refusal(f, entry, list, where);
    }
    return null;
  };
  for (const f of picks.filter((x) => x.zone_role !== "list")) {
    const problem = check(f, args.data, args.baseline, "");
    if (problem) return problem;
  }
  const onLines = picks.filter((x) => x.zone_role === "list");
  if (onLines.length && args.lines) {
    const stored = new Map((args.baselineLines ?? []).map((l) => [l.id, l.data ?? {}]));
    for (const [i, line] of args.lines.entries()) {
      for (const f of onLines) {
        const problem = check(f, line.data, line.id ? stored.get(line.id) : null, ` (line ${i + 1})`);
        if (problem) return problem;
      }
    }
  }
  return null;
}
