import test from "node:test";
import assert from "node:assert/strict";
import { cleanTypeProperties } from "@/lib/catalog/type-properties";
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import type { RecordTypeDefinition } from "@/lib/fixtures/record-types";

const type = (over: Partial<RecordTypeDefinition> = {}): RecordTypeDefinition => ({
  id: "rt-c_drop", api_name: "c_drop", label: "Drops", description: "", parent_kind: "faculty", parent_api_name: "production",
  structure: "header_lines", show_as_tab: false, sort_order: 10, active: true, is_system: false, object_api_name: "c_drop", ...over,
});
const field = (api_name: string, data_type: string, zone_role: "header" | "list", extra: Partial<FieldDefinition> = {}): FieldDefinition =>
  ({ id: api_name, object_api_name: "c_drop", api_name, label: api_name, data_type, is_system: false, is_required: false, default_value: null,
    value_set_api_name: null, lookup_object_api_name: null, sort_order: 1, active: true, zone_role, ...extra }) as FieldDefinition;
const fields = [
  field("c_state", "text", "header"),
  field("c_day", "date", "header"),
  field("c_loc", "lookup", "header", { lookup_object_api_name: "location" }),
  field("c_prod", "lookup", "list", { lookup_object_api_name: "production_product" }),
  field("c_qty", "number", "list"),
  field("c_paid", "currency", "list", { line_group: "payments" }),
];
const posting = { kind: "receipt", status_field: "c_state", post_values: "in, done", location_field: "c_loc", product_field: "c_prod", qty_field: "c_qty" };

test("nothing sent: nothing to change", () => {
  assert.deepEqual(cleanTypeProperties(type(), fields, { label: "x" }), { ok: true, value: {} });
});

test("a built-in type refuses its engine properties", () => {
  const r = cleanTypeProperties(type({ is_system: true }), fields, { stock_posting: null });
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.code, "SYSTEM_TYPE_PROPERTY");
});

test("lines tables: tidy keys, unique, never the main table, not removed while in use", () => {
  const ok = cleanTypeProperties(type(), fields, { line_groups: [{ key: "payments", label: " Payments " }] });
  assert.deepEqual(ok.ok && ok.value.line_groups, [{ key: "payments", label: "Payments" }]);
  for (const bad of [[{ key: "Bad Key", label: "x" }], [{ key: "payments", label: "" }], [{ key: "payments", label: "a" }, { key: "payments", label: "b" }], [{ key: "cs", label: "main" }, { key: "payments", label: "p" }]]) {
    const r = cleanTypeProperties(type(), fields, { line_groups: bad });
    assert.equal(!r.ok && r.code, "INVALID_LINE_GROUPS", JSON.stringify(bad));
  }
  const used = cleanTypeProperties(type(), fields, { line_groups: [] });
  assert.equal(!used.ok && used.code, "LINE_GROUP_IN_USE");
});

test("stock posting: names real fields of the right kind; commas split the posting values", () => {
  const ok = cleanTypeProperties(type(), fields, { stock_posting: posting });
  assert.deepEqual(ok.ok && ok.value.stock_posting?.post_values, ["in", "done"]);
  for (const patch of [{ qty_field: "nope" }, { product_field: "c_qty" }, { location_field: "c_state" }, { post_values: "" }, { kind: "run" }, { kind: "move" }]) {
    const r = cleanTypeProperties(type(), fields, { stock_posting: { ...posting, ...patch } });
    assert.equal(!r.ok && r.code, "INVALID_STOCK_POSTING", JSON.stringify(patch));
  }
  const cleared = cleanTypeProperties(type(), fields, { stock_posting: null });
  assert.equal(cleared.ok && cleared.value.stock_posting, null);
  const flat = cleanTypeProperties(type({ structure: "list" }), fields, { stock_posting: posting });
  assert.equal(!flat.ok && flat.code, "INVALID_TYPE_PROPERTY");
});

