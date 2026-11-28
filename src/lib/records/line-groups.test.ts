import assert from "node:assert/strict";
import test from "node:test";
import { fieldGroup, groupFields, lineGroupKey, mainGroupKey, normaliseLineGroups } from "./line-groups";

const fields = [
  { api_name: "name", zone_role: "header" as const },
  { api_name: "variant_name", zone_role: "list" as const },
  { api_name: "variant_price", zone_role: "list" as const },
  { api_name: "uom_unit", zone_role: "list" as const, line_group: "units" },
  { api_name: "uom_factor", zone_role: "list" as const, line_group: "units" },
];
const declared = [{ key: "units", label: "Units" }];

test("the main group comes from its first field; extra groups from line_group", () => {
  assert.equal(mainGroupKey(fields), "variants");
  assert.equal(mainGroupKey([{ api_name: "line_qty", zone_role: "list" }]), "");
  assert.equal(fieldGroup(fields[3], "variants"), "units");
  assert.deepEqual(groupFields(fields, "variants", "variants").map((f) => f.api_name), ["variant_name", "variant_price"]);
  assert.equal(lineGroupKey({}, "variants"), "variants");
  assert.equal(lineGroupKey({ line_group: "default" }, "variants"), "variants");
});

test("lines are given their group and hold only its fields", () => {
  const ok = normaliseLineGroups({ fields, declared, lines: [{ data: { variant_name: "Black" } }, { line_group: "units", data: { uom_unit: "spool", uom_factor: "1000" } }] });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.lines.map((l) => l.line_group), ["variants", "units"]);
  const wrong = normaliseLineGroups({ fields, declared, lines: [{ data: { uom_unit: "spool" } }] });
  assert.equal(wrong.ok, false);
  const unknown = normaliseLineGroups({ fields, declared, lines: [{ line_group: "nope", data: {} }] });
  assert.equal(unknown.ok, false);
});

test("a type with one table of lines keeps them as sent", () => {
  const lines = [{ data: { line_qty: "1" } }];
  const r = normaliseLineGroups({ fields: [{ api_name: "line_qty", zone_role: "list" }], declared: [], lines });
  assert.equal(r.ok && r.lines, lines);
});
