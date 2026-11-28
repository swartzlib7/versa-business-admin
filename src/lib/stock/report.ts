/**
 * What is in stock (1.0.29, state_stock.md §8, §9, §11): the Stock list (every product at every
 * Location with stock, a movement or a reorder level), one product's stock, and the movements with
 * their documents. Flags are worked out when read: below_zero, low, no_cost, check_cost.
 */
import { adapter } from "@/lib/data/adapter";
import { listFieldDefinitions } from "@/lib/fixtures/catalog";
import { getInstance, listInstances, type RecordInstance } from "@/lib/fixtures/record-instances";
import { getRecordType } from "@/lib/fixtures/record-types";
import { foldRecordTypeApiName } from "@/lib/catalog/name-aliases";
import { readCosts, readLevels, readMovements, type MovementRow } from "@/lib/stock/ledger";
import { isStockedProduct } from "@/lib/stock/posting";
import { REORDER_GROUP, unitsOfProduct } from "@/lib/stock/units";
import { roundQty } from "@/lib/stock/cost";
import type { BomCost } from "@/lib/stock/production";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v));
  return text(v) !== "" && Number.isFinite(n) ? n : NaN;
};
const truthy = (v: unknown) => /^(true|1|yes)$/i.test(text(v));
const money = (n: number) => Math.round(n * 100) / 100;

