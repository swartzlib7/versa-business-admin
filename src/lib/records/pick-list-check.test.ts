import test from "node:test";
import assert from "node:assert/strict";
import { pickListProblem, type PickValue } from "@/lib/records/pick-list-check";

const lists: Record<string, PickValue[]> = {
  kind: [{ api_value: "bill", label: "Bill" }, { api_value: "invoice", label: "Invoice" }, { api_value: "quote", label: "Quote" }],
  state: [{ api_value: "draft", label: "Draft" }, { api_value: "shipped", label: "Shipped" }],
  unit: [{ api_value: "h", label: "h" }, { api_value: "day", label: "day" }],
  tags: [{ api_value: "red", label: "Red" }, { api_value: "blue", label: "Blue" }],
};
const fields = [
  { api_name: "kind", label: "Document kind", data_type: "picklist", value_set_api_name: "kind" },
  { api_name: "status", label: "Status", data_type: "picklist", value_set_api_name: "state" },
  { api_name: "free", label: "Free", data_type: "picklist", value_set_api_name: null },
  { api_name: "gone", label: "Gone", data_type: "picklist", value_set_api_name: "no_such_list" },
  { api_name: "tags", label: "Tags", data_type: "multipicklist", value_set_api_name: "tags" },
  { api_name: "note", label: "Note", data_type: "text" },
  { api_name: "line_unit", label: "Unit", data_type: "picklist", value_set_api_name: "unit", zone_role: "list" as const },
];
const valuesOf = (name: string) => lists[name] ?? null;
const check = (data: Record<string, string>, more: Partial<Parameters<typeof pickListProblem>[0]> = {}) => pickListProblem({ fields, data, valuesOf, ...more });

test("1.0.49: a value of the list is accepted, a text the list does not have is refused", () => {
  assert.equal(check({ kind: "bill", status: "draft", note: "anything" }), null);
  assert.equal(check({ kind: "" }), null, "empty is not a value");
  const problem = check({ kind: "banana" });
  assert.match(problem ?? "", /^Document kind: "banana" is not a value of this pick list\. Its values: bill, invoice, quote\. Nothing was saved\.$/);
  assert.match(check({ status: "active" }) ?? "", /^Status: "active" is not a value of this pick list\. Its values: draft, shipped\./);
});

test("1.0.49: a label sent in place of the developer value is refused, and the message says what to send", () => {
  assert.match(check({ kind: "Bill" }) ?? "", /Send "bill" \(the developer value of "Bill"\)\./);
});

test("1.0.49: only a new or changed value is checked; a field with no list, or a list that is gone, is left alone", () => {
  assert.equal(check({ kind: "banana" }, { baseline: { kind: "banana" } }), null, "the record already holds it");
  assert.match(check({ kind: "cherry" }, { baseline: { kind: "banana" } }) ?? "", /"cherry"/);
  assert.equal(check({ free: "whatever", gone: "whatever" }), null);
});

test("1.0.49: lines are checked by their own stored values, and the message names the line", () => {
  assert.equal(check({}, { lines: [{ data: { line_unit: "h" } }, { data: { line_unit: "day" } }] }), null);
  assert.match(check({}, { lines: [{ data: { line_unit: "h" } }, { data: { line_unit: "week" } }] }) ?? "", /^Unit \(line 2\): "week" is not a value/);
  assert.equal(check({}, { lines: [{ id: "l1", data: { line_unit: "week" } }], baselineLines: [{ id: "l1", data: { line_unit: "week" } }] }), null);
  assert.match(check({}, { lines: [{ data: { line_unit: "week" } }], baselineLines: [{ id: "l1", data: { line_unit: "week" } }] }) ?? "", /line 1/, "a new line is checked");
});

test("1.0.49: a value with several entries is checked entry by entry", () => {
  assert.equal(check({ tags: '["red","blue"]' }), null);
  assert.equal(check({ tags: "red, blue" }), null);
  assert.match(check({ tags: '["red","green"]' }) ?? "", /^Tags: "green" is not a value/);
  assert.equal(check({ tags: '["red","green"]' }, { baseline: { tags: '["green"]' } }), null, "an entry the record already held stays");
});

test("1.0.49: Status also takes the record statuses, on a type whose own list is a process", () => {
  const alsoAccepted = { status: ["active", "archived"] };
  assert.equal(check({ status: "active" }, { alsoAccepted }), null);
  assert.equal(check({ status: "archived" }, { alsoAccepted }), null);
  assert.match(check({ status: "inactive" }, { alsoAccepted }) ?? "", /^Status: "inactive" is not a value/);
  assert.match(check({ kind: "active" }, { alsoAccepted }) ?? "", /^Document kind: "active"/, "only for the field named");
});
