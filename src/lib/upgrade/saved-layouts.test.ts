import test from "node:test";
import assert from "node:assert/strict";
import { ADDED_IN_1_0_46, withAddedFields } from "@/lib/upgrade/saved-layouts";
import { listAllFieldDefinitions } from "@/lib/fixtures/catalog";
import type { LayoutConfig } from "@/lib/catalog/layout-storage";

const f = (api_name: string, visible = true) => ({ api_name, label: api_name, visible, span: 1 });
const layout = (objectApiName: string, layoutType: LayoutConfig["layoutType"], sections: string[][]): LayoutConfig => ({
  objectApiName,
  layoutType,
  sections: sections.map((fields, i) => ({ id: `s${i}`, label: `S${i}`, columns: 2, fields: fields.map((x) => f(x)) })),
});
const names = (config: LayoutConfig) => config.sections.map((s) => s.fields.map((x) => x.api_name).join(","));

test("1.0.46 step: a saved layout gets the field its type was given, right after the field it belongs with", () => {
  const run = withAddedFields(layout("production_run", "edit", [["name", "status"], ["location_id", "started_date"]]), ADDED_IN_1_0_46);
  assert.deepEqual(names(run), ["name,status", "location_id,project_id,started_date"]);
  assert.deepEqual(run.sections[1].fields[1], { api_name: "project_id", label: "Project", visible: true, span: 1 });
  const bill = withAddedFields(layout("treasury_transaction", "detail", [["name", "project_id"], ["notes"]]), ADDED_IN_1_0_46);
  assert.deepEqual(names(bill), ["name,project_id,shipment_id", "notes"]);
  // The layout does not hold the field it goes after: the end of the first section.
  assert.deepEqual(names(withAddedFields(layout("treasury_transaction", "edit", [["name"], ["notes"]]), ADDED_IN_1_0_46)), ["name,shipment_id", "notes"]);
});

test("1.0.46 step: a placed field, a list layout and another type's layout are left as they are", () => {
  const placed = layout("production_run", "edit", [["name", "location_id"], ["project_id"]]);
  assert.equal(withAddedFields(placed, ADDED_IN_1_0_46), placed);
  const hidden: LayoutConfig = { ...layout("treasury_transaction", "edit", [["name", "project_id"]]), sections: [{ id: "s0", label: "S0", columns: 2, fields: [f("project_id"), f("shipment_id", false)] }] };
  assert.equal(withAddedFields(hidden, ADDED_IN_1_0_46), hidden, "placed with Visible off: the operator's choice");
  const list = layout("production_run", "list", [["name", "location_id"]]);
  assert.equal(withAddedFields(list, ADDED_IN_1_0_46), list);
  const other = layout("location", "edit", [["name", "project_id", "location_id"]]);
  assert.equal(withAddedFields(other, ADDED_IN_1_0_46), other);
  const twice = withAddedFields(layout("production_run", "edit", [["location_id"]]), ADDED_IN_1_0_46);
  assert.equal(withAddedFields(twice, ADDED_IN_1_0_46), twice, "a second run adds nothing");
});

test("1.0.46 step: each added field ships on its type with that label, and so does the field it goes after", () => {
  for (const add of ADDED_IN_1_0_46) {
    const fields = listAllFieldDefinitions(add.object);
    assert.equal(fields.find((x) => x.api_name === add.api_name)?.label, add.label, `${add.object}.${add.api_name}`);
    assert.ok(fields.some((x) => x.api_name === add.after && x.zone_role !== "list"), `${add.object}.${add.after}`);
  }
});
