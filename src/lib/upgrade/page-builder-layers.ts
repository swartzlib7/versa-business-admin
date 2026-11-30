/**
 * 1.0.38: the three Page Builder layers hold only what is theirs (state_page_builder.md "The three
 * layers"). The Rendering Driver says how records are painted, the Element which records, and the
 * Cell places an Element and holds how it is displayed there. Two steps bring what an install
 * stored before 1.0.38 to that shape:
 *
 * 1. `cell-shape`. A stored Row and Cell carried keys from before Elements (1.0.3): `kind`,
 *    `recordType`, `recordId`, `driver`, `recordMode`, `recordIds`. On a Cell they were a copy of
 *    its Element, made when the Element was placed and never refreshed; a Row only holds Cells.
 *    Nothing reads them any more, so the canvases are written back without them.
 * 2. `element-record-types`. An Element for every record of every type (the Organization board),
 *    saved before 1.0.36, was stored without its record type and read as "*" each time. The type
 *    is written on the record, from its driver.
 *
 * Both go when no install can be older than 1.0.38 (OLDEST_UPGRADE_FROM), with the call in
 * fixtures/site-settings.ts.
 */

export const CELL_SHAPE_STEP = "cell-shape";

/** Keys from before Elements that a stored Row or Cell may still hold. */
export const COPIED_KEYS = ["kind", "recordType", "recordId", "driver", "recordMode", "recordIds"] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function holdsCopiedKey(node: Record<string, unknown>): boolean {
  return COPIED_KEYS.some((key) => key in node);
}

/** How many Rows and Cells of the stored site settings still hold a key from before Elements. */
export function countCopiedKeys(body: Record<string, unknown>): { rows: number; cells: number } {
  const count = { rows: 0, cells: 0 };
  const builder = isObject(body.page_builder) ? body.page_builder : {};
  const walk = (rows: unknown) => {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      if (!isObject(row)) continue;
      if (holdsCopiedKey(row)) count.rows += 1;
      if (!Array.isArray(row.cells)) continue;
      for (const cell of row.cells) if (isObject(cell) && holdsCopiedKey(cell)) count.cells += 1;
    }
  };
  walk(builder.home_sections);
  if (Array.isArray(builder.canvases)) for (const canvas of builder.canvases) if (isObject(canvas)) walk(canvas.sections);
  return count;
}

const COUNT_KEY = "__vbaCopiedCellKeys__";

/** Called as the settings are read from the database, while the step is not recorded: for its log line. */
export function noteCopiedKeys(body: Record<string, unknown>): void {
  (globalThis as Record<string, unknown>)[COUNT_KEY] = countCopiedKeys(body);
}

/**
 * The step. The settings in memory are already in today's shape (reading a canvas keeps only what
 * a Row and a Cell hold now), and the step runner writes them back when it records the step.
 */
export async function dropCopiedKeys(): Promise<string | void> {
  const found = (globalThis as Record<string, unknown>)[COUNT_KEY] as { rows: number; cells: number } | undefined;
  if (!found || (!found.rows && !found.cells)) return;
  return `${found.cells} Cell(s) and ${found.rows} Row(s) on the canvases no longer store a copy of their Element (record type, record, driver).`;
}

/** The step: an Element stored without its record type gets it from its driver. */
export async function stampElementTypes(): Promise<string | void> {
  const { adapter } = await import("@/lib/data/adapter");
  if (!adapter.listRecords) return;
  const { touchRecordFieldDb } = await import("@/lib/db/records-store");
  const { driverEntry } = await import("@/lib/public/render-drivers");
  const drivers = await adapter.listRecords({ type_api_name: "render_driver" });
  let stamped = 0;
  for (const element of await adapter.listRecords({ type_api_name: "driver_pairing" })) {
    if (String(element.data?.target_record_type ?? "").trim()) continue;
    const driver = drivers.find((row) => row.id === String(element.data?.driver_id ?? ""));
    const type = driverEntry(String(driver?.data?.code_key ?? "").trim())?.recordType;
    if (!type) continue;
    await touchRecordFieldDb(element.id, "target_record_type", type);
    stamped += 1;
  }
  return stamped ? `${stamped} Element(s) stored without a record type now hold their driver's.` : undefined;
}
