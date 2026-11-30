import assert from "node:assert/strict";
import test from "node:test";
import type { LayoutConfig } from "@/lib/catalog/layout-storage";
import { withAdditions } from "./saved-layouts";

const field = (api_name: string, visible = true) => ({ api_name, label: api_name, visible, span: 1 as const });
const layout = (objectApiName: string, layoutType: LayoutConfig["layoutType"], sections: LayoutConfig["sections"]): LayoutConfig => ({ objectApiName, layoutType, sections });
const ids = (config: LayoutConfig) => config.sections.map((s) => `${s.id}: ${s.fields.map((f) => f.api_name).join(" ")}`);

test("a layout saved before 1.0.23 gets a Documents section; a placed field is left alone", () => {
  const contact = layout("contact", "edit", [{ id: "main", label: "Main", columns: 2, fields: [field("name")] }]);
  assert.deepEqual(withAdditions(contact).sections.map((s) => s.id), ["main", "sec-documents"]);
  // Placed with Visible off: the operator took it off the form, and it stays off.
  const event = layout("event", "edit", [{ id: "main", label: "Main", columns: 2, fields: [field("documents", false)] }]);
  assert.equal(withAdditions(event), event);
  // A type without Documents & Photos, and a list layout, get nothing.
  const page = layout("page", "edit", [{ id: "main", label: "Main", columns: 1, fields: [field("name")] }]);
  assert.equal(withAdditions(page), page);
  const list = layout("contact", "list", [{ id: "main", label: "Main", columns: 1, fields: [field("name")] }]);
  assert.equal(withAdditions(list), list);
});

test("a statistics layout saved before 1.0.12 gets every field added since, each in its place, once", () => {
  const old = layout("statistics", "edit", [
    { id: "sec-main", label: "Statistic", columns: 2, fields: [field("name")] },
    { id: "sec-scale", label: "Scale", columns: 2, fields: [field("scale_start"), field("scale_end")] },
    { id: "sec-frequency", label: "Frequency", columns: 2, fields: [field("frequency_type"), field("start_datetime")] },
  ]);
  const next = withAdditions(old);
  assert.deepEqual(ids(next), [
    "sec-main: name",
    "sec-scale: scale_name scale_start scale_end",
    "sec-frequency: frequency_type start_datetime time_zone period_target slot_target",
    "sec-stat-source: source_record_type source_read_from source_record_id source_date_field source_value_field source_filter_field source_filter_value source_filter_field_2 source_filter_value_2",
  ]);
  // The step saves this; a second pass has nothing to add, so the layout is not saved again.
  assert.equal(withAdditions(next), next);
});

test("a 1.0.14 Source section gets Read from after Source record type", () => {
  const saved = layout("statistics", "edit", [
    { id: "sec-scale", label: "Scale", columns: 2, fields: [field("scale_name")] },
    { id: "sec-frequency", label: "Frequency", columns: 2, fields: [field("start_datetime"), field("time_zone"), field("period_target"), field("slot_target")] },
    { id: "sec-stat-source", label: "Source", columns: 2, fields: [field("source_record_type"), field("source_record_id")] },
  ]);
  assert.deepEqual(withAdditions(saved).sections[2].fields.map((f) => f.api_name), ["source_record_type", "source_read_from", "source_record_id"]);
});
