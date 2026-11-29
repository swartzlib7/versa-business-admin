/**
 * Stock actions (1.0.29, state_stock.md §6.1, §6.4):
 *   Receive stock    vendor bill → a Draft Stock Receipt of what is still to come in
 *   Fill products    a Stock Count gets a line for each product with stock or a reorder level
 *                    at its Location
 */
import { adapter } from "@/lib/data/adapter";
import { getInstance, listInstances, type RecordInstance } from "@/lib/fixtures/record-instances";
import { foldRecordTypeApiName } from "@/lib/catalog/name-aliases";
import { primaryOrganization } from "@/lib/organizations/primary-org";
import { isPrimaryAddress } from "@/lib/records/location-primary";
import type { WriteLine } from "@/lib/records/pipeline";
import { readLevels } from "@/lib/stock/ledger";
import { isStockedProduct } from "@/lib/stock/posting";
import { REORDER_GROUP } from "@/lib/stock/units";

export const RECEIPT_TYPE = "production_stock_receipt";
export const COUNT_TYPE = "production_stock_count";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v));
  return text(v) !== "" && Number.isFinite(n) ? n : 0;
};
const qty = (n: number) => String(Math.round(n * 1e6) / 1e6);
const truthy = (v: unknown) => /^(true|1|yes)$/i.test(text(v));

async function listRecords(type: string): Promise<RecordInstance[]> {
  return adapter.listRecords ? adapter.listRecords({ type_api_name: type }) : listInstances({ type_api_name: type });
}

async function getRecord(id: string): Promise<RecordInstance | null> {
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

/** Where stock goes by default: the Primary Org's primary-address Location if it holds stock, else the only one that does. */
export async function defaultStockLocation(): Promise<string> {
  const holding = (await listRecords("location")).filter((l) => truthy(l.data?.holds_stock));
  if (!holding.length) return "";
  const own = adapter.listOrganizations ? primaryOrganization(await adapter.listOrganizations())?.id ?? "" : "";
  const mine = holding.filter((l) => own && text(l.data?.organization_id) === own);
  return (mine.find((l) => isPrimaryAddress(l.data?.is_primary)) ?? (holding.length === 1 ? holding[0] : mine[0]))?.id ?? "";
}

/** Quantity per bill line already on this bill's receipts (any status). */
async function receivedBefore(billId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const receipt of await listRecords(RECEIPT_TYPE)) {
    if (text(receipt.data?.vendor_bill_id) !== billId) continue;
    for (const line of receipt.lines ?? []) {
      const source = text(line.data?.line_source_line_id);
      if (source) out.set(source, (out.get(source) ?? 0) + num(line.data?.line_qty));
    }
  }
  return out;
}

type Built =
  | { ok: true; name: string; data: Record<string, string>; lines: WriteLine[] }
  | { ok: false; status: number; code: string; message: string };

/** A Draft receipt for a vendor bill's product lines not yet received. */
export async function buildReceiptFromBill(bill: RecordInstance): Promise<Built> {
  if (foldRecordTypeApiName(bill.type_api_name) !== "treasury_transaction" || text(bill.data?.document_kind) !== "bill") {
    return { ok: false, status: 400, code: "NOT_A_BILL", message: "Only a vendor bill (a Transaction with Document kind Bill) can be received into stock." };
  }
  const before = await receivedBefore(bill.id);
  const lines: WriteLine[] = [];
  for (const line of bill.lines ?? []) {
    const productId = text(line.data?.line_product_id);
    if (!productId) continue;
    const product = await getRecord(productId);
    if (!product || !isStockedProduct(product)) continue;
    const owed = num(line.data?.line_quantity) - (before.get(line.id) ?? 0);
    if (owed <= 0) continue;
    lines.push({
      data: {
        line_product_id: productId,
        line_qty: qty(owed),
        // 1.0.32: the bill line's unit (its price is per that unit).
        ...(text(line.data?.line_uom) ? { line_unit: text(line.data?.line_uom) } : {}),
        line_unit_cost: text(line.data?.line_unit_price),
        line_source_line_id: line.id,
      },
    });
  }
  if (!lines.length) {
    return {
      ok: false,
      status: 409,
      code: "NOTHING_TO_RECEIVE",
      message: "This bill has no product lines left to receive (lines need a Product kept in stock, and what is already on a receipt is left out).",
    };
  }
  const number = text(bill.data?.document_number);
  const name = `Receipt for bill ${number || bill.name || ""}`.trim();
  const data: Record<string, string> = {
    name,
    status: "draft",
    vendor_bill_id: bill.id,
    vendor_org_id: text(bill.data?.counterparty_organization_id),
    location_id: await defaultStockLocation(),
  };
  for (const [k, v] of Object.entries(data)) if (!v) delete data[k];
  return { ok: true, name, data, lines };
}

/**
 * A count's lines plus one per product with stock (or a reorder level) at its Location that the
 * count does not list yet. Counted starts empty for staff to fill in.
 */
export async function countLinesToAdd(count: RecordInstance): Promise<{ ok: true; lines: WriteLine[] } | { ok: false; status: number; code: string; message: string }> {
  if (foldRecordTypeApiName(count.type_api_name) !== COUNT_TYPE) {
    return { ok: false, status: 400, code: "NOT_A_COUNT", message: "Fill with this Location's products works on a Stock Count." };
  }
  const location = text(count.data?.location_id);
  if (!location) return { ok: false, status: 400, code: "NO_STOCK_LOCATION", message: "Choose the count's Location first." };
  const listed = new Set((count.lines ?? []).map((l) => text(l.data?.line_product_id)));
  const wanted = new Set<string>();
  for (const level of await readLevels({ location })) if (level.qty !== 0) wanted.add(level.product_id);
  const products = await listRecords("production_product");
  for (const p of products) {
    if ((p.lines ?? []).some((l) => text(l.line_group) === REORDER_GROUP && text(l.data?.reorder_location_id) === location)) wanted.add(p.id);
  }
  const byId = new Map(products.map((p) => [p.id, p]));
  const add = [...wanted]
    .filter((id) => !listed.has(id) && byId.has(id) && isStockedProduct(byId.get(id)!))
    .sort((a, b) => (byId.get(a)?.name ?? "").localeCompare(byId.get(b)?.name ?? ""));
  return {
    ok: true,
    lines: [
      ...(count.lines ?? []).map((l) => ({ id: l.id, line_group: l.line_group, data: { ...(l.data ?? {}) } })),
      ...add.map((id) => ({ data: { line_product_id: id, line_counted: "" } })),
    ],
  };
}