test("statistics feed: a Date field, a value of the place it reads, an optional filter", () => {
  const ok = cleanTypeProperties(type(), fields, { statistic_feed: { read_from: "lines", date_field: "c_day", value_field: "c_qty", filter_field: "c_state", filter_value: "in" } });
  assert.deepEqual(ok.ok && ok.value.statistic_feed, { read_from: "lines", date_field: "c_day", value_field: "c_qty", filter_field: "c_state", filter_value: "in" });
  const count = cleanTypeProperties(type(), fields, { statistic_feed: { read_from: "records", date_field: "c_day", value_field: "" } });
  assert.equal(count.ok && count.value.statistic_feed?.value_field, "");
  for (const bad of [{ date_field: "c_state" }, { value_field: "nope" }, { read_from: "records", value_field: "c_qty" }, { filter_field: "nope" }]) {
    const r = cleanTypeProperties(type(), fields, { statistic_feed: { read_from: "lines", date_field: "c_day", value_field: "c_qty", ...bad } });
    assert.equal(!r.ok && r.code, "INVALID_STATISTIC_FEED", JSON.stringify(bad));
  }
});

test("1.0.46 money: a numeric header field as the amount, kinds only with a kind field, one figure per record", () => {
  const withMoney = [...fields, field("c_fee", "currency", "header"), field("c_sort", "text", "header")];
  const ok = cleanTypeProperties(type(), withMoney, { money: { amount_field: "c_fee", kind_field: "c_sort", in: " sale ,refund", out: "cost", made: "" } });
  assert.deepEqual(ok.ok && ok.value.money, { amount_field: "c_fee", kind_field: "c_sort", in: "sale, refund", out: "cost" });
  const every = cleanTypeProperties(type(), withMoney, { money: { amount_field: "c_fee", made: "*" } });
  assert.deepEqual(every.ok && every.value.money, { amount_field: "c_fee", made: "*" });
  const totalOnly = cleanTypeProperties(type(), withMoney, { money: { amount_field: "c_fee" } });
  assert.deepEqual(totalOnly.ok && totalOnly.value.money, { amount_field: "c_fee" }, "an amount with no figure: Linked from totals it, nothing else");
  for (const bad of [
    { amount_field: "c_qty" }, // a lines field
    { amount_field: "c_state" }, // not a number
    { amount_field: "nope" },
    { amount_field: "c_fee", kind_field: "nope" },
    { amount_field: "c_fee", in: "sale" }, // kinds without a kind field
    { amount_field: "c_fee", kind_field: "c_sort", in: "sale", out: "Sale" }, // one kind in two figures
    { amount_field: "c_fee", in: "*", made: "*" },
    { amount_field: "c_fee", kind_field: "c_sort", in: "*", out: "cost" },
    { amount_field: "c_fee", kind_field: "c_sort", in: "*, sale" },
  ]) {
    const r = cleanTypeProperties(type(), withMoney, { money: bad });
    assert.equal(!r.ok && r.code, "INVALID_MONEY", JSON.stringify(bad));
  }
  for (const clear of [null, { amount_field: "" }]) {
    const r = cleanTypeProperties(type(), withMoney, { money: clear });
    assert.equal(r.ok && r.value.money, null);
  }
  // A flat type has an amount too (all its fields are header fields).
  const flat = cleanTypeProperties(type({ structure: "list" }), [field("c_fee", "number", "header")], { money: { amount_field: "c_fee", out: "*" }, shows_money: true });
  assert.deepEqual(flat.ok && flat.value, { money: { amount_field: "c_fee", out: "*" }, shows_money: true });
  const off = cleanTypeProperties(type(), withMoney, { shows_money: false });
  assert.equal(off.ok && off.value.shows_money, null);
  const builtIn = cleanTypeProperties(type({ is_system: true }), withMoney, { shows_money: true });
  assert.equal(!builtIn.ok && builtIn.code, "SYSTEM_TYPE_PROPERTY");
});
