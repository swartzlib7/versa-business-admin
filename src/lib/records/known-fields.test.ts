import assert from "node:assert/strict";
import test from "node:test";
(globalThis as Record<string, unknown>).__versaSampleDataHydrated__ = true;
const load = () => import("./known-fields");

const T = "treasury_transaction";

test("a field the type does not have is refused, with the nearest real one", async () => {
  const { checkKnownFields } = await load();
  const result = checkKnownFields({ object: T, label: "Transactions", data: { amount: "5", amout: "3" } });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.unknown, ["amout"]);
  assert.match(result.message, /Transactions has no field "amout" \(did you mean "amount"\?\)/);
  assert.match(result.message, /Its fields: .*document_kind/);
  assert.match(result.message, /Nothing was saved/);
});

test("system keys, hidden fields and empty unknown values pass; empty unknown values are dropped", async () => {
  const { checkKnownFields } = await load();
  const tx = checkKnownFields({ object: T, label: "Transactions", data: { amount: "5", created_at: "x", last_modified_by: "u", external_id: "", colour: "" } });
  assert.equal(tx.ok, true);
  if (tx.ok) assert.deepEqual(Object.keys(tx.data).sort(), ["amount", "created_at", "external_id", "last_modified_by"]);
  const hidden = checkKnownFields({ object: "statistics", label: "Statistics", data: { status: "active" } });
  assert.equal(hidden.ok, true, "hidden fields are known");
});

test("a key the record already holds passes unchanged and is refused when changed", async () => {
  const { checkKnownFields } = await load();
  const baseline = { name: "Copy", legacy_flag: "on" };
  assert.equal(checkKnownFields({ object: "statistics", label: "Statistics", data: { name: "Copy", legacy_flag: "on" }, baseline }).ok, true);
  const changed = checkKnownFields({ object: "statistics", label: "Statistics", data: { name: "Copy", legacy_flag: "off" }, baseline });
  assert.equal(changed.ok, false);
  assert.equal(checkKnownFields({ object: "statistics", label: "Statistics", data: { legacy_flag: "on" }, baseline: null }).ok, false, "a new record has no stored keys");
});

test("lines are checked by line id", async () => {
  const { checkKnownFields } = await load();
  const baselineLines = [{ id: "l1", data: { line_quantity: "1", legacy_note: "kept" } }];
  const ok = checkKnownFields({
    object: T,
    label: "Transactions",
    data: { amount: "5" },
    lines: [{ id: "l1", data: { line_quantity: "2", legacy_note: "kept" } }, { data: { line_quantity: "3" } }],
    baselineLines,
  });
  assert.equal(ok.ok, true);
  const bad = checkKnownFields({ object: T, label: "Transactions", data: { amount: "5" }, lines: [{ data: { line_qty: "3" } }], baselineLines });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /Transactions lines have no field "line_qty" \(did you mean "line_quantity"\?\)\. Line fields: .*line_unit_price/);
});

test("a field beside data is refused with where to put it; route keys are not", async () => {
  const { recordTopLevelProblem, RECORD_BODY_KEYS, checkOrganizationBody } = await load();
  const problem = recordTopLevelProblem(T, { type_api_name: T, name: "x", amount: "5", data: {} }, RECORD_BODY_KEYS.create);
  assert.match(String(problem), /"amount" is a field of Transactions: send it inside "data"/);
  assert.equal(recordTopLevelProblem(T, { name: "x", status: "draft", data: {}, whatever: 1 }, RECORD_BODY_KEYS.update), null);

  const outside = checkOrganizationBody({ name: "Acme", phone: "555" }, null);
  assert.equal(outside.ok, false);
  if (!outside.ok) assert.equal(outside.code, "FIELD_OUTSIDE_DATA");
  const unknown = checkOrganizationBody({ name: "Acme", data: { phone: "555", fax: "556" } }, null);
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.match(unknown.message, /Organizations has no field "fax"/);
  const fine = checkOrganizationBody({ name: "Acme", data: { phone: "555", is_active: true } }, { legacy: "x" });
  assert.equal(fine.ok, true);
  if (fine.ok) assert.deepEqual(fine.data, { phone: "555", is_active: true }, "values keep their own type");
});

