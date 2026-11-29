/**
 * Units on a line (1.0.29, state_stock.md §7). A Unit field with `unit_of` is tied to a product and
 * a quantity: its choices are the product's stock unit and its Units lines; empty means the stock
 * unit; the quantity in the stock unit (quantity × factor) is written to `stock_qty_field`.
 */
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import { roundQty } from "@/lib/stock/cost";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v).replace(/,/g, ""));
  return text(v) !== "" && Number.isFinite(n) ? n : NaN;
};

export const UNITS_GROUP = "units";
export const REORDER_GROUP = "reorder";

export type ProductUnits = { stock: string; factors: Map<string, number> };

/** A product's stock unit (default each) and what each of its Units equals in it. */
export function unitsOfProduct(product: Pick<RecordInstance, "data" | "lines">): ProductUnits {
  const stock = text(product.data?.stock_unit) || "each";
  const factors = new Map<string, number>([[stock, 1]]);
  for (const line of product.lines ?? []) {
    if (text(line.line_group) !== UNITS_GROUP) continue;
    const unit = text(line.data?.uom_unit);
    const factor = num(line.data?.uom_factor);
    if (unit && unit !== stock && factor > 0) factors.set(unit, factor);
  }
  return { stock, factors };
}

/**
 * 1.0.33: the typed quantity a stock-unit quantity field is worked out from (its Unit field's rule),
 * or null. A line with no stock-unit quantity (saved before the type had units, or with no product)
 * is in the stock unit already, so a total of the stock-unit field reads the typed quantity there.
 */
export function typedQtyFieldFor(
  fields: Array<{ unit_of?: { quantity_field: string; stock_qty_field?: string } | null; active?: boolean }>,
  stockQtyField: string | null | undefined,
): string | null {
  if (!stockQtyField) return null;
  const rule = fields.find((f) => f.active !== false && f.unit_of?.stock_qty_field === stockQtyField)?.unit_of;
  return rule?.quantity_field ?? null;
}

/** "180 g" style: a quantity in a unit, trimmed of needless decimals. */
export function formatQty(n: number): string {
  return String(roundQty(n));
}

// Loaded when needed, so the pure helpers above can be used (and tested) without a database.
async function getRecord(id: string): Promise<RecordInstance | null> {
  const [{ adapter }, { getInstance }] = await Promise.all([import("@/lib/data/adapter"), import("@/lib/fixtures/record-instances")]);
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

type Row = Record<string, string>;

/**
 * Save pipeline step: every Unit field with `unit_of` on the header (`data`) and on the lines its
 * group holds (`lineFields(line)`). Fills empty units, checks them, writes the stock quantity.
 * Returns a problem message, or null.
 */
export async function applyUnitFields(args: {
  fields: FieldDefinition[];
  data: Row;
  lines?: Array<{ line_group?: string; data: Row }>;
  lineFields: (line: { line_group?: string }) => Set<string>;
}): Promise<string | null> {
  const unitFields = args.fields.filter((f) => f.unit_of && f.active !== false);
  if (!unitFields.length) return null;
  const cache = new Map<string, RecordInstance | null>();
  const product = async (id: string) => {
    if (!cache.has(id)) cache.set(id, await getRecord(id));
    return cache.get(id) ?? null;
  };
  const problems: string[] = [];
  const apply = async (f: FieldDefinition, values: Row, where: string) => {
    const rule = f.unit_of!;
    const productId = text(values[rule.product_field]);
    const stockField = rule.stock_qty_field;
    if (!productId) {
      if (stockField) values[stockField] = "";
      return;
    }
    const p = await product(productId);
    if (!p) return; // the lookup check names a missing record
    const units = unitsOfProduct(p);
    const unit = text(values[f.api_name]) || units.stock;
    const factor = units.factors.get(unit);
    if (factor === undefined) {
      problems.push(`${where}"${unit}" is not a unit of ${p.name || "that product"} (its units: ${[...units.factors.keys()].join(", ")})`);
      return;
    }
    values[f.api_name] = unit;
    if (!stockField) return;
    const qty = num(values[rule.quantity_field]);
    values[stockField] = Number.isNaN(qty) ? "" : formatQty(qty * factor);
  };
  for (const f of unitFields.filter((x) => x.zone_role !== "list")) await apply(f, args.data, "");
  const lineUnitFields = unitFields.filter((x) => x.zone_role === "list");
  if (lineUnitFields.length && args.lines) {
    for (let i = 0; i < args.lines.length; i++) {
      const line = args.lines[i];
      const own = args.lineFields(line);
      for (const f of lineUnitFields) if (own.has(f.api_name)) await apply(f, line.data, `line ${i + 1}: `);
    }
  }
  if (!problems.length) return null;
  return `${problems.slice(0, 5).join("; ")}. Add the unit to the product's Units, or leave Unit empty for its stock unit. Nothing was saved.`;
}
