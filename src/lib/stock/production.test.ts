import test from "node:test";
import assert from "node:assert/strict";
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import type { StockPosting } from "@/lib/fixtures/record-types";
import { bomOf, bomProblem, estimateRunCosts, prefillRunLines, usedIn } from "./production";

const product = (id: string, name: string, data: Record<string, string>, lines: Array<{ line_group: string; data: Record<string, string> }> = []): RecordInstance =>
  ({ id, name, type_api_name: "production_product", parent_kind: "faculty", parent_api_name: "production", status: "active", data, lines: lines.map((l, i) => ({ id: `${id}-${i}`, record_id: id, sort_order: i, ...l })) }) as unknown as RecordInstance;

const filament = product("fil", "Filament", { stock_unit: "g" }, [{ line_group: "units", data: { uom_unit: "kg", uom_factor: "1000" } }]);
const part = product("part", "Part", { is_made: "true" }, [{ line_group: "materials", data: { bom_product_id: "fil", bom_qty: "0.18", bom_unit: "kg", bom_stock_qty: "180" } }]);
const boot = product("boot", "Boot", { is_made: "true" }, [
  { line_group: "materials", data: { bom_product_id: "part", bom_qty: "2", bom_stock_qty: "2" } },
  { line_group: "materials", data: { bom_product_id: "buckle", bom_qty: "4", bom_stock_qty: "4" } },
]);
const buckle = product("buckle", "Buckle", {});
const all = new Map([filament, part, boot, buckle].map((p) => [p.id, p]));
const get = async (id: string) => all.get(id) ?? null;

test("a bill: each material with its quantity for one, in the material's stock unit", () => {
  assert.deepEqual(bomOf(part), [{ product_id: "fil", qty: 0.18, unit: "kg", stock_qty: 180, notes: "" }]);
  assert.deepEqual(usedIn("part", [filament, part, boot]).map((u) => u.product), ["Boot"]);
});

test("a bill needs Made here, each material once, and never leads back to its product", async () => {
  const line = (id: string, qty = "1") => ({ line_group: "materials", data: { bom_product_id: id, bom_qty: qty } });
  assert.equal((await bomProblem({ id: "x", name: "X", data: {}, lines: [line("fil")], get }))?.code, "INVALID_STOCK_SETUP");
  assert.equal((await bomProblem({ id: "x", name: "X", data: { is_made: "true" }, lines: [line("fil"), line("fil")], get }))?.code, "INVALID_STOCK_SETUP");
  assert.equal((await bomProblem({ id: "part", name: "Part", data: { is_made: "true" }, lines: [line("part")], get }))?.code, "BOM_LOOP");
  // Part → Boot → Part
  const loop = await bomProblem({ id: "part", name: "Part", data: { is_made: "true" }, lines: [line("fil"), line("boot")], get });
  assert.equal(loop?.code, "BOM_LOOP");
  assert.match(loop?.message ?? "", /Part → Boot → Part/);
  assert.equal(await bomProblem({ id: "boot", name: "Boot", data: { is_made: "true" }, lines: [line("part", "2"), line("buckle", "4")], get }), null);
});

const cfg: StockPosting = {
  kind: "run", status_field: "status", post_values: ["done"], location_field: "location_id", product_field: "material_product_id", qty_field: "material_stock_qty",
  output: { product_field: "product_id", qty_field: "quantity_stock", extra_costs_field: "extra_costs", materials_cost_field: "materials_cost", total_cost_field: "total_cost", unit_cost_field: "unit_cost", line_cost_field: "material_cost", line_planned_field: "material_planned_qty", line_used_field: "material_used_qty", line_unit_field: "material_unit" },
};
const fields = [{ api_name: "unit", unit_of: { product_field: "product_id", quantity_field: "quantity_made", stock_qty_field: "quantity_stock" } }] as unknown as FieldDefinition[];

test("a new run's materials come from the bill, scaled by the quantity made", async () => {
  const lines = await prefillRunLines({ cfg, fields, mainGroup: "materials", data: { product_id: "boot", quantity_made: "5" }, posted: false, get });
  assert.deepEqual(lines?.map((l) => [l.data.material_product_id, l.data.material_planned_qty, l.data.material_used_qty, l.data.material_unit]), [["part", "10", "10", "each"], ["buckle", "20", "20", "each"]]);
  const kg = await prefillRunLines({ cfg, fields, mainGroup: "materials", data: { product_id: "part", quantity_made: "10" }, posted: false, get });
  assert.deepEqual(kg?.[0].data, { material_product_id: "fil", material_planned_qty: "1.8", material_used_qty: "1.8", material_unit: "kg" });
});

test("a quantity change moves Planned; a Used staff changed stays; other lines and tables are kept", async () => {
  const current = { id: "run", data: { product_id: "boot", quantity_stock: "5" }, lines: [
    { id: "a", line_group: "materials", data: { material_product_id: "part", material_planned_qty: "10", material_used_qty: "12", material_unit: "each" } },
    { id: "b", line_group: "materials", data: { material_product_id: "buckle", material_planned_qty: "20", material_used_qty: "20", material_unit: "each" } },
    { id: "c", line_group: "materials", data: { material_product_id: "fil", material_used_qty: "5", material_unit: "g" } },
    { id: "d", line_group: "costs", data: { cost_description: "Labour" } },
  ] } as unknown as RecordInstance;
  const lines = await prefillRunLines({ cfg, fields, mainGroup: "materials", data: { product_id: "boot", quantity_made: "6" }, current, posted: false, get });
  assert.deepEqual(lines?.map((l) => [l.id, l.data.material_planned_qty ?? null, l.data.material_used_qty ?? null]), [["a", "12", "12"], ["b", "24", "24"], ["c", "", "5"], ["d", null, null]]);
  // Unchanged product and quantity: nothing is refilled, and a Planned sent by hand is replaced by the stored one.
  const sent = [{ id: "a", line_group: "materials", data: { material_product_id: "part", material_planned_qty: "99", material_used_qty: "12" } }];
  const same = await prefillRunLines({ cfg, fields, mainGroup: "materials", data: { product_id: "boot", quantity_made: "5" }, lines: sent, current, posted: false, get });
  assert.equal(same?.[0].data.material_planned_qty, "10");
  // Done: never refilled.
  assert.equal(await prefillRunLines({ cfg, fields, mainGroup: "materials", data: { product_id: "boot", quantity_made: "9" }, current, posted: true, get }), undefined);
});

test("the open run's figures: materials at today's averages plus extra costs, over the quantity made", () => {
  const data: Record<string, string> = { quantity_stock: "10" };
  const materialLines = [{ data: { material_product_id: "fil", material_stock_qty: "1900" } as Record<string, string> }, { data: { material_product_id: "buckle", material_stock_qty: "2" } as Record<string, string> }];
  estimateRunCosts({ cfg, data, materialLines, extraCosts: 10, costs: new Map([["fil", { avg_cost: 0.025, has_cost: true }]]) });
  assert.deepEqual([data.materials_cost, data.total_cost, data.unit_cost], ["47.5", "57.5", "5.75"]);
  assert.deepEqual(materialLines.map((l) => l.data.material_cost), ["47.5", ""]);
});
