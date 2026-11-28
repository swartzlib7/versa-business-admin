/**
 * Bills of Materials and Production Runs (1.0.31, state_stock.md §2, §6.2).
 *
 *   Bill of Materials   a product's `materials` lines: what ONE stock unit of it is made of. A bill
 *                       may name products that have bills of their own (levels); it may not lead
 *                       back to its own product (BOM_LOOP).
 *   Production Run      what was made, the materials used and extra costs. Its material lines are
 *                       filled from the product's bill, scaled by the quantity made; Planned is the
 *                       bill's figure, Used starts equal to it and a Used staff changed is kept.
 *                       Done takes the materials out at average cost and puts the product in at
 *                       (materials + extra costs) ÷ quantity (ledger.ts, kind `run`).
 *
 * Only this file knows the bill's field names; the run's come from its type's `stock_posting`.
 */
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import type { StockPosting } from "@/lib/fixtures/record-types";
import { roundCost, roundQty } from "@/lib/stock/cost";
import { formatQty, unitsOfProduct } from "@/lib/stock/units";

export const BOM_GROUP = "materials";
export const PRODUCT_TYPE = "production_product";

type Line = { id?: string; line_group?: string; data: Record<string, string> };
type Problem = { code: string; message: string };
type Getter = (id: string) => Promise<RecordInstance | null>;

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v).replace(/,/g, ""));
  return text(v) !== "" && Number.isFinite(n) ? n : NaN;
};
const truthy = (v: unknown) => /^(true|1|yes)$/i.test(text(v));
const money = (n: number) => String(Math.round(n * 100) / 100);

