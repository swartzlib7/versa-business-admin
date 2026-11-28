import assert from "node:assert/strict";
import test from "node:test";
import { unitsOfProduct } from "./units";

test("a product's units: its stock unit and its Units lines", () => {
  const u = unitsOfProduct({
    data: { stock_unit: "g" },
    lines: [
      { id: "1", record_id: "p", sort_order: 1, line_group: "units", data: { uom_unit: "spool", uom_factor: "1000" } },
      { id: "2", record_id: "p", sort_order: 2, line_group: "units", data: { uom_unit: "kg", uom_factor: "1000" } },
      { id: "3", record_id: "p", sort_order: 3, line_group: "units", data: { uom_unit: "bad", uom_factor: "0" } },
      { id: "4", record_id: "p", sort_order: 4, line_group: "variants", data: { variant_name: "Black" } },
    ],
  });
  assert.equal(u.stock, "g");
  assert.deepEqual([...u.factors], [["g", 1], ["spool", 1000], ["kg", 1000]]);
  assert.equal(unitsOfProduct({ data: {}, lines: [] }).stock, "each");
});
