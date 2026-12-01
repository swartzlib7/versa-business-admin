/**
 * Which Exchange row an exchange is written to (1.0.40, state_integrations.md §3.3). Pure
 * functions, unit-tested.
 *
 * Exchange is not a history. For one item (a record or a graph line) on one Integration and one
 * side (outbound, inbound) there are at most three rows:
 *   Create   written once. While it has not reached OK it is the row every attempt is written to;
 *            once it is OK it never changes again.
 *   Update   every exchange after the Create is written to this one row.
 *   Delete   written once.
 * So the log grows with the number of items exchanged, not with the number of changes, and the
 * newest version of an item is on its own rows (the engine's memory, `lastVersion`).
 *
 * On the wire an item still says `upsert` or `delete` (items.ts); Create and Update are what each
 * install's own rows say.
 */

export type ExchangeOperation = "create" | "update" | "delete";

/** What these functions need of a stored row. */
export type ItemRow = { data: { action?: string; status?: string; source_version?: string } };

const WAITING = new Set(["new", "pending"]);

/** Still to be sent (push), or a delete no pull has taken yet. */
export function isWaiting(row: ItemRow): boolean {
  return WAITING.has(String(row.data.status ?? ""));
}

/** The row an exchange of this item is written to: the operation, and the stored row when there is one. */
export function rowFor<R extends ItemRow>(rows: R[], action: "upsert" | "delete"): { operation: ExchangeOperation; row: R | null } {
  if (action === "delete") return { operation: "delete", row: rows.find((r) => r.data.action === "delete") ?? null };
  const create = rows.find((r) => r.data.action === "create") ?? null;
  if (!create || create.data.status !== "ok") return { operation: "create", row: create };
  return { operation: "update", row: rows.find((r) => r.data.action === "update") ?? null };
}

/** The newest version of the item that was applied here (inbound) or left here (outbound); "" when none. */
export function lastVersion(rows: ItemRow[]): string {
  let newest = "";
  for (const row of rows) {
    if (row.data.status !== "ok" && row.data.status !== "skipped") continue;
    const version = String(row.data.source_version ?? "");
    if (version > newest) newest = version;
  }
  return newest;
}

/** One stored row as the upgrade step reads it (no payload). */
export type StoredRow = { id: string; integration: string; origin: string; table: string; source: string; action: string; status: string; created: string };

/**
 * The upgrade step's plan (1.0.40): from one row per exchange to one row per operation. For each
 * item: the first row that reached OK becomes its Create (when none did, the newest row does),
 * the newest row after it becomes its Update, the newest delete stays its Delete, and every
 * other row is removed. Rows that already say Create or Update are left alone.
 */
export function planOneRowPerOperation(rows: StoredRow[]): { create: string[]; update: string[]; remove: string[] } {
  const items = new Map<string, StoredRow[]>();
  for (const row of rows) {
    const key = `${row.integration}|${row.origin}|${row.table}|${row.source}`;
    let list = items.get(key);
    if (!list) items.set(key, (list = []));
    list.push(row);
  }
  const create: string[] = [];
  const update: string[] = [];
  const remove: string[] = [];
  for (const list of items.values()) {
    list.sort((a, b) => a.created.localeCompare(b.created) || a.id.localeCompare(b.id));
    const deletes = list.filter((r) => r.action === "delete");
    for (const row of deletes.slice(0, -1)) remove.push(row.id);
    // A row with no action is from before the field had a value: it was a create or an update.
    const upserts = list.filter((r) => r.action === "upsert" || r.action === "");
    if (!upserts.length) continue;
    const firstOk = upserts.findIndex((r) => r.status === "ok");
    if (firstOk < 0) {
      create.push(upserts[upserts.length - 1].id);
      for (const row of upserts.slice(0, -1)) remove.push(row.id);
      continue;
    }
    for (const row of upserts.slice(0, firstOk)) remove.push(row.id);
    create.push(upserts[firstOk].id);
    const later = upserts.slice(firstOk + 1);
    if (later.length) update.push(later[later.length - 1].id);
    for (const row of later.slice(0, -1)) remove.push(row.id);
  }
  return { create, update, remove };
}
