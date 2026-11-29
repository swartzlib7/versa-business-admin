/**
 * Stock in the save pipeline (1.0.29, state_stock.md §2, §3, §6). Called from pipeline.ts:
 *
 *   stockLockProblem     a posted record's stock lines and Locations are read-only (STOCK_POSTED);
 *                        set the status back to change them (that writes reversals)
 *   stockPrepare         after units are worked out: a record being posted now has a Location that
 *                        holds stock, stocked products and sensible quantities; a count's lines
 *                        show what is on hand; products and Locations keep their stock rules
 *   syncStockPosting     after the save (ledger.ts)
 */
import { adapter } from "@/lib/data/adapter";
import { getInstance, type RecordInstance } from "@/lib/fixtures/record-instances";
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import {
  isPostedStatus,
  isPostingSkipped,
  isStockedKind,
  liveMovementCount,
  postingLines,
  locationHasStock,
  postingStatus,
  productHasMovements,
  readLevels,
  stockLines,
  stockPostingOf,
} from "@/lib/stock/ledger";
import { REORDER_GROUP, UNITS_GROUP, formatQty } from "@/lib/stock/units";

type Line = { id?: string; line_group?: string; data: Record<string, string> };
type Problem = { code: string; message: string };

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v).replace(/,/g, ""));
  return text(v) !== "" && Number.isFinite(n) ? n : NaN;
};
const truthy = (v: unknown) => /^(true|1|yes)$/i.test(text(v));