async function defaultGetter(id: string): Promise<RecordInstance | null> {
  const [{ adapter }, { getInstance }] = await Promise.all([import("@/lib/data/adapter"), import("@/lib/fixtures/record-instances")]);
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

function cached(get: Getter): Getter {
  const seen = new Map<string, RecordInstance | null>();
  return async (id) => {
    if (!seen.has(id)) seen.set(id, await get(id));
    return seen.get(id) ?? null;
  };
}

// ── Bill of Materials ───────────────────────────────────────────────────────

export type BomLine = { product_id: string; qty: number; unit: string; stock_qty: number; notes: string };

/** A product's bill: each material with its quantity for one, in its unit and in the material's stock unit. */
export function bomOf(product: Pick<RecordInstance, "lines"> | { lines?: Line[] }): BomLine[] {
  const out: BomLine[] = [];
  for (const line of (product.lines ?? []) as Line[]) {
    if (text(line.line_group) !== BOM_GROUP) continue;
    const id = text(line.data?.bom_product_id);
    const qty = num(line.data?.bom_qty);
    if (!id || !(qty > 0)) continue;
    const stock = num(line.data?.bom_stock_qty);
    out.push({ product_id: id, qty, unit: text(line.data?.bom_unit), stock_qty: Number.isNaN(stock) ? qty : stock, notes: text(line.data?.bom_notes) });
  }
  return out;
}

/**
 * A product's bill makes sense: Made here is on, each material once, a quantity above 0, never the
 * product itself, and no path through the materials' own bills back to this product.
 */
export async function bomProblem(args: {
  id?: string;
  name: string;
  data: Record<string, string>;
  lines: Line[];
  get?: Getter;
}): Promise<Problem | null> {
  const lines = args.lines.filter((l) => text(l.line_group) === BOM_GROUP && (text(l.data?.bom_product_id) || text(l.data?.bom_qty)));
  if (!lines.length) return null;
  const problems: string[] = [];
  if (!truthy(args.data.is_made)) problems.push("tick Made here: only a product made here has a Bill of Materials");
  const seen = new Set<string>();
  for (const [i, line] of lines.entries()) {
    const id = text(line.data?.bom_product_id);
    if (!id) problems.push(`Bill of Materials line ${i + 1}: choose the Material`);
    else if (args.id && id === args.id) return { code: "BOM_LOOP", message: `${args.name} can't be a material of itself. Nothing was saved.` };
    else if (seen.has(id)) problems.push(`Bill of Materials line ${i + 1}: that material is listed twice (add the quantities together)`);
    seen.add(id);
    if (!(num(line.data?.bom_qty) > 0)) problems.push(`Bill of Materials line ${i + 1}: Quantity for one must be more than 0`);
  }
  if (problems.length) return { code: "INVALID_STOCK_SETUP", message: `${[...new Set(problems)].slice(0, 5).join("; ")}. Nothing was saved.` };
  if (!args.id) return null; // a new product is on no bill yet
  // Walk the materials' own bills: reaching this product again is a loop.
  const get = cached(args.get ?? defaultGetter);
  const visited = new Set<string>();
  const walk = async (id: string, path: string[]): Promise<string[] | null> => {
    if (id === args.id) return path;
    if (visited.has(id) || path.length > 25) return null;
    visited.add(id);
    const material = await get(id);
    if (!material) return null;
    for (const next of bomOf(material)) {
      const found = await walk(next.product_id, [...path, material.name || id]);
      if (found) return found;
    }
    return null;
  };
  for (const id of seen) {
    const material = await get(id);
    if (!material) continue;
    for (const next of bomOf(material)) {
      const loop = await walk(next.product_id, [material.name || id]);
      if (loop) {
        return {
          code: "BOM_LOOP",
          message: `${args.name} can't use ${loop[0]} as a material: ${loop[0]} is itself made from ${args.name} (${[args.name, ...loop, args.name].join(" → ")}). Nothing was saved.`,
        };
      }
    }
  }
  return null;
}

export type BomCost = {
  lines: Array<{ product_id: string; product: string; qty: number; unit: string; stock_qty: number; stock_unit: string; avg_cost: number; cost: number; has_cost: boolean; has_bom: boolean }>;
  cost_per_one: number;
  /** Every material has a cost. */
  complete: boolean;
};

/** What one of the product costs in materials at today's averages (one level: a made part counts at its own average). */
export async function bomCost(
  product: RecordInstance,
  costs: Map<string, { avg_cost: number; has_cost: boolean }>,
  get: Getter = defaultGetter,
): Promise<BomCost> {
  const lines: BomCost["lines"] = [];
  let total = 0;
  let complete = true;
  for (const b of bomOf(product)) {
    const material = await get(b.product_id);
    const c = costs.get(b.product_id);
    const cost = roundCost(b.stock_qty * (c?.avg_cost ?? 0));
    if (!c?.has_cost) complete = false;
    total += cost;
    lines.push({
      product_id: b.product_id,
      product: material?.name ?? b.product_id,
      qty: b.qty,
      unit: b.unit || (material ? unitsOfProduct(material).stock : ""),
      stock_qty: b.stock_qty,
      stock_unit: material ? unitsOfProduct(material).stock : "",
      avg_cost: c?.avg_cost ?? 0,
      cost,
      has_cost: !!c?.has_cost,
      has_bom: material ? bomOf(material).length > 0 : false,
    });
  }
  return { lines, cost_per_one: roundCost(total), complete: complete && lines.length > 0 };
}

/** The products whose bills name this one. */
export function usedIn(productId: string, products: RecordInstance[]): Array<{ product_id: string; product: string; qty: number; unit: string }> {
  const out: Array<{ product_id: string; product: string; qty: number; unit: string }> = [];
  for (const p of products) {
    const hit = bomOf(p).find((b) => b.product_id === productId);
    if (hit) out.push({ product_id: p.id, product: p.name, qty: hit.qty, unit: hit.unit });
  }
  return out.sort((a, b) => a.product.localeCompare(b.product));
}

// ── Production Runs ─────────────────────────────────────────────────────────

type RunFields = { product: string; qtyTyped: string; unit: string; qtyStock: string };

/** The run's header fields for what was made: the product, the typed quantity and its unit, the stock-unit quantity. */
function runFields(cfg: StockPosting, fields: FieldDefinition[]): RunFields | null {
  const o = cfg.output;
  if (!o) return null;
  const unitField = fields.find((f) => f.unit_of?.stock_qty_field === o.qty_field && f.unit_of.product_field === o.product_field);
  return { product: o.product_field, qtyTyped: unitField?.unit_of?.quantity_field ?? o.qty_field, unit: unitField?.api_name ?? "", qtyStock: o.qty_field };
}

/** Quantity made in the product's stock unit, from what the save carries (the Unit step runs later). */
function madeInStockUnit(rf: RunFields, data: Record<string, unknown>, product: RecordInstance | null): number {
  const typed = num(data[rf.qtyTyped]);
  if (Number.isNaN(typed)) return NaN;
  if (!rf.unit || !product) return typed;
  const units = unitsOfProduct(product);
  const factor = units.factors.get(text(data[rf.unit]) || units.stock);
  return factor === undefined ? NaN : typed * factor;
}

/**
 * The run's lines with its materials filled from the product's bill (module comment). Runs when the
 * record is new, when its product or quantity made changed, or when asked (`force`: the button).
 * Otherwise the lines come back as they were sent, with Planned kept from the stored lines.
 * `mainGroup` is the materials' lines group; other groups (extra costs) are never touched.
 */
export async function prefillRunLines(args: {
  cfg: StockPosting;
  fields: FieldDefinition[];
  mainGroup: string;
  data: Record<string, string>;
  lines?: Line[];
  current?: RecordInstance | null;
  posted: boolean;
  force?: boolean;
  get?: Getter;
}): Promise<Line[] | undefined> {
  const o = args.cfg.output;
  const rf = runFields(args.cfg, args.fields);
  if (!o || !rf || !o.line_planned_field || !o.line_used_field) return args.lines;
  const planned = o.line_planned_field;
  const used = o.line_used_field;
  const unitField = o.line_unit_field ?? "";
  const productField = args.cfg.product_field;
  const isMaterial = (l: { line_group?: string | null }) => (text(l.line_group) || args.mainGroup) === args.mainGroup || text(l.line_group) === "default";
  const stored = new Map((args.current?.lines ?? []).map((l) => [l.id, l]));

  // Planned is VBA's figure: a line sent back keeps the stored one.
  const keepPlanned = (lines: Line[] | undefined) =>
    lines?.map((l) => {
      if (!isMaterial(l) || !l.id || !stored.has(l.id)) return l;
      return { ...l, data: { ...l.data, [planned]: text(stored.get(l.id)?.data?.[planned]) } };
    });

  const get = cached(args.get ?? defaultGetter);
  const productId = text(args.data[rf.product]);
  if (args.posted || !productId) return keepPlanned(args.lines);
  const product = await get(productId);
  if (!product) return keepPlanned(args.lines);
  const made = madeInStockUnit(rf, args.data, product);
  const before = args.current
    ? { product: text(args.current.data?.[rf.product]), made: num(args.current.data?.[rf.qtyStock]) }
    : null;
  const changed = !before || before.product !== productId || (!Number.isNaN(made) && roundQty(made) !== roundQty(Number.isNaN(before.made) ? -1 : before.made));
  if (!args.force && !changed) return keepPlanned(args.lines);
  if (Number.isNaN(made) || !(made > 0)) return keepPlanned(args.lines);

  const base: Line[] =
    args.lines ??
    (args.current?.lines ?? []).map((l) => ({
      id: l.id,
      line_group: l.line_group ?? undefined,
      data: Object.fromEntries(Object.entries(l.data ?? {}).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)])),
    }));
  const bill = bomOf(product);
  const onBill = new Map(bill.map((b) => [b.product_id, b]));
  const done = new Set<string>();
  const out: Line[] = [];
  for (const line of base) {
    if (!isMaterial(line)) {
      out.push(line);
      continue;
    }
    const id = text(line.data[productField]);
    const b = id ? onBill.get(id) : undefined;
    if (!b || done.has(id)) {
      // Not on the bill (staff added it, or the bill changed): kept, with no Planned.
      out.push({ ...line, data: { ...line.data, [planned]: "" } });
      continue;
    }
    done.add(id);
    const material = await get(id);
    const units = material ? unitsOfProduct(material) : { stock: "", factors: new Map<string, number>() };
    const oldPlanned = text(line.id && stored.has(line.id) ? stored.get(line.id)?.data?.[planned] : line.data[planned]);
    const usedNow = text(line.data[used]);
    const untouched = usedNow === "" || (oldPlanned !== "" && num(usedNow) === num(oldPlanned));
    // A line staff left alone follows the bill, unit and all; one they changed keeps its unit and Used.
    const unit = untouched ? b.unit || units.stock : text(unitField ? line.data[unitField] : "") || b.unit || units.stock;
    const factor = units.factors.get(unit) ?? 1;
    const plannedQty = formatQty((b.stock_qty * made) / factor);
    out.push({
      ...line,
      data: { ...line.data, [planned]: plannedQty, [used]: untouched ? plannedQty : usedNow, ...(unitField ? { [unitField]: unit } : {}) },
    });
  }
  for (const b of bill) {
    if (done.has(b.product_id)) continue;
    const material = await get(b.product_id);
    const units = material ? unitsOfProduct(material) : { stock: "", factors: new Map<string, number>() };
    const unit = b.unit || units.stock;
    const plannedQty = formatQty((b.stock_qty * made) / (units.factors.get(unit) ?? 1));
    out.push({ line_group: args.mainGroup || undefined, data: { [productField]: b.product_id, [planned]: plannedQty, [used]: plannedQty, ...(unitField ? { [unitField]: unit } : {}) } });
  }
  return out;
}

