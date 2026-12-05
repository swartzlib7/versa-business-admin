import assert from "node:assert/strict";
import { test } from "node:test";
import { isWaiting, lastVersion, rowFor } from "./exchange-rows";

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
