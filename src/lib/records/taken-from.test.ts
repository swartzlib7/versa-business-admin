import test from "node:test";
import assert from "node:assert/strict";
import { applyTakenFrom, canTakeFromLookup, cleanTakenFrom, takenValue } from "@/lib/records/taken-from";
import { listAllFieldDefinitions } from "@/lib/fixtures/catalog";
import { applyRowCalculations, fieldsForPlacement } from "@/lib/records/calculated-fields";

test("1.0.47: a rule is kept trimmed, and is nothing without a lookup and a field", () => {
  assert.deepEqual(cleanTakenFrom({ lookup_field: " payee ", field: " pct " }), { lookup_field: "payee", field: "pct" });
  assert.deepEqual(cleanTakenFrom({ lookup_field: "payee", field: "pct", when: { field: "kind", value: " bill " } }), { lookup_field: "payee", field: "pct", when: { field: "kind", value: "bill" } });
  assert.equal(cleanTakenFrom({ lookup_field: "payee" }), null);
  assert.equal(cleanTakenFrom(null), null);
  assert.deepEqual(cleanTakenFrom({ lookup_field: "payee", field: "pct", when: { value: "x" } }), { lookup_field: "payee", field: "pct" });
});

test("1.0.47: the value is taken on a new row, when a linked record is picked, and when the field is cleared", () => {
  assert.equal(takenValue({ stored: "", before: null, source: "10", previousSource: null }), "10", "a new row");
  assert.equal(takenValue({ stored: "7", before: null, source: "10", previousSource: null }), "7", "typed on a new row: stays");
  assert.equal(takenValue({ stored: "10", before: "10", source: "15", previousSource: null }), "10", "the linked record changed later: the record keeps what it was written with");
  assert.equal(takenValue({ stored: "", before: "", source: "10", previousSource: null }), "", "an existing row left empty, as it was: not changed");
  assert.equal(takenValue({ stored: "", before: "10", source: "15", previousSource: null }), "15", "cleared: takes the value again");
  assert.equal(takenValue({ stored: "", before: "", source: "10", previousSource: "" }), "10", "a linked record picked on a row that had none");
  assert.equal(takenValue({ stored: "10.0", before: "10", source: "15", previousSource: "10" }), "15", "another record picked, value untouched: follows");
  assert.equal(takenValue({ stored: "7", before: "7", source: "15", previousSource: "10" }), "7", "another record picked, value typed: stays");
  assert.equal(takenValue({ stored: "10", before: "10", source: "", previousSource: "10" }), "", "the new record has none");
  assert.equal(takenValue({ stored: "", before: null, source: "", previousSource: null }), "");
});

const fields = [
  { api_name: "kind" },
  { api_name: "payee", lookup_object_api_name: "organization" },
  { api_name: "pct", taken_from: { lookup_field: "payee", field: "withhold_pct", when: { field: "kind", value: "bill" } } },
  { api_name: "line_item", zone_role: "list" as const, lookup_object_api_name: "thing" },
  { api_name: "line_rate", zone_role: "list" as const, taken_from: { lookup_field: "line_item", field: "rate" } },
];
const orgs: Record<string, Record<string, unknown>> = {
  a: { id: "a", name: "A", data: { withhold_pct: "10" } },
  b: { id: "b", name: "B", data: { withhold_pct: "24" } },
  none: { id: "none", name: "None", data: {} },
  t1: { id: "t1", name: "T1", data: { rate: "5" } },
};
let asked: string[] = [];
const targetOf = async (_f: { api_name: string }, id: string) => {
  asked.push(id);
  return orgs[id] ?? null;
};

