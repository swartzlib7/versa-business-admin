import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_COST, applyIn, applyOut, reverseIn, reverseOut } from "./cost";

test("average cost: first receipt sets it, later receipts blend it", () => {
  let s = applyIn(EMPTY_COST, 1000, 0.025, true); // a 1,000 g spool at $25
  assert.deepEqual([s.qty, s.avg, s.hasCost], [1000, 0.025, true]);
  s = applyIn(s, 1000, 0.027, true);
  assert.equal(s.qty, 2000);
  assert.equal(s.avg, 0.026);
});

test("out goes at the average and leaves it unchanged; below zero keeps the average", () => {
  let s = applyIn(EMPTY_COST, 10, 5, true);
  const out = applyOut(s, 14);
  assert.equal(out.unitCost, 5);
  s = out.state;
  assert.deepEqual([s.qty, s.avg], [-4, 5]);
  // On hand at or below zero: the next receipt's cost becomes the average.
  s = applyIn(s, 10, 6, true);
  assert.deepEqual([s.qty, s.avg], [6, 6]);
});

test("reversing a receipt takes its value back out", () => {
  let s = applyIn(EMPTY_COST, 10, 4, true);
  s = applyIn(s, 10, 6, true); // 20 at 5
  s = reverseIn(s, 10, 6);
  assert.deepEqual([s.qty, s.avg, s.check], [10, 4, false]);
  // Taking back more value than is there: average 0 and Check cost.
  const odd = reverseIn({ qty: 10, avg: 1, hasCost: true, check: false }, 5, 5);
  assert.deepEqual([odd.qty, odd.avg, odd.check], [5, 0, true]);
});

test("reversing an out puts it back at its cost", () => {
  let s = applyIn(EMPTY_COST, 10, 5, true);
  s = applyOut(s, 4).state;
  s = reverseOut(s, 4, 5);
  assert.deepEqual([s.qty, s.avg], [10, 5]);
});
