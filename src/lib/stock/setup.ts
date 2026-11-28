/**
 * Stock set-up on start (1.0.29, state_stock.md §3). Until some Location says whether it holds
 * stock, the Primary Org's primary-address Location (else its only one) is set to Holds stock, so
 * an install with one place can count and receive stock at once. Once any Location carries a Holds
 * stock value (ticked or not), this never runs again.
 */
import { adapter } from "@/lib/data/adapter";
import { primaryOrganization } from "@/lib/organizations/primary-org";
import { isPrimaryAddress } from "@/lib/records/location-primary";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

export async function ensureStockLocation(): Promise<string | null> {
  const g = globalThis as Record<string, unknown>;
  if (g.__vbaStockLocation__) return null;
  g.__vbaStockLocation__ = true;
  if (!adapter.listRecords || !adapter.updateRecord || !adapter.listOrganizations) return null;
  const locations = await adapter.listRecords({ type_api_name: "location" });
  if (locations.some((l) => text(l.data?.holds_stock) !== "")) return null;
  const own = primaryOrganization(await adapter.listOrganizations())?.id ?? "";
  if (!own) return null;
  const mine = locations.filter((l) => text(l.data?.organization_id) === own);
  const chosen = mine.find((l) => isPrimaryAddress(l.data?.is_primary)) ?? (mine.length === 1 ? mine[0] : undefined);
  if (!chosen) return null;
  const result = await adapter.updateRecord(chosen.id, { data: { ...(chosen.data ?? {}), holds_stock: "true" } });
  if (result.ok) console.log(`Stock: "${chosen.name}" holds stock (the Primary Org's main Location).`);
  return result.ok ? chosen.id : null;
}

const STAMP = "__shipments_before_stock_1_0_30__";

/**
 * 1.0.30 (state_stock.md §6.5): shipments already Shipped or Delivered when this version first
 * starts left before stock was kept, so they go on the never-post list (stock_posting_skip).
 * Migration 0026 lists the ones there when it runs; this catches any shipped between the migration
 * and the first start, then leaves a marker row so it never runs again. A shipment with movements
 * is never listed.
 */
export async function ensureShipmentsStamped(): Promise<number> {
  const g = globalThis as Record<string, unknown>;
  if (g.__vbaShipmentsStamped__) return 0;
  g.__vbaShipmentsStamped__ = true;
  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/lib/db/client");
  const db = getDb();
  const rowsOf = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] })?.rows ?? []));
  if (rowsOf(await db.execute(sql`SELECT 1 FROM stock_posting_skip WHERE record_id = ${STAMP}`)).length) return 0;
  const added = rowsOf(
    await db.execute(sql`
      INSERT INTO stock_posting_skip (record_id, reason)
      SELECT r.id, 'Shipped before stock was kept (first start of 1.0.30)'
      FROM record r JOIN record_type t ON t.id = r.record_type_id
      WHERE t.api_name = 'production_shipment'
        AND lower(coalesce(r.header->>'status', '')) IN ('shipped', 'delivered')
        AND NOT EXISTS (SELECT 1 FROM stock_movement m WHERE m.source_record_id = r.id)
      ON CONFLICT (record_id) DO NOTHING
      RETURNING record_id`),
  ).length;
  await db.execute(sql`INSERT INTO stock_posting_skip (record_id, reason) VALUES (${STAMP}, 'marker: shipments shipped before 1.0.30 are listed') ON CONFLICT (record_id) DO NOTHING`);
  if (added) console.log(`Stock: ${added} shipment${added === 1 ? "" : "s"} shipped before this version will take nothing out of stock.`);
  return added;
}