test("1.0.47: the save step fills the header and the lines, asks for each record once, and heeds the condition", async () => {
  asked = [];
  const data = { kind: "bill", payee: "a", pct: "" };
  const lines = [{ data: { line_item: "t1", line_rate: "" } }, { data: { line_item: "t1", line_rate: "9" } }, { data: { line_item: "", line_rate: "" } }];
  await applyTakenFrom({ fields, data, lines, targetOf });
  assert.equal(data.pct, "10");
  assert.deepEqual(lines.map((l) => l.data.line_rate), ["5", "9", ""]);
  assert.deepEqual(asked.sort(), ["a", "t1"]);

  const invoice = { kind: "invoice", payee: "a", pct: "" };
  await applyTakenFrom({ fields, data: invoice, targetOf });
  assert.equal(invoice.pct, "", "not a bill: left alone");

  const moved = { kind: "bill", payee: "b", pct: "10" };
  await applyTakenFrom({ fields, data: moved, before: { kind: "bill", payee: "a", pct: "10" }, targetOf });
  assert.equal(moved.pct, "24", "another payee, the percentage untouched");
  const typed = { kind: "bill", payee: "b", pct: "12" };
  await applyTakenFrom({ fields, data: typed, before: { kind: "bill", payee: "a", pct: "12" }, targetOf });
  assert.equal(typed.pct, "12");
  const old = { kind: "bill", payee: "a", pct: "", note: "paid" };
  await applyTakenFrom({ fields, data: old, before: { kind: "bill", payee: "a", pct: "" }, targetOf });
  assert.equal(old.pct, "", "a bill written before its payee had a percentage, saved again: not changed");
  const cleared = { kind: "bill", payee: "a", pct: "" };
  await applyTakenFrom({ fields, data: cleared, before: { kind: "bill", payee: "a", pct: "7" }, targetOf });
  assert.equal(cleared.pct, "10", "cleared: taken again");
  const first = { kind: "bill", payee: "a", pct: "" };
  await applyTakenFrom({ fields, data: first, before: { kind: "bill", payee: "", pct: "" }, targetOf });
  assert.equal(first.pct, "10", "a payee picked on a bill that had none");
  const became = { kind: "bill", payee: "a", pct: "" };
  await applyTakenFrom({ fields, data: became, before: { kind: "transaction", payee: "a", pct: "" }, targetOf });
  assert.equal(became.pct, "10", "the record became a bill");
  const linesNow = [{ id: "l1", data: { line_item: "t1", line_rate: "" } }, { data: { line_item: "t1", line_rate: "" } }];
  await applyTakenFrom({ fields, data: { kind: "bill", payee: "", pct: "" }, lines: linesNow, linesBefore: new Map([["l1", { line_item: "t1", line_rate: "" }]]), targetOf });
  assert.deepEqual(linesNow.map((l) => l.data.line_rate), ["", "5"], "a line that exists is left; a new line takes the value");
  const gone = { kind: "bill", payee: "missing", pct: "" };
  await applyTakenFrom({ fields, data: gone, targetOf });
  assert.equal(gone.pct, "", "the linked record is gone: nothing to take");
});

test("1.0.47: what ships: a bill's Withhold % comes from its Counterparty, Withheld follows it, Paid out is the rest", () => {
  const tx = listAllFieldDefinitions("treasury_transaction");
  assert.deepEqual(tx.find((f) => f.api_name === "withhold_pct")?.taken_from, { lookup_field: "counterparty_organization_id", field: "withhold_pct", when: { field: "document_kind", value: "bill" } });
  assert.equal(listAllFieldDefinitions("organization").find((f) => f.api_name === "withhold_pct")?.data_type, "number");
  const header = fieldsForPlacement(tx, "header");
  const calc = (row: Record<string, string>, before: Record<string, string> | null = null) => applyRowCalculations(header, row, before);
  const bill = calc({ subtotal: "400", tax_total: "", amount: "", withhold_pct: "10", withheld: "" });
  assert.equal(bill.amount, "400");
  assert.equal(bill.withheld, "40");
  assert.equal(bill.paid_out, "360");
  const none = calc({ subtotal: "400", amount: "", withhold_pct: "", withheld: "" });
  assert.equal(none.withheld, "", "no percentage: nothing withheld, and the field stays empty");
  assert.equal(none.paid_out, "", "nothing withheld: Paid out stays empty");
  const typed = calc({ subtotal: "400", amount: "400", withhold_pct: "10", withheld: "25" }, { subtotal: "400", amount: "400", withhold_pct: "10", withheld: "40" });
  assert.equal(typed.withheld, "25", "a typed amount stays");
  assert.equal(typed.paid_out, "375");
  const zero = calc({ subtotal: "400", amount: "400", withhold_pct: "0", withheld: "" });
  assert.equal(zero.withheld, "");
});

test("a field can be taken only from a lookup that points at a record or an organization", () => {
  assert.equal(canTakeFromLookup({ data_type: "lookup", lookup_object_api_name: "organization" }), true);
  assert.equal(canTakeFromLookup({ data_type: "lookup", lookup_object_api_name: "executive_project" }), true);
  assert.equal(canTakeFromLookup({ data_type: "lookup", lookup_object_api_name: "user" }), false);
  assert.equal(canTakeFromLookup({ data_type: "lookup", lookup_object_api_name: "record_type" }), false);
  assert.equal(canTakeFromLookup({ data_type: "text", lookup_object_api_name: "organization" }), false);
  assert.equal(canTakeFromLookup({ data_type: "lookup", lookup_object_api_name: null }), false);
});
