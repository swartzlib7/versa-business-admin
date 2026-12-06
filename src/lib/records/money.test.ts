import test from "node:test";
import assert from "node:assert/strict";
import { addUpMoney, amountOf, currencyOf, defaultCurrencyOf, figureOf, receiptHasPosted } from "@/lib/records/money";
import { recordTypes, renameKindInMoney, type TypeMoney } from "@/lib/fixtures/record-types";

const transactions: TypeMoney = { amount_field: "amount", kind_field: "document_kind", currency_field: "currency", in: "invoice", out: "bill" };
const runs: TypeMoney = { amount_field: "total_cost", made: "*" };

test("1.0.46: a record counts in the figure its type's rule names for its kind, or in none", () => {
  assert.equal(figureOf(transactions, { document_kind: "invoice" }), "in");
  assert.equal(figureOf(transactions, { document_kind: " Bill " }), "out");
  assert.equal(figureOf(transactions, { document_kind: "estimate" }), null, "an estimate is neither");
  assert.equal(figureOf(transactions, { document_kind: "transaction" }), null, "a payment of a bill would count the bill twice");
  assert.equal(figureOf(transactions, {}), null);
  assert.equal(figureOf(runs, { status: "planned" }), "made", "* is every record of the type");
  assert.equal(figureOf({ amount_field: "amount" }, { document_kind: "invoice" }), null, "an amount field alone counts in no figure");
  assert.equal(figureOf({ amount_field: "fee", kind_field: "sort", out: "fee, fine" }, { sort: "fine" }), "out");
  assert.equal(figureOf(undefined, { document_kind: "invoice" }), null);
});

test("1.0.46: the amount is the field the type names; empty or unreadable is 0", () => {
  assert.equal(amountOf(runs, { total_cost: "412.5", amount: "9" }), 412.5);
  assert.equal(amountOf(transactions, { amount: 60 }), 60);
  assert.equal(amountOf(transactions, { amount: "" }), 0);
  assert.equal(amountOf(transactions, { amount: "n/a" }), 0);
  assert.equal(amountOf(transactions, undefined), 0);
});

test("1.0.46: Net is In less Out less Made, and a record a stock receipt names is left out and listed", () => {
  const row = (id: string, figure: "in" | "out" | "made", amount: number, named_by?: string) => ({ id, name: id, type_label: "T", figure, amount, named_by });
  const money = addUpMoney(
    [row("inv", "in", 2770), row("postage", "out", 60), row("materials", "out", 300, "Stock Receipts: SR-0001"), row("run", "made", 412.5)],
    { in: ["Transactions: invoice"], out: ["Transactions: bill"], made: ["Production Runs"] },
  );
  assert.deepEqual(
    { in: money.in, out: money.out, made: money.made, net: money.net },
    { in: "2770", out: "60", made: "412.5", net: "2297.5" },
  );
  assert.deepEqual(money.counted, { in: 1, out: 1, made: 1 });
  assert.deepEqual(money.left_out, { count: 1, amount: "300", records: [{ id: "materials", name: "materials", type_label: "T", amount: "300", named_by: "Stock Receipts: SR-0001" }] });
  assert.deepEqual(money.sources.made, ["Production Runs"]);
  // Cents: no 0.1 + 0.2 tails, and a loss is a negative Net.
  const small = addUpMoney([row("a", "in", 0.1), row("b", "in", 0.2), row("c", "out", 0.5)]);
  assert.deepEqual([small.in, small.out, small.net], ["0.3", "0.5", "-0.2"]);
  assert.deepEqual(addUpMoney([]).net, "0");
});

test("1.0.46: what ships: Transactions count Amount (invoice In, bill Out), Production Runs count Total cost as Made, Projects show Money", () => {
  const by = (api: string) => recordTypes.find((t) => t.api_name === api);
  assert.deepEqual(by("treasury_transaction")?.money, transactions);
  assert.deepEqual(by("production_run")?.money, runs);
  assert.equal(by("executive_project")?.shows_money, true);
  assert.deepEqual(recordTypes.filter((t) => t.shows_money).map((t) => t.api_name), ["executive_project"]);
  assert.deepEqual(recordTypes.filter((t) => t.money).map((t) => t.api_name).sort(), ["production_run", "treasury_transaction"]);
});

