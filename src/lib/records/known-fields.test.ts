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
  const hidden = checkKnownFields({ object: "statistics", label: "Statistics", data: { unit: "km", status: "active" } });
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
  const fresh = checkKnownFields({ object: "schedule", label: "Schedules", data: { name: "Nightly", integration_id: "int-1" } });
  assert.equal(fresh.ok, false);
  if (fresh.ok) return;
  assert.equal(fresh.code, "RETIRED_FIELD");
  assert.deepEqual(fresh.unknown, ["integration_id"]);
  assert.match(fresh.message, /"integration_id" \(Integration\) was retired in 1\.0\.35 and no longer does anything\./);
  assert.match(fresh.message, /"kind": "schedule_integration"/);
  // The value the record already holds comes back unchanged with every save from a form: it passes.
  const same = checkKnownFields({ object: "schedule", label: "Schedules", data: { name: "Nightly", integration_id: "int-1", location_id: "" }, baseline: { integration_id: "int-1" } });
  assert.equal(same.ok, true);
  // A different value is a new value.
  const changed = checkKnownFields({ object: "schedule", label: "Schedules", data: { location_id: "loc-2" }, baseline: { location_id: "loc-1" } });
  assert.equal(changed.ok, false);
  if (!changed.ok) assert.match(changed.message, /schedule_location/);
});

test("a retired field that code still writes is accepted; one nothing uses is refused on lines too (1.0.36)", async () => {
  const { checkKnownFields } = await load();
  // A Page's Slot is retired but the sample pack still writes it.
  const page = checkKnownFields({ object: "page", label: "Pages", data: { slot: "facets" }, baseline: { slot: "welcome" } });
  assert.equal(page.ok, true);
  // 1.0.38: an Element's Render Option is retired and nothing uses it; its removed fields are named as removed.
  const option = checkKnownFields({ object: "driver_pairing", label: "Elements", data: { render_option: "gantt" } });
  assert.equal(option.ok, false);
  if (!option.ok) assert.equal(option.code, "RETIRED_FIELD");
  const gone = checkKnownFields({ object: "driver_pairing", label: "Elements", data: { record_mode: "single" } });
  assert.equal(gone.ok, false);
  if (!gone.ok) assert.match(gone.message, /"record_mode" \(Record mode\) was removed in 1\.0\.38/);
  // A shipment line's old Unit: nothing uses it. A new value on a line is refused.
  const fresh = checkKnownFields({ object: "production_shipment", label: "Shipments", data: {}, lines: [{ data: { line_qty_shipped: "2", line_unit: "box" } }] });
  assert.equal(fresh.ok, false);
  if (!fresh.ok) {
    assert.equal(fresh.code, "RETIRED_FIELD");
    assert.match(fresh.message, /"line_unit" \(Unit\) was retired in 1\.0\.32/);
    assert.match(fresh.message, /line_uom/);
  }
  // The value an old line already holds comes back with the form: it passes.
  const same = checkKnownFields({ object: "production_shipment", label: "Shipments", data: {}, lines: [{ id: "l1", data: { line_qty_shipped: "2", line_unit: "box" } }], baselineLines: [{ id: "l1", data: { line_unit: "box" } }] });
  assert.equal(same.ok, true);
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