async function listRecords(type: string): Promise<RecordInstance[]> {
  return adapter.listRecords ? adapter.listRecords({ type_api_name: type }) : listInstances({ type_api_name: type });
}
async function getRecord(id: string): Promise<RecordInstance | null> {
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

export type StockFlag = "below_zero" | "low" | "no_cost" | "check_cost";

export type StockRow = {
  product_id: string;
  product: string;
  sku: string;
  location_id: string;
  location: string;
  qty: number;
  unit: string;
  reorder_level: number | null;
  reorder_qty: number | null;
  avg_cost: number;
  value: number;
  flags: StockFlag[];
};

function reorderLines(product: RecordInstance): Map<string, { level: number; qty: number | null }> {
  const out = new Map<string, { level: number; qty: number | null }>();
  for (const line of product.lines ?? []) {
    if (text(line.line_group) !== REORDER_GROUP) continue;
    const loc = text(line.data?.reorder_location_id);
    const level = num(line.data?.reorder_level);
    if (!loc || Number.isNaN(level)) continue;
    const q = num(line.data?.reorder_qty);
    out.set(loc, { level, qty: Number.isNaN(q) ? null : q });
  }
  return out;
}

/** Product kind filter: sold, made, used (the product's ticks). */
export type ProductFilter = "sold" | "made" | "used";

function passesKind(p: RecordInstance, kind?: ProductFilter): boolean {
  if (!kind) return true;
  const field = kind === "sold" ? "is_sold" : kind === "made" ? "is_made" : "is_used";
  return truthy(p.data?.[field]);
}

export async function stockList(filter: {
  product?: string;
  location?: string;
  flags?: StockFlag[];
  kind?: ProductFilter;
} = {}): Promise<{ rows: StockRow[]; total_value: number }> {
  const [levels, costs, products, locations] = await Promise.all([
    readLevels({ product: filter.product, location: filter.location }),
    readCosts(filter.product),
    filter.product ? getRecord(filter.product).then((p) => (p ? [p] : [])) : listRecords("production_product"),
    listRecords("location"),
  ]);
  const productById = new Map(products.map((p) => [p.id, p]));
  const locationName = new Map(locations.map((l) => [l.id, l.name]));
  const keyed = new Map<string, number>();
  for (const l of levels) keyed.set(`${l.product_id}|${l.location_id}`, l.qty);
  for (const p of products) {
    for (const loc of reorderLines(p).keys()) {
      if (filter.location && loc !== filter.location) continue;
      const k = `${p.id}|${loc}`;
      if (!keyed.has(k)) keyed.set(k, 0);
    }
  }
  const rows: StockRow[] = [];
  for (const [k, qty] of keyed) {
    const [productId, locationId] = k.split("|");
    const p = productById.get(productId);
    if (!p || !isStockedProduct(p) || !passesKind(p, filter.kind)) continue;
    const cost = costs.get(productId);
    const avg = cost?.avg_cost ?? 0;
    const reorder = reorderLines(p).get(locationId);
    const flags: StockFlag[] = [];
    if (qty < 0) flags.push("below_zero");
    else if (reorder && qty < reorder.level) flags.push("low");
    if (cost && !cost.has_cost) flags.push("no_cost");
    if (cost?.check_cost) flags.push("check_cost");
    rows.push({
      product_id: productId,
      product: p.name,
      sku: text(p.data?.sku),
      location_id: locationId,
      location: locationName.get(locationId) ?? "(deleted Location)",
      qty: roundQty(qty),
      unit: unitsOfProduct(p).stock,
      reorder_level: reorder?.level ?? null,
      reorder_qty: reorder?.qty ?? null,
      avg_cost: avg,
      value: money(qty * avg),
      flags,
    });
  }
  const wanted = filter.flags?.length ? new Set(filter.flags) : null;
  const shown = (wanted ? rows.filter((r) => r.flags.some((f) => wanted.has(f))) : rows).sort(
    (a, b) => a.product.localeCompare(b.product) || a.location.localeCompare(b.location),
  );
  return { rows: shown, total_value: money(shown.reduce((s, r) => s + r.value, 0)) };
}

export type MovementView = MovementRow & {
  product: string;
  location: string;
  document: string;
  document_type: string;
  document_type_label: string;
};

/** The document's number (its Number automatically field), else its name. */
function documentLabel(record: RecordInstance | null): string {
  if (!record) return "(deleted)";
  const object = getRecordType(foldRecordTypeApiName(record.type_api_name))?.object_api_name || record.type_api_name;
  const numberField = listFieldDefinitions(object).find((f) => f.auto_number);
  return (numberField && text(record.data?.[numberField.api_name])) || record.name;
}

export async function movementsView(filter: Parameters<typeof readMovements>[0]): Promise<MovementView[]> {
  const rows = await readMovements(filter);
  const ids = new Set<string>();
  for (const r of rows) [r.product_id, r.location_id, r.source_record_id].filter(Boolean).forEach((id) => ids.add(id));
  const records = new Map<string, RecordInstance | null>();
  await Promise.all([...ids].map(async (id) => records.set(id, await getRecord(id))));
  return rows.map((r) => {
    const source = records.get(r.source_record_id) ?? null;
    return {
      ...r,
      product: records.get(r.product_id)?.name ?? "(deleted product)",
      location: records.get(r.location_id)?.name ?? "(deleted Location)",
      document: documentLabel(source),
      document_type: r.source_type,
      document_type_label: getRecordType(r.source_type)?.label ?? r.source_type,
    };
  });
}

/** One product: per Location, totals, its units and its last movements. */
export async function productStock(productId: string): Promise<
  | null
  | {
      product: { id: string; name: string; sku: string; stock_unit: string; units: Array<{ unit: string; factor: number }>; stocked: boolean };
      locations: StockRow[];
      totals: { qty: number; value: number; avg_cost: number; has_cost: boolean; check_cost: boolean };
      movements: MovementView[];
      /** 1.0.31: what one costs in materials at today's averages, and the products made from it. */
      bom: BomCost;
      used_in: Array<{ product_id: string; product: string; qty: number; unit: string }>;
    }
> {
  const product = await getRecord(productId);
  if (!product || foldRecordTypeApiName(product.type_api_name) !== "production_product") return null;
  const units = unitsOfProduct(product);
  const [{ rows }, costs, movements] = await Promise.all([
    stockList({ product: productId }),
    readCosts(productId),
    movementsView({ product: productId, limit: 50 }),
  ]);
  const cost = costs.get(productId);
  const qty = roundQty(rows.reduce((s, r) => s + r.qty, 0));
  const { bomCost, bomOf, usedIn } = await import("@/lib/stock/production");
  const allCosts = bomOf(product).length ? await readCosts() : costs;
  const products = adapter.listRecords ? await adapter.listRecords({ type_api_name: "production_product" }) : [];
  return {
    product: {
      id: product.id,
      name: product.name,
      sku: text(product.data?.sku),
      stock_unit: units.stock,
      units: [...units.factors].filter(([u]) => u !== units.stock).map(([unit, factor]) => ({ unit, factor })),
      stocked: isStockedProduct(product),
    },
    locations: rows,
    totals: {
      qty,
      value: money(qty * (cost?.avg_cost ?? 0)),
      avg_cost: cost?.avg_cost ?? 0,
      has_cost: cost?.has_cost ?? false,
      check_cost: cost?.check_cost ?? false,
    },
    movements,
    bom: await bomCost(product, allCosts),
    used_in: usedIn(productId, products),
  };
}

/** 1.0.31: just a product's stock unit and its Units (what a Unit list on a form offers). */
export async function productUnits(productId: string): Promise<{ id: string; stock_unit: string; units: Array<{ unit: string; factor: number }> } | null> {
  const product = await getRecord(productId);
  if (!product || foldRecordTypeApiName(product.type_api_name) !== "production_product") return null;
  const units = unitsOfProduct(product);
  return { id: product.id, stock_unit: units.stock, units: [...units.factors].filter(([u]) => u !== units.stock).map(([unit, factor]) => ({ unit, factor })) };
}
