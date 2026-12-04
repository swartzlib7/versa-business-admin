import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareSortKeys, nameSource, sortKeyOf, type SortField } from "./sort-key";

const order = (field: SortField | undefined, raws: string[], names: Map<string, string> | null = null) =>
  [...raws].sort((a, b) => compareSortKeys(sortKeyOf(field, a, names), sortKeyOf(field, b, names)));

describe("a list column sorts by what it shows", () => {
  it("a pick list by its labels, not its stored values", () => {
    const group: SortField = {
      kind: "select",
      options: ["discretionary", "essential", "important"],
      optionLabels: ["3 - Discretionary", "1 - Essential", "2 - Important"],
    };
    assert.deepEqual(order(group, ["important", "discretionary", "essential"]), ["essential", "important", "discretionary"]);
  });

  it("a pick list value no longer offered by the label it had", () => {
    const kind: SortField = { kind: "select", options: ["estimate"], optionLabels: ["Estimate"], hiddenLabels: { quote: "Quote" } };
    assert.equal(sortKeyOf(kind, "quote", null).text, "Quote");
    assert.equal(sortKeyOf(kind, "unknown", null).text, "unknown");
  });

  it("a number by its size, an empty cell first", () => {
    const amount: SortField = { kind: "number" };
    assert.deepEqual(order(amount, ["1200", "45", "", "9", "210.5", "-3", "1,000"]), ["", "-3", "9", "45", "210.5", "1,000", "1200"]);
  });

  it("text with 2 before 10, capitals aside", () => {
    assert.deepEqual(order({ kind: "text" }, ["Bill 10", "bill 2", "Bill 1"]), ["Bill 1", "bill 2", "Bill 10"]);
  });

  it("a linked record by its name once the names are loaded, by its stored id until then", () => {
    const account: SortField = { kind: "lookup", lookupObjectApiName: "c_account" };
    const names = new Map([["id-1", "Zulu"], ["id-2", "Alpha"], ["id-3", "Mike"]]);
    assert.equal(nameSource(account), "records:c_account");
    assert.deepEqual(order(account, ["id-1", "id-2", "id-3"], names), ["id-2", "id-3", "id-1"]);
    assert.deepEqual(order(account, ["id-3", "id-1", "id-2"]), ["id-1", "id-2", "id-3"]);
  });

  it("several linked records by their names, joined", () => {
    const holders: SortField = { kind: "multi_lookup", lookupObjectApiName: "contact" };
    const names = new Map([["a", "Zed"], ["b", "Amy"]]);
    assert.equal(sortKeyOf(holders, JSON.stringify(["a", "b"]), names).text, "Zed, Amy");
  });

  it("where the names come from", () => {
    assert.equal(nameSource({ kind: "lookup", lookupObjectApiName: "organization" }), "organization");
    assert.equal(nameSource({ kind: "lookup", lookupObjectApiName: "user" }), "user");
    assert.equal(nameSource({ kind: "text", lookupObjectApiName: "record_type" }), "record_type");
    assert.equal(nameSource({ kind: "text", lookupObjectApiName: "record" }), null);
    assert.equal(nameSource({ kind: "text" }), null);
  });

  it("Yes and No, counts of items, and nothing of a secret", () => {
    assert.deepEqual(order({ kind: "boolean" }, ["true", "false"]), ["false", "true"]);
    assert.equal(sortKeyOf({ kind: "text_list" }, JSON.stringify(["a", "b", "c"]), null).num, 3);
    assert.deepEqual(sortKeyOf({ kind: "text", secret: true }, "hunter2", null), { num: null, text: "" });
  });
});
