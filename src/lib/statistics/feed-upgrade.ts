/**
 * Start-up step (1.0.33, open item OI-21): Units Shipped counts the product's stock unit.
 *
 * Until 1.0.32 a shipment line had one quantity, Shipped, in the product's stock unit, and the
 * Shipments feed totalled it. Since 1.0.32 a line can be typed in another unit ("1 box" of 10), so
 * the feed now totals Shipped (stock unit). A statistic made before this version still names
 * Shipped; on the first start of this version it is moved to Shipped (stock unit) and recomputed.
 * Lines with no stock-unit quantity count their typed Shipped, so no earlier value changes.
 *
 * Runs once per install, as the upgrade step `units-shipped-stock-unit` (upgrade/steps.ts), so a
 * statistic set back to Shipped afterwards stays that way.
 */

const SHIPMENTS = "production_shipment";
const TYPED = "line_qty_shipped";
const STOCK = "line_stock_qty";

/** Does this statistic total the typed Shipped of shipment lines? */
export function totalsTypedShipped(data: Record<string, unknown> | null | undefined): boolean {
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return (
    text(data?.source_record_type) === SHIPMENTS &&
    text(data?.source_read_from) !== "records" &&
    text(data?.source_value_field) === TYPED
  );
}

export async function moveUnitsShippedToStockUnit(): Promise<number> {
  // Loaded when needed, so the pure helper above can be tested without a database.
  const { adapter } = await import("@/lib/data/adapter");
  if (!adapter.listRecords) return 0;
  const { touchRecordFieldDb } = await import("@/lib/db/records-store");
  const { refreshStatisticFromSource } = await import("@/lib/statistics/record-source");
  let moved = 0;
  for (const statistic of await adapter.listRecords({ type_api_name: "statistics" })) {
    if (!totalsTypedShipped(statistic.data)) continue;
    await touchRecordFieldDb(statistic.id, "source_value_field", STOCK);
    await refreshStatisticFromSource(statistic.id);
    moved += 1;
  }
  return moved;
}
