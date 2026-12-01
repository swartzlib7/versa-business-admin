import assert from "node:assert/strict";
import { test } from "node:test";
import { mustRotate, stampLines } from "./server-log";

const at = new Date("2026-11-30T10:00:00.000Z");
const T = "2026-11-30T10:00:00.000Z ";

test("1.0.40: each printed line gets its time, once", () => {
  assert.deepEqual(stampLines("started\n", true, at), { text: `${T}started\n`, lineStart: true });
  assert.deepEqual(stampLines("one\ntwo\n", true, at), { text: `${T}one\n${T}two\n`, lineStart: true });
  // A line printed in two parts is stamped at its start only.
  const first = stampLines("half", true, at);
  assert.deepEqual(first, { text: `${T}half`, lineStart: false });
  assert.deepEqual(stampLines(" done\nnext\n", first.lineStart, at), { text: ` done\n${T}next\n`, lineStart: true });
  assert.deepEqual(stampLines("", true, at), { text: "", lineStart: true });
});

test("1.0.40: the current file is set aside at half the limit, so two files never pass it", () => {
  const mb = 1024 * 1024;
  assert.equal(mustRotate(0, 10 * mb, 1), false, "an empty file is never set aside");
  assert.equal(mustRotate(0.4 * mb, 0.05 * mb, 1), false);
  assert.equal(mustRotate(0.49 * mb, 0.02 * mb, 1), true);
  assert.equal(mustRotate(4 * mb, 100, 10), false);
  assert.equal(mustRotate(5 * mb, 100, 10), true);
});
