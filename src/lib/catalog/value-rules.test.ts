import assert from "node:assert/strict";
import test from "node:test";
import { namesValue, renameInSlot, swapNamedValue } from "./value-rules";

test("namesValue: one value or one of a comma list, any case", () => {
  assert.equal(namesValue("on_hold", "on_hold"), true);
  assert.equal(namesValue("Shipped, On_Hold", "on_hold"), true);
  assert.equal(namesValue("on_hold_2", "on_hold"), false);
  assert.equal(namesValue("", "on_hold"), false);
  assert.equal(namesValue(null, "on_hold"), false);
});

test("swapNamedValue keeps the other values and their order", () => {
  assert.equal(swapNamedValue("on_hold", "on_hold", "held"), "held");
  assert.equal(swapNamedValue("shipped, on_hold, delivered", "on_hold", "held"), "shipped, held, delivered");
  assert.equal(swapNamedValue("shipped,On_Hold", "on_hold", "held"), "shipped, held");
});

test("swapNamedValue: a replacement already in the list is not doubled", () => {
  assert.equal(swapNamedValue("held, on_hold", "on_hold", "held"), "held");
});

test("renameInSlot counts, and rewrites only when given the new value", () => {
  const rule = { value: "shipped, on_hold" };
  assert.equal(renameInSlot(rule.value, (v) => (rule.value = v), "on_hold", null), 1);
  assert.equal(rule.value, "shipped, on_hold");
  assert.equal(renameInSlot(rule.value, (v) => (rule.value = v), "on_hold", "held"), 1);
  assert.equal(rule.value, "shipped, held");
  assert.equal(renameInSlot(rule.value, (v) => (rule.value = v), "on_hold", "held"), 0);
});