/**
 * The run's cost figures while it is open: each material at today's average, plus the extra costs,
 * over the quantity made. Mutates `data` and `lines`. (Once Done, the posted figures are written
 * back by `writeRunCosts`.)
 */
export function estimateRunCosts(args: {
  cfg: StockPosting;
  data: Record<string, string>;
  materialLines: Line[];
  extraCosts: number;
  costs: Map<string, { avg_cost: number; has_cost: boolean }>;
}): void {
  const o = args.cfg.output;
  if (!o) return;
  let materials = 0;
  for (const line of args.materialLines) {
    const id = text(line.data[args.cfg.product_field]);
    const qty = num(line.data[args.cfg.qty_field]);
    const c = costs(args.costs, id);
    const cost = id && qty > 0 && c.has_cost ? Math.round(qty * c.avg_cost * 100) / 100 : 0;
    materials += cost;
    if (o.line_cost_field) line.data[o.line_cost_field] = id && qty > 0 && c.has_cost ? money(cost) : "";
  }
  const total = materials + args.extraCosts;
  const made = num(args.data[o.qty_field]);
  if (o.materials_cost_field) args.data[o.materials_cost_field] = money(materials);
  if (o.total_cost_field) args.data[o.total_cost_field] = money(total);
  if (o.unit_cost_field) args.data[o.unit_cost_field] = made > 0 ? String(roundCost(total / made)) : "";
}

