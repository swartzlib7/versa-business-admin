import test from "node:test";
import assert from "node:assert/strict";
import { addUpGroups, dateValueProblem, groupKeyOf, isMoneyField, matchesWhere, parseWhere, sortGroups, totalsRequestProblem, usableFields } from "@/lib/records/list-totals";
import { listFieldDefinitions } from "@/lib/fixtures/catalog";

const f = (api_name: string, data_type: string, more: Record<string, unknown> = {}) => ({ api_name, label: api_name, data_type: data_type as never, ...more });
const fields = [f("kind", "picklist"), f("payee", "lookup"), f("paid", "date"), f("amount", "currency"), f("withheld", "currency"), f("memo", "text"), f("done", "boolean"), f("tags", "multipicklist"), f("files", "attachments")];

test("1.0.47: a condition is field:value, and a period is a year, a month, a day or two of them", () => {
  assert.deepEqual(parseWhere("paid_date:2026-01-01..2026-03-31"), { field: "paid_date", value: "2026-01-01..2026-03-31" });
  assert.deepEqual(parseWhere("memo: a:b "), { field: "memo", value: "a:b" });
  assert.deepEqual(parseWhere("tax_form_status:"), { field: "tax_form_status", value: "" });
  assert.equal(parseWhere("nothing"), null);
  for (const ok of ["2026", "2026-03", "2026-03-15", "2026-01..2026-03", "2025..2026", ""]) assert.equal(dateValueProblem(ok), null, ok);
  for (const bad of ["last year", "2026-3", "2026..", "1..2..3", "26"]) assert.match(dateValueProblem(bad) ?? "", /not a period/, bad);
});

test("1.0.47: a condition holds by what the field is: a period for a date, any of its values for a list, empty for empty", () => {
  const date = fields[2];
  assert.equal(matchesWhere(date, "2026-03-15", "2026"), true);
  assert.equal(matchesWhere(date, "2026-03-15", "2026-03"), true);
  assert.equal(matchesWhere(date, "2026-03-15", "2026-04"), false);
  assert.equal(matchesWhere(date, "2026-12-31", "2026-01-01..2026-12-31"), true);
  assert.equal(matchesWhere(date, "2027-01-01", "2026-01-01..2026-12-31"), false);
  assert.equal(matchesWhere(date, "2026-12-31T23:10", "2026-01..2026-12"), true, "a range of months ends with the last day of the month");
  assert.equal(matchesWhere(date, "2025-12-31", "2026"), false);
  assert.equal(matchesWhere(date, "", "2026"), false);
  assert.equal(matchesWhere(date, "", ""), true);
  assert.equal(matchesWhere(fields[0], "Bill", "bill"), true);
  assert.equal(matchesWhere(fields[0], "invoice", "bill"), false);
  assert.equal(matchesWhere(fields[0], "bill", ""), false);
  assert.equal(matchesWhere(fields[7], '["a","b"]', "b"), true);
  assert.equal(matchesWhere(fields[7], '["a","b"]', "c"), false);
  assert.equal(matchesWhere(fields[6], "true", "yes"), true);
  assert.equal(matchesWhere(fields[6], "", "false"), true);
  assert.equal(matchesWhere(fields[6], "", ""), true, "an empty tick is not ticked");
  assert.equal(matchesWhere(fields[3], "40.0", "40"), true);
});

test("1.0.47: records are grouped and added up; an empty amount adds nothing; all conditions must hold", () => {
  const rows = [
    { kind: "bill", payee: "a", paid: "2026-02-01", amount: "100", withheld: "10" },
    { kind: "bill", payee: "a", paid: "2026-05-01", amount: "50.25", withheld: "" },
    { kind: "bill", payee: "b", paid: "2026-05-02", amount: "70", withheld: "7" },
    { kind: "bill", payee: "", paid: "2026-06-01", amount: "5" },
    { kind: "bill", payee: "b", paid: "2025-12-31", amount: "999" },
    { kind: "invoice", payee: "a", paid: "2026-03-01", amount: "400" },
    { kind: "bill", payee: "b", paid: "", amount: "888" },
  ];
  const got = addUpGroups(rows, fields, { group_by: "payee", total: ["amount", "withheld"], where: [{ field: "kind", value: "bill" }, { field: "paid", value: "2026" }] });
  assert.deepEqual(got.groups, [
    { key: "a", count: 2, totals: { amount: "150.25", withheld: "10" } },
    { key: "b", count: 1, totals: { amount: "70", withheld: "7" } },
    { key: "", count: 1, totals: { amount: "5", withheld: "0" } },
  ]);
  assert.deepEqual(got.all, { count: 4, totals: { amount: "225.25", withheld: "17" } });
  const perMonth = addUpGroups(rows, fields, { group_by: "paid", total: ["amount"], where: [{ field: "kind", value: "bill" }] });
  assert.deepEqual(perMonth.groups.map((g) => `${g.key}=${g.totals.amount}`).sort(), ["2025-12=999", "2026-02=100", "2026-05=120.25", "2026-06=5", "=888"].sort());
  const perYear = addUpGroups(rows, fields, { group_by: "paid", per: "year", total: [], where: [] });
  assert.deepEqual(perYear.groups.map((g) => `${g.key}:${g.count}`).sort(), ["2025:1", "2026:5", ":1"]);
  assert.equal(groupKeyOf(fields[6], "", "month"), "false");
  assert.equal(groupKeyOf(fields[2], "2026-03-15T10:00", "day"), "2026-03-15");
});

test("1.0.47: groups read by name, numbers by size, the empty group last", () => {
  const sorted = sortGroups([{ key: "", name: "(none)" }, { key: "x", name: "item 10" }, { key: "y", name: "Item 2" }, { key: "z", name: "alpha" }]);
  assert.deepEqual(sorted.map((g) => g.name), ["alpha", "Item 2", "item 10", "(none)"]);
});

test("1.0.47: a request is checked against the type's fields", () => {
  const usable = usableFields(fields);
  const req = { type: "t", group_by: "payee", total: ["amount"], where: [], show: [] };
  assert.equal(totalsRequestProblem(usable, "Things", req), null);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, group_by: "nope" }) ?? "", /no field "nope" to group by/);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, group_by: "amount" }) ?? "", /cannot group a list/);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, total: ["memo"] }) ?? "", /cannot be totalled/);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, where: [{ field: "paid", value: "soon" }] }) ?? "", /not a period/);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, where: [{ field: "files", value: "x" }] }) ?? "", /cannot be used in a condition/);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, group_by: "kind", show: ["name"] }) ?? "", /grouped by a lookup/);
  assert.match(totalsRequestProblem(usable, "Things", { ...req, per: "week" as never }) ?? "", /year, month or day/);
  assert.equal(usableFields([f("a", "text", { is_secret: true }), f("b", "text", { zone_role: "list" }), f("c", "text", { active: false }), f("d", "text")]).map((x) => x.api_name).join(","), "d");
});

test("1.0.47: what ships: a Transaction's Amount, Subtotal, Margin, Withheld and Paid out are money; Margin % and Withhold % are not", () => {
  const all = listFieldDefinitions("treasury_transaction");
  const money = (name: string) => isMoneyField(all.find((x) => x.api_name === name)!, all);
  for (const name of ["amount", "subtotal", "margin", "withheld", "paid_out", "cost_total"]) assert.equal(money(name), true, name);
  for (const name of ["margin_pct", "withhold_pct"]) assert.equal(money(name), false, name);
});
