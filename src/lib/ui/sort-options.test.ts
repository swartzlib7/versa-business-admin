import test from "node:test";
import assert from "node:assert/strict";
import { sortByLabel, sortOptionPairs } from "./sort-options";

test("alphabetical, ignoring case, numbers in order, Other last", () => {
  assert.deepEqual(sortByLabel(["vendor", "Other", "Box 10", "apple", "Box 2", "Zed"], (x) => x), ["apple", "Box 2", "Box 10", "vendor", "Zed", "Other"]);
});

test("values follow their labels", () => {
  assert.deepEqual(sortOptionPairs(["g", "ea", "kg"], ["gram", "each", "kilogram"]), { options: ["ea", "g", "kg"], optionLabels: ["each", "gram", "kilogram"] });
  assert.deepEqual(sortOptionPairs(["b", "a"]), { options: ["a", "b"], optionLabels: undefined });
});