async function getRecord(id: string): Promise<RecordInstance | null> {
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

/** Stock is kept for Kind = Product (or no Kind), not for services, subscriptions or expenses. */
export function isStockedProduct(product: Pick<RecordInstance, "data">): boolean {
  return isStockedKind(product.data?.product_kind);
}

/** Typed lines fields (not worked out by VBA): what staff can change on a line. */
function typedLineFields(fields: FieldDefinition[]): string[] {
  return fields
    .filter((f) => f.zone_role === "list" && !f.read_only && f.data_type !== "formula" && f.data_type !== "summary")
    .map((f) => f.api_name);
}

/** Did a save change a posted record's stock lines? A field left out of a sent line is unchanged. */
function linesChanged(
  sent: Line[],
  stored: Array<{ id: string; data?: Record<string, unknown> | null }>,
  names: string[],
  emptyIsSame: Set<string>,
): boolean {
  if (sent.length !== stored.length) return true;
  const before = new Map(stored.map((l) => [l.id, l.data ?? {}]));
  for (const line of sent) {
    const old = line.id ? before.get(line.id) : undefined;
    if (!old) return true;
    for (const n of names) {
      if (!(n in line.data) || text(line.data[n]) === text(old[n])) continue;
      if (emptyIsSame.has(n) && text(line.data[n]) === "") continue; // an empty Unit means the stock unit
      return true;
    }
  }
  return false;
}

/**
 * STOCK_POSTED: a posted record keeps its stock lines and Locations until its status goes back.
 * 1.0.30: only while it has movements in stock, so a shipment that moved nothing (text-only lines,
 * or shipped before stock was kept) stays editable as before.
 */
export async function stockLockProblem(args: {
  typeApiName: string;
  fields: FieldDefinition[];
  data: Record<string, string>;
  lines?: Line[];
  current?: RecordInstance | null;
}): Promise<Problem | null> {
  const cfg = stockPostingOf(args.typeApiName);
  if (!cfg || !args.current) return null;
  const was = isPostedStatus(cfg, postingStatus(cfg, args.current));
  const now = isPostedStatus(cfg, postingStatus(cfg, { data: args.data, status: args.current.status }));
  if (!was || !now) return null;
  if (cfg.lenient && (await liveMovementCount(args.current.id)) === 0) return null;
  const status = postingStatus(cfg, args.current);
  const changed: string[] = [];
  for (const f of [cfg.location_field, cfg.to_location_field].filter(Boolean) as string[]) {
    if (f in args.data && text(args.data[f]) !== text(args.current.data?.[f])) changed.push(args.fields.find((x) => x.api_name === f)?.label ?? f);
  }
  // 1.0.31: a Done run also keeps what it made, and all its lines (extra costs are in its cost).
  if (cfg.kind === "run" && cfg.output) {
    const unitField = args.fields.find((f) => f.unit_of?.stock_qty_field === cfg.output!.qty_field);
    for (const f of [cfg.output.product_field, unitField?.unit_of?.quantity_field, unitField?.api_name].filter(Boolean) as string[]) {
      if (!(f in args.data) || text(args.data[f]) === text(args.current.data?.[f])) continue;
      if (f === unitField?.api_name && text(args.data[f]) === "") continue; // empty = the stock unit
      changed.push(args.fields.find((x) => x.api_name === f)?.label ?? f);
    }
  }
  if (args.lines) {
    const all = cfg.kind === "run";
    const stored = all ? (args.current.lines ?? []) : stockLines(args.typeApiName, cfg, args.current.lines ?? []);
    const sent = all ? args.lines : stockLines(args.typeApiName, cfg, args.lines);
    const units = new Set(args.fields.filter((f) => f.unit_of).map((f) => f.api_name));
    // A lenient rule (Shipments) locks what moved stock: the product and the quantity.
    // 1.0.32: what staff type is the quantity (the fallback field) and its Unit; the stock quantity follows.
    const unitOfQty = args.fields.find((f) => f.unit_of?.stock_qty_field === cfg.qty_field)?.api_name;
    const names = cfg.lenient
      ? [cfg.product_field, cfg.qty_fallback_field ?? cfg.qty_field, ...(unitOfQty ? [unitOfQty] : [])]
      : typedLineFields(args.fields);
    if (linesChanged(sent, stored, names, units)) changed.push(cfg.lenient ? "the products and quantities on its lines" : "its lines");
  }
  if (!changed.length) return null;
  return {
    code: "STOCK_POSTED",
    message: `This record is ${status}: it has moved stock, so ${changed.join(" and ")} can't change. Set Status back first (that takes its stock movements back out), change it, then set it again. Nothing was saved.`,
  };
}

async function locationProblem(id: string, label: string): Promise<string | null> {
  if (!id) return `${label} is empty: choose the Location the stock is at.`;
  const loc = await getRecord(id);
  if (!loc) return `${label}: that Location no longer exists.`;
  if (!truthy(loc.data?.holds_stock)) return `${label}: "${loc.name}" doesn't hold stock. Tick Holds stock on the Location first, or choose another.`;
  return null;
}

/**
 * After units are worked out, before the calculations. Mutates `lines` (a count's On hand).
 * Returns a problem, or null.
 */
export async function stockPrepare(args: {
  typeApiName: string;
  object: string;
  fields: FieldDefinition[];
  data: Record<string, string>;
  lines?: Line[];
  current?: RecordInstance | null;
}): Promise<Problem | null> {
  if (args.object === "production_product") return productProblem(args);
  if (args.object === "location") return locationStockProblem(args);
  const cfg = stockPostingOf(args.typeApiName);
  if (!cfg) return null;
  const was = args.current ? isPostedStatus(cfg, postingStatus(cfg, args.current)) : false;
  const now = isPostedStatus(cfg, postingStatus(cfg, { data: args.data, status: args.current?.status ?? "" }));
  const lines = stockLines(args.typeApiName, cfg, args.lines ?? args.current?.lines ?? []);
  const label = (f: string) => args.fields.find((x) => x.api_name === f)?.label ?? f;

  // A count shows what is on hand while it is being counted (frozen once Done).
  if (cfg.on_hand_field && args.lines && !was) {
    const location = text(args.data[cfg.location_field]);
    const levels = location ? new Map((await readLevels({ location })).map((l) => [l.product_id, l.qty])) : new Map<string, number>();
    for (const line of stockLines(args.typeApiName, cfg, args.lines)) {
      const product = text(line.data[cfg.product_field]);
      line.data[cfg.on_hand_field] = product && location ? formatQty(levels.get(product) ?? 0) : "";
    }
  }

  if (!now || was) return null;
  // 1.0.30: a lenient rule (Shipments) needs a stock Location only when it has stock to move, and
  // a record on the never-post list is left alone.
  if (cfg.lenient) {
    if (args.current && (await isPostingSkipped(args.current.id))) return null;
    if (!(await postingLines(args.typeApiName, cfg, lines)).length) return null;
    const from = await locationProblem(text(args.data[cfg.location_field]), label(cfg.location_field));
    return from ? { code: "NO_STOCK_LOCATION", message: `${from} This record takes products out of stock. Nothing was saved.` } : null;
  }
  // Being posted now: everything the ledger needs must be there.
  const where = await locationProblem(text(args.data[cfg.location_field]), label(cfg.location_field));
  if (where) return { code: "NO_STOCK_LOCATION", message: `${where} Nothing was saved.` };
  if (cfg.to_location_field) {
    const to = text(args.data[cfg.to_location_field]);
    const toProblem = await locationProblem(to, label(cfg.to_location_field));
    if (toProblem) return { code: "NO_STOCK_LOCATION", message: `${toProblem} Nothing was saved.` };
    if (to === text(args.data[cfg.location_field])) {
      return { code: "SAME_LOCATION", message: `${label(cfg.location_field)} and ${label(cfg.to_location_field)} are the same Location. Nothing was saved.` };
    }
  }
  const withProduct = lines.filter((l) => text(l.data?.[cfg.product_field]));
  if (cfg.kind === "run" && cfg.output) {
    // A run needs what it made; materials are optional (0 = not used) but never the product itself.
    const o = cfg.output;
    const problems: string[] = [];
    const madeId = text(args.data[o.product_field]);
    const made = madeId ? await getRecord(madeId) : null;
    if (!madeId) problems.push(`${label(o.product_field)} is empty: choose what was made`);
    else if (!made) problems.push(`${label(o.product_field)}: that product no longer exists`);
    else if (!isStockedProduct(made)) problems.push(`${made.name} is a ${text(made.data?.product_kind)}, not a product kept in stock`);
    if (!(num(args.data[o.qty_field]) > 0)) problems.push("Quantity made must be more than 0");
    for (const [i, line] of withProduct.entries()) {
      const id = text(line.data?.[cfg.product_field]);
      if (id === madeId) problems.push(`material line ${i + 1}: a product can't be a material of its own run`);
      const material = await getRecord(id);
      if (!material) problems.push(`material line ${i + 1}: that product no longer exists`);
      else if (!isStockedProduct(material)) problems.push(`material line ${i + 1}: ${material.name} is a ${text(material.data?.product_kind)}, not a product kept in stock`);
      const qty = num(line.data?.[cfg.qty_field]);
      if (text(line.data?.[cfg.qty_field]) !== "" && !(qty >= 0)) problems.push(`material line ${i + 1}: Used must be 0 or more`);
    }
    return problems.length ? { code: "STOCK_LINE_INVALID", message: `${problems.slice(0, 5).join("; ")}. Nothing was saved.` } : null;
  }
  if (!withProduct.length) {
    return { code: "NOTHING_TO_POST", message: `Add at least one line with a ${label(cfg.product_field)} before setting Status to ${postingStatus(cfg, { data: args.data })}. Nothing was saved.` };
  }
  const problems: string[] = [];
  for (const [i, line] of lines.entries()) {
    const id = text(line.data?.[cfg.product_field]);
    if (!id) continue;
    const product = await getRecord(id);
    if (!product) problems.push(`line ${i + 1}: that product no longer exists`);
    else if (!isStockedProduct(product)) problems.push(`line ${i + 1}: ${product.name} is a ${text(product.data?.product_kind)}, not a product kept in stock`);
    const qty = num(line.data?.[cfg.qty_field]);
    if (Number.isNaN(qty)) problems.push(`line ${i + 1}: no quantity`);
    else if (cfg.kind === "count" ? qty < 0 : qty <= 0) problems.push(`line ${i + 1}: the quantity must be ${cfg.kind === "count" ? "0 or more" : "more than 0"}`);
  }
  if (problems.length) {
    return { code: "STOCK_LINE_INVALID", message: `${problems.slice(0, 5).join("; ")}. Nothing was saved.` };
  }
  return null;
}

/** A product's stock rules: its Units and Reorder Levels make sense; its stock unit stays once used. */
async function productProblem(args: { data: Record<string, string>; lines?: Line[]; current?: RecordInstance | null }): Promise<Problem | null> {
  const stock = text(args.data.stock_unit) || "each";
  const before = text(args.current?.data?.stock_unit) || "each";
  if (args.current && "stock_unit" in args.data && stock !== before && (await productHasMovements(args.current.id))) {
    return {
      code: "STOCK_UNIT_IN_USE",
      message: `${args.current.name} has stock movements in ${before}, so its Stock unit can't change. Add ${stock} under Units instead. Nothing was saved.`,
    };
  }
  const lines = args.lines ?? args.current?.lines ?? [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const line of lines.filter((l) => text(l.line_group) === UNITS_GROUP)) {
    const unit = text(line.data?.uom_unit);
    const factor = num(line.data?.uom_factor);
    if (!unit) continue;
    if (unit === stock) problems.push(`Units: "${unit}" is the stock unit already`);
    else if (seen.has(unit)) problems.push(`Units: "${unit}" is listed twice`);
    else if (!(factor > 0)) problems.push(`Units: "${unit}" needs what it equals in ${stock}, more than 0`);
    seen.add(unit);
  }
  const places = new Set<string>();
  for (const line of lines.filter((l) => text(l.line_group) === REORDER_GROUP)) {
    const loc = text(line.data?.reorder_location_id);
    if (loc && places.has(loc)) problems.push("Reorder Levels: a Location is listed twice (one level per Location)");
    places.add(loc);
    const level = num(line.data?.reorder_level);
    if (text(line.data?.reorder_level) && !(level >= 0)) problems.push("Reorder Levels: a reorder level must be 0 or more");
  }
  if (problems.length) return { code: "INVALID_STOCK_SETUP", message: `${[...new Set(problems)].join("; ")}. Nothing was saved.` };
  // 1.0.31: the Bill of Materials (production.ts).
  const { bomProblem } = await import("@/lib/stock/production");
  return bomProblem({ id: args.current?.id, name: text(args.data.name) || args.current?.name || "This product", data: args.data, lines });
}

/** A Location with stock on hand keeps Holds stock. */
async function locationStockProblem(args: { data: Record<string, string>; current?: RecordInstance | null }): Promise<Problem | null> {
  if (!args.current || !("holds_stock" in args.data)) return null;
  if (truthy(args.data.holds_stock) || !truthy(args.current.data?.holds_stock)) return null;
  if (!(await locationHasStock(args.current.id))) return null;
  return {
    code: "LOCATION_HAS_STOCK",
    message: `${args.current.name} has stock on hand, so Holds stock stays on. Move the stock elsewhere or count it to zero first. Nothing was saved.`,
  };
}

/** Deleting would break the stock history (409). */
export async function stockDeleteProblem(record: RecordInstance): Promise<Problem | null> {
  const type = record.type_api_name;
  if (stockPostingOf(type) && (await liveMovementCount(record.id)) > 0) {
    return {
      code: "STOCK_POSTED",
      message: `${record.name} has moved stock. Set its Status back first (that takes the movements back out), then delete it.`,
    };
  }
  if (type === "production_product" && (await productHasMovements(record.id))) {
    return { code: "PRODUCT_HAS_STOCK", message: `${record.name} has stock movements, so it is kept. Set its Status to archived instead.` };
  }
  if ((type === "location" || type === "locations") && (await locationHasStock(record.id))) {
    return { code: "LOCATION_HAS_STOCK", message: `${record.name} has stock on hand. Move or count it to zero first.` };
  }
  return null;
}

/**
 * 1.0.31, after the calculations: a production run's cost figures. While it is open they are an
 * estimate at today's averages; once Done they are the posted figures, kept from the stored record
 * (the ledger writes them after it posts: production.ts writeRunCosts). Mutates `data` and `lines`.
 */
export async function runCostsStep(args: {
  typeApiName: string;
  data: Record<string, string>;
  lines?: Line[];
  current?: RecordInstance | null;
}): Promise<void> {
  const cfg = stockPostingOf(args.typeApiName);
  const o = cfg?.kind === "run" ? cfg.output : undefined;
  if (!cfg || !o) return;
  const was = args.current ? isPostedStatus(cfg, postingStatus(cfg, args.current)) : false;
  const now = isPostedStatus(cfg, postingStatus(cfg, { data: args.data, status: args.current?.status ?? "" }));
  const headerFields = [o.materials_cost_field, o.total_cost_field, o.unit_cost_field].filter(Boolean) as string[];
  if (was && now && args.current) {
    for (const f of headerFields) args.data[f] = text(args.current.data?.[f]);
    if (o.line_cost_field && args.lines) {
      const stored = new Map((args.current.lines ?? []).map((l) => [l.id, text(l.data?.[o.line_cost_field!])]));
      for (const line of args.lines) if (line.id && stored.has(line.id)) line.data[o.line_cost_field] = stored.get(line.id) ?? "";
    }
    return;
  }
  const { estimateRunCosts } = await import("@/lib/stock/production");
  const { readCosts } = await import("@/lib/stock/ledger");
  const materialLines = stockLines(
    args.typeApiName,
    cfg,
    args.lines ?? (args.current?.lines ?? []).map((l) => ({ id: l.id, line_group: l.line_group ?? undefined, data: { ...(l.data ?? {}) } as Record<string, string> })),
  ).filter((l) => text(l.data?.[cfg.product_field]));
  const all = await readCosts().catch(() => new Map());
  estimateRunCosts({ cfg, data: args.data, materialLines, extraCosts: o.extra_costs_field ? num(args.data[o.extra_costs_field]) || 0 : 0, costs: all });
}
