/**
 * Line groups (1.0.29, state_stock.md §10.1). A Header-and-lines type may keep several tables of
 * lines on one record: a Product's variants, its Units and its Reorder Levels. Each line belongs to
 * one group (stored in `record_line.line_group`); each group has its own fields.
 *
 * - The **main group** is the type's first lines table. Its key follows the rule used since
 *   2026-08 (the prefix of its first field: `variant_name` → "variants"; `line_*` → no key).
 *   A line saved without a group, or with "default", is in the main group.
 * - An **extra group** is declared on the record type (`line_groups: [{ key, label }]`); its
 *   fields carry `line_group: "<key>"`. Fields without `line_group` are the main group's.
 *
 * These helpers are pure (fields in, answers out) so the screen uses the same rule as the server.
 */

export type GroupField = { api_name: string; zone_role?: "header" | "list" | null; active?: boolean; line_group?: string | null; label?: string };
export type LineGroupDecl = { key: string; label: string };

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

/** The main group's key from a type's fields ("" when its lines are `line_*`). */
export function mainGroupKey(fields: GroupField[]): string {
  const first = fields.find((f) => f.zone_role === "list" && f.active !== false && !text(f.line_group));
  if (!first) return "";
  const prefix = first.api_name.split("_")[0];
  return prefix === "line" ? "" : prefix + "s";
}

/** The group a lines field belongs to. */
export function fieldGroup(field: GroupField, mainKey: string): string {
  return text(field.line_group) || mainKey;
}

/** The group a stored or sent line belongs to. */
export function lineGroupKey(line: { line_group?: string | null }, mainKey: string): string {
  const g = text(line.line_group);
  return !g || g === "default" ? mainKey : g;
}

/** The lines fields of one group. */
export function groupFields<F extends GroupField>(fields: F[], group: string, mainKey: string): F[] {
  return fields.filter((f) => f.zone_role === "list" && fieldGroup(f, mainKey) === group);
}

/**
 * Lines sent with a save, each given its group (the main group when none is named), checked:
 * the group must exist and each value must be a field of that group. `stored` are the record's
 * lines before this save: a value a line already holds is allowed back unchanged (as in 1.0.24).
 */
export function normaliseLineGroups<L extends { id?: string; line_group?: string; data: Record<string, string> }>(args: {
  fields: GroupField[];
  declared: LineGroupDecl[];
  lines: L[];
  stored?: Array<{ id: string; data?: Record<string, unknown> | null }> | null;
}): { ok: true; lines: L[] } | { ok: false; message: string } {
  const main = mainGroupKey(args.fields);
  if (!args.declared.length) {
    // One group only: keep the lines exactly as sent (the rule before 1.0.29).
    return { ok: true, lines: args.lines };
  }
  const known = new Map<string, Set<string>>();
  known.set(main, new Set(groupFields(args.fields, main, main).map((f) => f.api_name)));
  for (const g of args.declared) known.set(g.key, new Set(groupFields(args.fields, g.key, main).map((f) => f.api_name)));
  const allList = new Set(args.fields.filter((f) => f.zone_role === "list").map((f) => f.api_name));
  const before = new Map((args.stored ?? []).map((l) => [l.id, l.data ?? {}]));
  const problems: string[] = [];
  const out = args.lines.map((line, i) => {
    const group = lineGroupKey(line, main);
    const own = known.get(group);
    if (!own) {
      problems.push(`line ${i + 1}: there is no lines group "${group}" (groups: ${[...known.keys()].map((k) => k || "(main)").join(", ")})`);
      return line;
    }
    const base = line.id ? before.get(line.id) : undefined;
    const wrong = Object.entries(line.data ?? {})
      .filter(([k, v]) => allList.has(k) && !own.has(k) && text(v) !== "" && !(base && text(base[k]) === text(v)))
      .map(([k]) => k);
    if (wrong.length) problems.push(`line ${i + 1} (${group || "main"} group): ${wrong.join(", ")} belong${wrong.length === 1 ? "s" : ""} to another lines group`);
    // Store the main group's key only when the type names it (keeps `line_*` types as before).
    return { ...line, line_group: group || undefined };
  });
  if (problems.length) {
    return { ok: false, message: `${problems.slice(0, 5).join("; ")}. Send each line with its "line_group". Nothing was saved.` };
  }
  return { ok: true, lines: out };
}
