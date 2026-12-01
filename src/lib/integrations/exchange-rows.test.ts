import assert from "node:assert/strict";
import { test } from "node:test";
import { isWaiting, lastVersion, planOneRowPerOperation, rowFor, type StoredRow } from "./exchange-rows";

const row = (action: string, status: string, source_version = "") => ({ id: `${action}-${status}`, data: { action, status, source_version } });

test("1.0.40: the first exchange of an item is its Create, and stays the row until it is OK", () => {
  assert.deepEqual(rowFor([], "upsert"), { operation: "create", row: null });
  for (const status of ["new", "pending", "error", "skipped"]) {
    const create = row("create", status);
    assert.deepEqual(rowFor([create], "upsert"), { operation: "create", row: create }, status);
  }
});

test("1.0.40: after an OK Create every exchange is written to the one Update row", () => {
  const create = row("create", "ok");
  assert.deepEqual(rowFor([create], "upsert"), { operation: "update", row: null });
  const update = row("update", "error");
  assert.deepEqual(rowFor([create, update], "upsert"), { operation: "update", row: update });
});

test("1.0.40: a delete has its own row, written once", () => {
  const create = row("create", "ok");
  assert.deepEqual(rowFor([create], "delete"), { operation: "delete", row: null });
  const gone = row("delete", "new");
  assert.deepEqual(rowFor([create, gone], "delete"), { operation: "delete", row: gone });
});

test("1.0.40: the engine's memory is the newest version on the item's finished rows", () => {
  assert.equal(lastVersion([]), "");
  assert.equal(lastVersion([row("create", "ok", "2026-11-01T10:00:00.000Z"), row("update", "ok", "2026-11-05T10:00:00.000Z")]), "2026-11-05T10:00:00.000Z");
  // A refused or waiting row is not a version that arrived.
  assert.equal(lastVersion([row("create", "ok", "2026-11-01T10:00:00.000Z"), row("update", "error", "2026-11-09T10:00:00.000Z")]), "2026-11-01T10:00:00.000Z");
  assert.equal(lastVersion([row("create", "new", "2026-11-01T10:00:00.000Z")]), "");
  assert.equal(lastVersion([row("create", "skipped", "2026-11-01T10:00:00.000Z")]), "2026-11-01T10:00:00.000Z");
  assert.equal(isWaiting(row("create", "new")), true);
  assert.equal(isWaiting(row("create", "pending")), true);
  assert.equal(isWaiting(row("create", "ok")), false);
});

const stored = (id: string, source: string, action: string, status: string, created: string, over: Partial<StoredRow> = {}): StoredRow => ({
  id, integration: "i1", origin: "outbound", table: "record", source, action, status, created, ...over,
});

test("1.0.40 upgrade: an item's rows become its Create, its newest Update and its Delete", () => {
  const plan = planOneRowPerOperation([
    stored("a1", "A", "upsert", "error", "2026-11-01"),
    stored("a2", "A", "upsert", "ok", "2026-11-02"),
    stored("a3", "A", "upsert", "ok", "2026-11-03"),
    stored("a4", "A", "upsert", "skipped", "2026-11-04"),
    stored("a5", "A", "upsert", "new", "2026-11-05"),
    stored("a6", "A", "delete", "ok", "2026-11-06"),
    stored("a7", "A", "delete", "new", "2026-11-07"),
  ]);
  assert.deepEqual(plan.create, ["a2"]);
  assert.deepEqual(plan.update, ["a5"]);
  assert.deepEqual(plan.remove.sort(), ["a1", "a3", "a4", "a6"]);
});

test("1.0.40 upgrade: an item that never reached OK keeps its newest row as the Create", () => {
  const plan = planOneRowPerOperation([
    stored("b1", "B", "upsert", "error", "2026-11-01"),
    stored("b2", "B", "upsert", "pending", "2026-11-02"),
  ]);
  assert.deepEqual(plan, { create: ["b2"], update: [], remove: ["b1"] });
});

test("1.0.40 upgrade: one OK row is a Create and nothing is removed; a lone delete is untouched", () => {
  assert.deepEqual(planOneRowPerOperation([stored("c1", "C", "", "ok", "2026-11-01")]), { create: ["c1"], update: [], remove: [] });
  assert.deepEqual(planOneRowPerOperation([stored("d1", "D", "delete", "new", "2026-11-01")]), { create: [], update: [], remove: [] });
});

test("1.0.40 upgrade: items are kept apart by Integration, side and table", () => {
  const plan = planOneRowPerOperation([
    stored("e1", "E", "upsert", "ok", "2026-11-01"),
    stored("e2", "E", "upsert", "ok", "2026-11-02", { origin: "inbound" }),
    stored("e3", "E", "upsert", "ok", "2026-11-03", { integration: "i2" }),
    stored("e4", "E", "upsert", "ok", "2026-11-04", { table: "stat_line" }),
  ]);
  assert.deepEqual(plan.create.sort(), ["e1", "e2", "e3", "e4"]);
  assert.deepEqual(plan.update, []);
  assert.deepEqual(plan.remove, []);
});

test("1.0.40 upgrade: rows that already say Create or Update are left alone (a second run changes nothing)", () => {
  const plan = planOneRowPerOperation([
    stored("f1", "F", "create", "ok", "2026-11-01"),
    stored("f2", "F", "update", "ok", "2026-11-02"),
    stored("f3", "F", "delete", "ok", "2026-11-03"),
  ]);
  assert.deepEqual(plan, { create: [], update: [], remove: [] });
});
