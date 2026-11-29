import test from "node:test";
import assert from "node:assert/strict";
import { holdsValue, swapValue } from "./value-usage";

test("a stored value holds a picklist value alone or among several", () => {
  assert.equal(holdsValue("draft", "draft"), true);
  assert.equal(holdsValue("draft, sent", "sent"), true);
  assert.equal(holdsValue("a;b", "b"), true);
  assert.equal(holdsValue("drafted", "draft"), false);
  assert.equal(holdsValue("", "draft"), false);
  assert.equal(holdsValue(null, "draft"), false);
});

test("swapping keeps the other values, the separator, and no duplicates", () => {
  assert.equal(swapValue("draft", "draft", "open"), "open");
  assert.equal(swapValue("a, draft, b", "draft", "open"), "a,open,b");
  assert.equal(swapValue("a;draft", "draft", "open"), "a;open");
  assert.equal(swapValue("open, draft", "draft", "open"), "open");
});