const costs = (map: Map<string, { avg_cost: number; has_cost: boolean }>, id: string) => map.get(id) ?? { avg_cost: 0, has_cost: false };

/**
 * After a run posted: write what the ledger really did (each material's cost, the materials total,
 * the total and the cost per stock unit of what was made) onto the run. Straight to the store: the
 * figures are VBA's own, and the save pipeline has just run.
 */
export async function writeRunCosts(record: RecordInstance, cfg: StockPosting): Promise<void> {
  const o = cfg.output;
  if (!o) return;
  const [{ adapter }, { readMovements }] = await Promise.all([import("@/lib/data/adapter"), import("@/lib/stock/ledger")]);
  if (!adapter.updateRecord) return;
  const movements = await readMovements({ source: record.id, limit: 1000 });
  const reversed = new Set(movements.map((m) => m.reverses_id).filter(Boolean));
  const live = movements.filter((m) => m.kind !== "reversal" && !reversed.has(m.id));
  const costOfLine = new Map<string, number>();
  let materials = 0;
  let unitCost: number | null = null;
  for (const m of live) {
    if (m.qty < 0) {
      const cost = Math.round(-m.qty * m.unit_cost * 100) / 100;
      materials += cost;
      if (m.source_line_id) costOfLine.set(m.source_line_id, (costOfLine.get(m.source_line_id) ?? 0) + cost);
    } else if (m.qty > 0) unitCost = m.unit_cost;
  }
  if (unitCost === null) return;
  const made = num(record.data?.[o.qty_field]);
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(record.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
  if (o.materials_cost_field) data[o.materials_cost_field] = money(materials);
  if (o.total_cost_field) data[o.total_cost_field] = money(made > 0 ? unitCost * made : materials);
  if (o.unit_cost_field) data[o.unit_cost_field] = String(roundCost(unitCost));
  const lines = (record.lines ?? []).map((line) => {
    const lineData: Record<string, string> = {};
    for (const [k, v] of Object.entries(line.data ?? {})) lineData[k] = v === null || v === undefined ? "" : String(v);
    if (o.line_cost_field && costOfLine.has(line.id)) lineData[o.line_cost_field] = money(costOfLine.get(line.id) ?? 0);
    return { id: line.id, line_group: line.line_group ?? undefined, data: lineData };
  });
  await adapter.updateRecord(record.id, { data, lines });
}
