import assert from "node:assert/strict";
import test from "node:test";
import { DRIVER_RENDER_CATALOG, PAIRABLE_DRIVER_IDS, catalogIdForType, defaultOutputId, isKnownOutput, paintKind } from "./render-drivers";
import { pairingFromRecord, stampPairingData } from "./driver-pairings";

// What canvas-slot-drivers.tsx paints. A driver whose kind is not here shows nothing on a page.
const PAINTED = new Set([
  "html-block", "record-card", "stat-graph", "location-card", "integration-table", "schedule-board", "inspection-tickets",
  "project-table", "project-cards", "project-gantt", "job-money", "asset-card", "org-records", "signup-form",
]);

test("every driver in the catalog can be placed, and every one that can be placed is in the catalog", () => {
  // An install gets a Rendering Driver record only for PAIRABLE_DRIVER_IDS: a catalog entry outside it can never reach a page.
  assert.deepEqual(Object.keys(DRIVER_RENDER_CATALOG).sort(), [...PAIRABLE_DRIVER_IDS].sort());
  for (const [id, row] of Object.entries(DRIVER_RENDER_CATALOG)) {
    assert.equal(row.id, id);
    assert.ok(row.outputs.length > 0, `${id} has a Render output`);
    assert.ok(row.elementModes.length > 0, `${id} has a Selection`);
  }
});

test("every Render output of every driver has something that paints it", () => {
  for (const row of Object.values(DRIVER_RENDER_CATALOG)) {
    for (const output of row.outputs) assert.ok(PAINTED.has(paintKind(row.id, output.id)), `${row.id} · ${output.id} paints as ${paintKind(row.id, output.id)}`);
    assert.ok(PAINTED.has(paintKind(row.id)), `${row.id} with no output chosen`);
    assert.ok(isKnownOutput(row.id, defaultOutputId(row.id)));
  }
});

test("the driver owns the Element's record type and what it may select", () => {
  // Organization board takes records of every type: the stamp is "*", not nothing.
  const board = stampPairingData({ driver_id: "rd-org-board-header", selection_mode: "all", target_record_id: "*" }, "org-board-header");
  assert.equal(board.target_record_type, "*");
  // Statistics paints one statistic. A Filter is not something it can do: the save becomes One, and One needs its record.
  const stat = stampPairingData({ driver_id: "rd-statistics-header", selection_mode: "filter", target_record_id: "*", filter_json: '[{"field":"name","op":"contains","value":"a"}]' }, "statistics-header");
  assert.equal(stat.selection_mode, "one");
  assert.equal(stat.target_record_id, "");
  assert.equal(stat.filter_json, "[]");
  const one = stampPairingData({ driver_id: "rd-statistics-header", selection_mode: "one", target_record_id: "s1" }, "statistics-header");
  assert.equal(one.target_record_id, "s1");
  assert.equal(one.target_record_type, "statistics");
  // Projects may filter.
  const projects = stampPairingData({ driver_id: "rd-project-header", selection_mode: "filter", target_record_id: "p1", filter_json: '[{"field":"status","value":"active"}]' }, "project-header");
  assert.equal(projects.selection_mode, "filter");
  assert.equal(projects.target_record_id, "*");
});

test("an Element reads as its driver, record type, selection and filter, and nothing about display", () => {
  const fields = pairingFromRecord({
    id: "p1",
    name: "Open projects",
    data: { driver_id: "rd-project-header", target_record_type: "executive_project", target_record_id: "*", selection_mode: "filter", filter_json: '[{"field":"status","value":"active"}]', render_option: "gantt", record_mode: "list" },
  });
  assert.deepEqual(Object.keys(fields ?? {}).sort(), ["driver_id", "filter_json", "selection_mode", "target_record_id", "target_record_type"]);
  // 1.0.38: the type is stored (the step element-record-types wrote it where it was missing); it is not guessed on read.
  assert.equal(pairingFromRecord({ id: "p2", name: "Board", data: { driver_id: "rd-org-board-header", target_record_id: "*", selection_mode: "all" } }), null);
});

test("a save sets nothing about display on an Element", () => {
  const saved = stampPairingData({ driver_id: "rd-project-header", selection_mode: "all", target_record_id: "*" }, "project-header");
  assert.deepEqual(Object.keys(saved).sort(), ["driver_id", "filter_json", "selection_mode", "target_record_id", "target_record_type"]);
});

test("one released driver per record type, and only the statistics driver pages", () => {
  const types = Object.values(DRIVER_RENDER_CATALOG).map((row) => row.recordType);
  assert.equal(new Set(types).size, types.length);
  for (const row of Object.values(DRIVER_RENDER_CATALOG)) assert.equal(catalogIdForType(row.recordType), row.id);
  assert.equal(catalogIdForType("no_such_type"), undefined);
  assert.deepEqual(Object.values(DRIVER_RENDER_CATALOG).filter((row) => row.supportsPagination).map((row) => row.id), ["statistics-header"]);
});
