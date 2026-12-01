/**
 * The integration queue (1.0.20, state_integrations.md §3.3, §3.5).
 *
 * After a save or delete, for every active Integration that sends: is the type's line
 * on, and does the record pass its filter? Push: write the item's outbound Exchange row
 * (its Create until that is OK, then its one Update row; 1.0.40). Pull: nothing is queued for
 * changes (the puller asks for current data); a delete is recorded so a pull can
 * return it. Never calls out, so a slow or unreachable partner never slows a save.
 */
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import type { StatLineRow } from "@/lib/db/stat-lines-store";
import { parsePairingFilter, recordMatchesFilter } from "@/lib/public/pairing-filter";
import { lineFor } from "@/lib/integrations/token-auth";
import { itemRows, patchRow, writeRow, type ExchangeRow } from "@/lib/integrations/exchange-store";
import { isWaiting, rowFor } from "@/lib/integrations/exchange-rows";
import { itemLabel, neverSent, recordItem, statLineItem, statZoneOf, type ExchangeItem } from "@/lib/integrations/items";

async function sendingIntegrations(): Promise<RecordInstance[]> {
  const { isPostgresDataSource } = await import("@/lib/db/data-source");
  if (!isPostgresDataSource()) return [];
  const { adapter } = await import("@/lib/data/adapter");
  if (!adapter.listRecords) return [];
  const rows = await adapter.listRecords({ type_api_name: "vendor_integration" });
  return rows.filter((row) => row.status === "active" && String(row.data?.direction ?? "") === "send");
}

const TURNS = "__vbaExchangeQueueTurns__";

/**
 * Writes to one Integration's queue take turns (1.0.40). Finding an item's row and writing it are
 * two steps; two saves of one record at the same moment would both find no Update row and both
 * make one. One VBA process serves a database (engine.ts), so a turn within the process is enough.
 * The engine marks a sent row inside a turn too, so a save between its read and its write of the
 * row cannot be written over.
 */
export function inTurn<T>(integrationId: string, run: () => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  const turns = (g[TURNS] ??= new Map()) as Map<string, Promise<unknown>>;
  const next = (turns.get(integrationId) ?? Promise.resolve()).catch(() => undefined).then(run);
  turns.set(integrationId, next);
  void next
    .catch(() => undefined)
    .finally(() => {
      if (turns.get(integrationId) === next) turns.delete(integrationId);
    });
  return next;
}

/**
 * 1.0.40: an item has one row per operation (exchange-rows.ts). A change is written to the item's
 * Create row until that has reached OK, and to its one Update row after that; a delete to its
 * Delete row. `known`: the item's rows when the caller has read them for a whole batch.
 * Call it inside `inTurn`.
 */
async function enqueue(integration: RecordInstance, item: ExchangeItem, known?: Map<string, ExchangeRow[]>): Promise<void> {
  const mode = String(integration.data?.mode ?? "push");
  if (mode === "pull" && item.action !== "delete") return;
  const key = `${item.table}:${item.id}`;
  const rows = (known ?? (await itemRows(integration.id, "outbound", [item.id]))).get(key) ?? [];
  if (item.action === "delete") {
    // What was still waiting to go will not go: the partner is told of the delete only.
    for (const row of rows) {
      if (row.data.action !== "delete" && isWaiting(row)) await patchRow(row, { status: "skipped", error_message: "Deleted here before it was sent." });
    }
  }
  const { operation, row } = rowFor(rows, item.action);
  // A row still waiting keeps its place in the retry schedule; a finished one starts again.
  const waiting = row && isWaiting(row) ? row : null;
  const saved = await writeRow(
    {
      ...(row?.data ?? {}),
      name: itemLabel(item),
      origin: "outbound",
      status: waiting?.data.status ?? "new",
      attempts: waiting?.data.attempts ?? "0",
      action: operation,
      integration_id: integration.id,
      source_table: item.table,
      source_id: item.id,
      source_version: item.updated_at,
      payload: JSON.stringify(item),
      error_message: "",
    },
    row?.id,
  );
  if (saved && known) known.set(key, [...rows.filter((r) => r.id !== saved.id), saved]);
}

/** After a record save (`upsert`) or delete. */
export async function queueRecordChange(record: RecordInstance, action: "upsert" | "delete"): Promise<void> {
  if (neverSent(record)) return;
  const integrations = await sendingIntegrations();
  for (const integration of integrations) {
    const line = lineFor(integration, record.type_api_name);
    if (!line) continue;
    if (!recordMatchesFilter(record, parsePairingFilter(line.data.flow_filter))) continue;
    await inTurn(integration.id, () => enqueue(integration, recordItem(record, action)));
  }
}

/**
 * After graph lines of one statistic change. The statistic must itself be sent, with its lines.
 * 1.0.39 (OI-44): takes all the lines one write changed, so the integrations and the statistic
 * are read once for them, not once per line.
 */
export async function queueStatLineChanges(headerId: string, lines: StatLineRow[], action: "upsert" | "delete"): Promise<void> {
  if (!lines.length) return;
  const integrations = await sendingIntegrations();
  if (!integrations.length) return;
  const { adapter } = await import("@/lib/data/adapter");
  const header = adapter.getRecord ? await adapter.getRecord(headerId).catch(() => null) : null;
  if (!header || neverSent(header)) return;
  for (const integration of integrations) {
    const flow = lineFor(integration, "statistics");
    if (!flow || String(flow.data.flow_include_lines ?? "true") === "false") continue;
    if (!recordMatchesFilter(header, parsePairingFilter(flow.data.flow_filter))) continue;
    await inTurn(integration.id, async () => {
      const known = await itemRows(integration.id, "outbound", lines.map((line) => line.id));
      for (const line of lines) await enqueue(integration, statLineItem(headerId, line, action, statZoneOf(header)), known);
    });
  }
}

/**
 * Resend all (push): queue every record that passes an Integration's lines, with
 * their graph lines. The receiver's upsert makes it safe to run any time.
 */
export async function resendAll(integration: RecordInstance): Promise<number> {
  const { adapter } = await import("@/lib/data/adapter");
  const { listStatLinesDb } = await import("@/lib/db/stat-lines-store");
  if (!adapter.listRecords) return 0;
  let count = 0;
  for (const line of integration.lines ?? []) {
    const type = String(line.data?.flow_record_type ?? "").trim();
    if (!type || String(line.data?.flow_enabled ?? "true") === "false") continue;
    const conditions = parsePairingFilter(line.data?.flow_filter);
    const records = await adapter.listRecords({ type_api_name: type });
    for (const record of records) {
      if (neverSent(record) || !recordMatchesFilter(record, conditions)) continue;
      await inTurn(integration.id, () => enqueue(integration, { ...recordItem(record, "upsert"), force: true }));
      count += 1;
      if (type === "statistics" && String(line.data?.flow_include_lines ?? "true") !== "false") {
        for (const ln of await listStatLinesDb(record.id)) {
          if (String(ln.value ?? "").trim() === "") continue;
          await inTurn(integration.id, () => enqueue(integration, { ...statLineItem(record.id, ln, "upsert", statZoneOf(record)), force: true }));
          count += 1;
        }
      }
    }
  }
  return count;
}