test("a retired field keeps the value a record holds and refuses a new one, saying what to do instead (1.0.35)", async () => {
  const { checkKnownFields } = await load();
  const { applyCatalogOverlay, resetCatalog, listSeedFieldDefinitions } = await import("@/lib/fixtures/catalog");
  // No shipped field is retired since 1.0.39 removed the last one, so the rule is tried on a line
  // field and a header field that say they are retired.
  const line = listSeedFieldDefinitions().find((f) => f.object_api_name === "production_shipment" && f.api_name === "line_description")!;
  const header = listSeedFieldDefinitions().find((f) => f.object_api_name === "production_shipment" && f.api_name === "carrier")!;
  resetCatalog();
  applyCatalogOverlay({
    fields: [
      { ...line, id: "x-old-unit", api_name: "c_old_unit", label: "Old unit", is_system: false, active: false, retired: { in: "1.0.32", use: "Use line_uom." } },
      { ...header, id: "x-old-route", api_name: "c_old_route", label: "Old route", is_system: false, active: false, retired: { in: "1.0.32", use: "Use Carrier.", written_by: "an import" } },
    ],
    valueSets: [],
    valueSetItems: [],
  });
  try {
    // Nothing uses it: a new value on a line is refused.
    const fresh = checkKnownFields({ object: "production_shipment", label: "Shipments", data: {}, lines: [{ data: { line_qty_shipped: "2", c_old_unit: "box" } }] });
    assert.equal(fresh.ok, false);
    if (!fresh.ok) {
      assert.equal(fresh.code, "RETIRED_FIELD");
      assert.match(fresh.message, /"c_old_unit" \(Old unit\) was retired in 1\.0\.32 and no longer does anything\. Use line_uom\./);
    }
    // The value an old line already holds comes back with the form: it passes.
    const same = checkKnownFields({ object: "production_shipment", label: "Shipments", data: {}, lines: [{ id: "l1", data: { line_qty_shipped: "2", c_old_unit: "box" } }], baselineLines: [{ id: "l1", data: { c_old_unit: "box" } }] });
    assert.equal(same.ok, true);
    // A different value is a new value.
    const changed = checkKnownFields({ object: "production_shipment", label: "Shipments", data: {}, lines: [{ id: "l1", data: { c_old_unit: "crate" } }], baselineLines: [{ id: "l1", data: { c_old_unit: "box" } }] });
    assert.equal(changed.ok, false);
    // 1.0.36: a retired field that code still writes is accepted until that code is gone.
    const written = checkKnownFields({ object: "production_shipment", label: "Shipments", data: { c_old_route: "north" }, baseline: { c_old_route: "south" } });
    assert.equal(written.ok, true);
  } finally {
    resetCatalog();
  }
});

test("what 1.0.39 removed is unknown, and the message says what to use (the retired guidance is kept)", async () => {
  const { checkKnownFields } = await load();
  const schedule = checkKnownFields({ object: "schedule", label: "Schedules", data: { name: "Nightly", integration_id: "int-1" } });
  assert.equal(schedule.ok, false);
  if (!schedule.ok) {
    assert.deepEqual(schedule.unknown, ["integration_id"]);
    assert.match(schedule.message, /"integration_id" \(Integration\) was removed in 1\.0\.39/);
    assert.match(schedule.message, /"kind": "schedule_integration"/);
  }
  const option = checkKnownFields({ object: "driver_pairing", label: "Elements", data: { render_option: "gantt" } });
  assert.equal(option.ok, false);
  if (!option.ok) assert.match(option.message, /"render_option" \(Render Option\) was removed in 1\.0\.39.*Render output of each Cell/);
  const gone = checkKnownFields({ object: "driver_pairing", label: "Elements", data: { record_mode: "single" } });
  assert.equal(gone.ok, false);
  if (!gone.ok) assert.match(gone.message, /"record_mode" \(Record mode\) was removed in 1\.0\.38/);
  const unit = checkKnownFields({ object: "production_shipment", label: "Shipments", data: {}, lines: [{ data: { line_qty_shipped: "2", line_unit: "box" } }] });
  assert.equal(unit.ok, false);
  if (!unit.ok) assert.match(unit.message, /"line_unit" \(Unit\) was removed in 1\.0\.39.*line_uom/);
  for (const [object, label, field] of [["page", "Pages", "slot"], ["statistics", "Statistics", "unit"], ["executive_project", "Projects", "owner"], ["render_driver", "Rendering Drivers", "bind_shape"]]) {
    const result = checkKnownFields({ object, label, data: { [field]: "x" } });
    assert.equal(result.ok, false, `${object}.${field}`);
    if (!result.ok) assert.match(result.message, /was removed in 1\.0\.39/);
  }
});

test("a removed User field is refused by the Users API check, at the top level or inside data (1.0.39)", async () => {
  const { removedUserFieldProblem } = await import("@/lib/catalog/removed");
  assert.equal(removedUserFieldProblem({ name: "Ann", email: "ann@example.com", data: { job_title: "Clerk" } }), null);
  assert.match(removedUserFieldProblem({ name: "Ann", bio: "Hello" }) ?? "", /Users has no field "bio".*removed in 1\.0\.39/);
  assert.match(removedUserFieldProblem({ data: { department: "Sales" } }) ?? "", /"department" \(Department \(text\)\) was removed in 1\.0\.39/);
  assert.match(removedUserFieldProblem({ department_id: "d1" }) ?? "", /department_id/);
});

test("a field a release removed is unknown, and the message says it was removed and what to use (1.0.36)", async () => {
  const { checkKnownFields } = await load();
  const result = checkKnownFields({ object: "executive_policy", label: "Policies", data: { name: "Leave", summary: "Short" } });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.unknown, ["summary"]);
  assert.match(result.message, /"summary" \(Summary\) was removed in 1\.0\.36\./);
  // What a record still holds (before the clean-up step has run) is left alone.
  const held = checkKnownFields({ object: "executive_policy", label: "Policies", data: { name: "Leave", summary: "Short" }, baseline: { summary: "Short" } });
  assert.equal(held.ok, true);
});
