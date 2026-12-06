import test from "node:test";
import assert from "node:assert/strict";
import { labelAlert, sameLabelPairs } from "@/lib/alerts/label-alerts";

const f = (object_api_name: string, api_name: string, label: string, extra: Record<string, unknown> = {}) => ({ object_api_name, api_name, label, ...extra });
const shipped = (field: { api_name: string }) => !field.api_name.startsWith("c_");
const label = (object: string) => (object === "organization" ? "Organizations" : "Transactions");

test("1.0.50: a release's field and the install's own with one label in one list are a pair", () => {
  const fields = [
    f("organization", "pay_rate", "Rate"),
    f("organization", "c_rate", "rate "),
    f("organization", "c_region", "Region"),
    f("treasury_transaction", "amount", "Amount", { zone_role: "header" }),
    f("treasury_transaction", "c_amount", "Amount", { zone_role: "list" }),
    f("treasury_transaction", "c_old", "Amount", { zone_role: "header", active: false }),
  ];
  const pairs = sameLabelPairs(fields, shipped, label);
  assert.deepEqual(pairs, [{ object: "organization", object_label: "Organizations", label: "Rate", shipped: "pay_rate", own: "c_rate" }], "another list, and a hidden field, are no pair");
  const [alert] = labelAlert(pairs);
  assert.equal(alert.key, "same-label");
  assert.equal(alert.text, 'Organizations has two fields labelled "Rate": one that came with a release (pay_rate) and one of your own (c_rate). In a list, in Columns and in the Filter they cannot be told apart. Give one of them another label.');
  assert.equal(alert.href, "/records-editor?tab=fields");
});

test("1.0.50: no pair, no line; several pairs are named in one line", () => {
  assert.deepEqual(labelAlert([]), []);
  assert.deepEqual(sameLabelPairs([f("organization", "c_a", "Same"), f("organization", "c_b", "Same")], shipped, label), [], "two of the install's own are not a release's doing");
  const many = [1, 2, 3, 4].map((n) => ({ object: "organization", object_label: "Organizations", label: `L${n}`, shipped: `s${n}`, own: `c_${n}` }));
  const [alert] = labelAlert(many);
  assert.match(alert.text, /^4 labels are on two fields of one record type/);
  assert.match(alert.text, /"L1" on Organizations \(s1, c_1\); "L2" on Organizations \(s2, c_2\); "L3" on Organizations \(s3, c_3\); and 1 more\./);
});