test("1.0.46: a renamed kind is renamed in the rule; merged into a kind of another figure, that figure keeps it", () => {
  const rule: TypeMoney = { amount_field: "c_total", kind_field: "c_sort", in: "grant", out: "fee, fine" };
  assert.deepEqual(renameKindInMoney(rule, "Fine", "penalty"), { money: { ...rule, out: "fee, penalty" }, hits: 1 });
  assert.deepEqual(renameKindInMoney(rule, "fine", null), { money: rule, hits: 1 }, "null only counts");
  assert.deepEqual(renameKindInMoney(rule, "note", "memo"), { money: rule, hits: 0 });
  // fine replaced by fee, which the same figure already names: once.
  assert.deepEqual(renameKindInMoney(rule, "fine", "fee").money.out, "fee");
  // grant (In) replaced by fee (Out): the records are fees now, and a fee is Out. In names nothing and goes.
  assert.deepEqual(renameKindInMoney(rule, "grant", "fee"), { money: { amount_field: "c_total", kind_field: "c_sort", out: "fee, fine" }, hits: 1 });
  // fine (Out) replaced by grant (In): Out keeps fee.
  assert.deepEqual(renameKindInMoney(rule, "fine", "grant").money, { ...rule, out: "fee" });
  // Every record (*) names no kind.
  assert.deepEqual(renameKindInMoney({ amount_field: "total_cost", made: "*" }, "*", "x"), { money: { amount_field: "total_cost", made: "*" }, hits: 0 });
});

test("1.0.50: only a receipt that has put its stock in leaves a bill out; a Draft receipt does not", () => {
  const posting = { status_field: "status", post_values: ["received"] };
  assert.equal(receiptHasPosted(posting, { status: "draft", data: { status: "draft" } }), false);
  assert.equal(receiptHasPosted(posting, { status: "received", data: { status: "received" } }), true);
  assert.equal(receiptHasPosted(posting, { status: "received", data: {} }), true, "the record's status when the field is not in its data");
  assert.equal(receiptHasPosted(posting, { data: { status: " Received " } }), true);
  assert.equal(receiptHasPosted(posting, { data: {} }), false);
});

test("1.0.50: amounts in different currencies are not added together: one set of figures per currency", () => {
  const row = (id: string, figure: "in" | "out" | "made", amount: number, currency?: string) => ({ id, name: id, type_label: "T", figure, amount, currency });
  const one = addUpMoney([row("inv", "in", 1000, "USD"), row("bill", "out", 250, "USD")]);
  assert.deepEqual(one.currencies, ["USD"]);
  assert.deepEqual(one.by_currency, [{ currency: "USD", in: "1000", out: "250", made: "0", net: "750", counted: { in: 1, out: 1, made: 0 } }]);
  const two = addUpMoney([row("inv", "in", 1000, "USD"), row("bill", "out", 250, "USD"), row("rechnung", "out", 400, "EUR"), row("run", "made", 100)]);
  assert.deepEqual(two.currencies, ["EUR", "USD", ""], "A to Z, amounts with no named currency last");
  assert.deepEqual(two.by_currency.map((c) => [c.currency, c.in, c.out, c.made, c.net]), [["EUR", "0", "400", "0", "-400"], ["USD", "1000", "250", "0", "750"], ["", "0", "0", "100", "-100"]]);
  assert.equal(two.out, "650", "the one figure above still adds them as they stand; by_currency is what to read");
  const usual = addUpMoney([row("inv", "in", 1000, "USD"), row("run", "made", 100)]);
  assert.deepEqual(usual.currencies, ["USD"], "a run's cost names no currency: it is in the one currency the invoices name");
  assert.deepEqual(usual.by_currency.map((c) => [c.currency, c.in, c.made, c.net]), [["USD", "1000", "100", "900"]]);
  assert.equal(usual.records.made[0].currency, "USD");
  assert.deepEqual(addUpMoney([row("run", "made", 100)]).currencies, [""], "nothing names a currency: one set, unnamed");
  assert.deepEqual(addUpMoney([]).currencies, []);
});

test("1.0.50: each figure lists the records it adds up, largest first; a record left out is in none", () => {
  const row = (id: string, figure: "in" | "out" | "made", amount: number, named_by?: string) => ({ id, name: id, type_label: "Transactions", figure, amount, named_by, currency: "USD" });
  const money = addUpMoney([row("small", "out", 60), row("big", "out", 900), row("stock", "out", 300, "Stock Receipts: SR-1"), row("inv", "in", 2000)]);
  assert.deepEqual(money.records.out, [
    { id: "big", name: "big", type_label: "Transactions", amount: "900", currency: "USD" },
    { id: "small", name: "small", type_label: "Transactions", amount: "60", currency: "USD" },
  ]);
  assert.deepEqual(money.records.in.map((r) => r.id), ["inv"]);
  assert.deepEqual(money.records.made, []);
});

test("1.0.50: a record's currency is its type's currency field in capitals; an empty one counts as the field's default", () => {
  assert.equal(currencyOf(transactions, { currency: " eur " }), "EUR");
  assert.equal(currencyOf(transactions, { currency: "" }, "USD"), "USD");
  assert.equal(currencyOf(transactions, {}, "usd"), "USD");
  assert.equal(currencyOf(transactions, {}), "");
  assert.equal(currencyOf(runs, { currency: "EUR" }, "USD"), "", "a type that names no currency field has none");
  assert.equal(defaultCurrencyOf(transactions, [{ api_name: "currency", default_value: "USD" }]), "USD");
  assert.equal(defaultCurrencyOf(runs, [{ api_name: "currency", default_value: "USD" }]), "");
  assert.equal(defaultCurrencyOf(transactions, []), "");
});
