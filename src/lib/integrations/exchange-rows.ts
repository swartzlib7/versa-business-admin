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
