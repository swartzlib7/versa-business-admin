import assert from "node:assert/strict";
import test from "node:test";
(globalThis as Record<string, unknown>).__versaSampleDataHydrated__ = true;
import { fieldListKey, fieldWithSameLabel, labelKey, labelPlaceChanged, type LabelledField } from "./field-labels";

const header = (api_name: string, label: string, active = true): LabelledField => ({ api_name, label, active, zone_role: "header" });
const line = (api_name: string, label: string, line_group: string | null = null): LabelledField => ({ api_name, label, active: true, zone_role: "list", line_group });

test("case and spacing do not make a new label", () => {
  assert.equal(labelKey("  Plan   Status "), labelKey("plan status"));
  assert.notEqual(labelKey("Plan status"), labelKey("Status"));
});

test("a label another active header field has is found; a hidden field's label is free", () => {
  const fields = [header("name", "Name"), header("status", "Status"), header("old_status", "State", false)];
  assert.equal(fieldWithSameLabel(header("c_status", "status "), fields)?.api_name, "status");
  assert.equal(fieldWithSameLabel(header("c_state", "State"), fields), null);
  assert.equal(fieldWithSameLabel(header("c_plan_status", "Plan status"), fields), null);
});

test("the header and each table of lines are lists of their own", () => {
  const fields = [header("status", "Status"), line("task_status", "Status"), line("unit_name", "Name", "units"), line("task_name", "Name")];
  assert.equal(fieldListKey(fields[1], fields), "lines:tasks");
  assert.equal(fieldListKey(fields[2], fields), "lines:units");
  assert.equal(fieldWithSameLabel(line("task_state", "Status"), fields)?.api_name, "task_status");
  assert.equal(fieldWithSameLabel(line("unit_status", "Status", "units"), fields), null);
  assert.equal(fieldWithSameLabel(line("unit_label", "Name", "units"), fields)?.api_name, "unit_name");
  assert.equal(fieldWithSameLabel(header("c_name", "Name"), fields), null);
});

test("the field itself is not its own match", () => {
  const fields = [header("status", "Status"), header("c_status", "Plan status")];
  assert.equal(fieldWithSameLabel(header("c_status", "Plan status"), fields), null);
});

test("only a change of label or place, or coming back from hidden, counts as a change", () => {
  const fields = [header("status", "Status"), header("c_status", "Status")];
  const now = fields[1];
  assert.equal(labelPlaceChanged(now, { ...now, label: "status" }, fields), false);
  assert.equal(labelPlaceChanged(now, { ...now, zone_role: null }, fields), false, "no place and header are the same list");
  assert.equal(labelPlaceChanged(now, { ...now, label: "Plan status" }, fields), true);
  assert.equal(labelPlaceChanged(now, { ...now, zone_role: "list" }, fields), true);
  assert.equal(labelPlaceChanged({ ...now, active: false }, now, fields), true);
});

test("creating and renaming a field: a taken label is refused, an untouched shared label can still be edited", async () => {
  const { ensureObjectForRecordType, extendFieldDefinition, updateFieldDefinition } = await import("@/lib/fixtures/catalog");
  const T = "treasury_transaction";
  ensureObjectForRecordType({ api_name: T, label: "Transactions" });
  const taken = extendFieldDefinition({ object_api_name: T, api_name: "c_amount_two", label: " amount ", data_type: "currency", zone_role: "header" });
  assert.equal(taken.ok, false);
  if (!taken.ok) {
    assert.equal(taken.code, "LABEL_TAKEN");
    assert.match(taken.message, /Transactions already has a field labelled "Amount" \(amount\)\. .*Give this field another label\./);
  }
  const made = extendFieldDefinition({ object_api_name: T, api_name: "c_amount_two", label: "Second amount", data_type: "currency", zone_role: "header" });
  assert.equal(made.ok, true);
  const renamed = updateFieldDefinition(T, "c_amount_two", { label: "Amount" });
  assert.equal(renamed.ok, false);
  if (!renamed.ok) assert.equal(renamed.code, "LABEL_TAKEN");
  assert.equal(updateFieldDefinition(T, "c_amount_two", { label: "Second amount", is_required: true }).ok, true, "its own label, sent again");
  // A header label is free on the lines, and taken there once a lines field has it.
  const onLines = extendFieldDefinition({ object_api_name: T, api_name: "c_line_amount", label: "Amount", data_type: "currency", zone_role: "list" });
  assert.equal(onLines.ok, true);
  const again = extendFieldDefinition({ object_api_name: T, api_name: "c_line_amount_two", label: "Amount", data_type: "currency", zone_role: "list" });
  assert.equal(again.ok, false);
  if (!again.ok) assert.match(again.message, /in the same table of lines/);
  // Hidden, its label is free; it cannot come back while another field has the label.
  assert.equal(updateFieldDefinition(T, "c_line_amount", { active: false }).ok, true);
  assert.equal(extendFieldDefinition({ object_api_name: T, api_name: "c_line_amount_two", label: "Amount", data_type: "currency", zone_role: "list" }).ok, true);
  const back = updateFieldDefinition(T, "c_line_amount", { active: true });
  assert.equal(back.ok, false);
  if (!back.ok) assert.equal(back.code, "LABEL_TAKEN");
});

test("what ships: no list of a shipped type has two active fields with one label, but the pair named here", async () => {
  const { listAllFieldDefinitionsEverywhere } = await import("@/lib/fixtures/catalog");
  const all = listAllFieldDefinitionsEverywhere().filter((f) => f.is_system && f.active);
  const byType = new Map<string, typeof all>();
  for (const f of all) byType.set(f.object_api_name, [...(byType.get(f.object_api_name) ?? []), f]);
  const shared: string[] = [];
  for (const [type, fields] of byType) {
    for (const f of fields) {
      const other = fieldWithSameLabel(f, fields);
      if (other && other.api_name > f.api_name) shared.push(`${type}: ${f.api_name} and ${other.api_name} ("${f.label}")`);
    }
  }
  // OI-64: the two "equals" of a statistic's two filters, read as a sentence on its form.
  assert.deepEqual(shared, ['statistics: source_filter_value and source_filter_value_2 ("equals")']);
});
