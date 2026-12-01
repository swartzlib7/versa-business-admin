/**
 * Upgrade step of 1.0.40 (state_integrations.md §3.3): Exchange rows stored as one row per
 * exchange become one row per item and operation. The plan is exchange-rows.ts
 * `planOneRowPerOperation`; this reads the rows (without their payloads), then deletes and
 * relabels in one transaction. The deleted rows are gone for good (Primary User, 2026-11-30).
 */
import { planOneRowPerOperation, type StoredRow } from "@/lib/integrations/exchange-rows";
import { textArray } from "@/lib/db/text-array";

const AT_ONCE = 5000;

export async function oneRowPerOperation(): Promise<string | void> {
  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/lib/db/client");
  const db = getDb();
  const result = await db.execute(sql`
    SELECT r.id, r.header->>'integration_id' AS integration, r.header->>'origin' AS origin,
           COALESCE(r.header->>'source_table', '') AS source_table, r.header->>'source_id' AS source,
           COALESCE(r.header->>'action', '') AS action, COALESCE(r.header->>'status', '') AS status,
           to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') AS created
    FROM record r JOIN record_type t ON t.id = r.record_type_id
    WHERE t.api_name = 'vendor_exchange'
      AND r.header->>'origin' IN ('inbound', 'outbound')
      AND COALESCE(r.header->>'integration_id', '') <> ''
      AND COALESCE(r.header->>'source_id', '') <> ''`);
  const raw = (Array.isArray(result) ? result : ((result as { rows?: unknown[] }).rows ?? [])) as Array<Record<string, unknown>>;
  const rows: StoredRow[] = raw.map((r) => ({
    id: String(r.id),
    integration: String(r.integration),
    origin: String(r.origin),
    table: String(r.source_table),
    source: String(r.source),
    action: String(r.action),
    status: String(r.status),
    created: String(r.created),
  }));
  const plan = planOneRowPerOperation(rows);
  if (!plan.create.length && !plan.update.length && !plan.remove.length) return;
  await db.transaction(async (tx) => {
    for (let i = 0; i < plan.remove.length; i += AT_ONCE) {
      await tx.execute(sql`DELETE FROM record WHERE id = ANY(${textArray(plan.remove.slice(i, i + AT_ONCE))}::text[])`);
    }
    for (const [action, ids] of [["create", plan.create], ["update", plan.update]] as const) {
      for (let i = 0; i < ids.length; i += AT_ONCE) {
        await tx.execute(sql`UPDATE record SET header = jsonb_set(header, '{action}', to_jsonb(${action}::text)) WHERE id = ANY(${textArray(ids.slice(i, i + AT_ONCE))}::text[])`);
      }
    }
  });
  return `Exchange: ${plan.create.length} Create and ${plan.update.length} Update row(s) kept, ${plan.remove.length} row(s) between them deleted.`;
}
