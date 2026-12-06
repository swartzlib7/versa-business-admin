import test from "node:test";
import assert from "node:assert/strict";
import { ADDED_IN_1_0_46, ADDED_IN_1_0_47, RENAMED_IN_1_0_50, withAddedFields, withRenamedFields } from "@/lib/upgrade/saved-layouts";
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

test("1.0.47 step: a saved Transactions layout gets the six fields in their order, after Paid date and after Amount", () => {
  const saved = layout("treasury_transaction", "edit", [["name", "paid_date", "status"], ["amount", "notes"]]);
  assert.deepEqual(names(withAddedFields(saved, ADDED_IN_1_0_47)), ["name,paid_date,payment_reference,period_from,period_to,status", "amount,withhold_pct,withheld,paid_out,notes"]);
  // Neither field it goes after is on the layout: the end of the first section, still in order.
  assert.deepEqual(names(withAddedFields(layout("treasury_transaction", "detail", [["name"], ["notes"]]), ADDED_IN_1_0_47)), ["name,payment_reference,period_from,period_to,withhold_pct,withheld,paid_out", "notes"]);
  const run = layout("production_run", "edit", [["name", "paid_date", "amount"]]);
  assert.equal(withAddedFields(run, ADDED_IN_1_0_47), run, "another type is left alone");
});

test("1.0.46 and 1.0.47 steps: each added field ships on its type with that label, and so does the field it goes after", () => {
  for (const add of [...ADDED_IN_1_0_46, ...ADDED_IN_1_0_47]) {
    const fields = listAllFieldDefinitions(add.object);
    assert.equal(fields.find((x) => x.api_name === add.api_name)?.label, add.label, `${add.object}.${add.api_name}`);
    assert.ok(fields.some((x) => x.api_name === add.after && x.zone_role !== "list"), `${add.object}.${add.after}`);
  }
});

test("1.0.50 step: a saved Statistics layout says \"also equals\" for the second filter's value; a label typed over it stays", () => {
  const field = (api_name: string, label: string) => ({ api_name, label, visible: true, span: 1 });
  const saved: LayoutConfig = { objectApiName: "statistics", layoutType: "edit", sections: [{ id: "s0", label: "Source", columns: 2, fields: [field("source_filter_value", "equals"), field("source_filter_value_2", "equals")] }] };
  const next = withRenamedFields(saved, RENAMED_IN_1_0_50);
  assert.deepEqual(next.sections[0].fields.map((x) => x.label), ["equals", "also equals"]);
  assert.equal(withRenamedFields(next, RENAMED_IN_1_0_50), next, "a second run changes nothing");
  const typed: LayoutConfig = { ...saved, sections: [{ ...saved.sections[0], fields: [field("source_filter_value_2", "is exactly")] }] };
  assert.equal(withRenamedFields(typed, RENAMED_IN_1_0_50), typed);
  const other: LayoutConfig = { ...saved, objectApiName: "print_template" };
  assert.equal(withRenamedFields(other, RENAMED_IN_1_0_50), other, "another type's field of that name is not touched");
  const shippedNow = listAllFieldDefinitions("statistics").find((x) => x.api_name === "source_filter_value_2");
  assert.equal(shippedNow?.label, RENAMED_IN_1_0_50[0].label, "the list names the label the release ships");
});
