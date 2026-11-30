import assert from "node:assert/strict";
import test from "node:test";
import { cellHasElement, clearCellBinding, ensureRowCells, patchRowCell, swapCellBindings, type PageBuilderSection } from "./page-builder";

/** A Row as a release before 1.0.38 stored it: the Row and its Cells carry a copy of the Element. */
const stored = {
  id: "projects",
  label: "Projects",
  kind: "record",
  recordType: "executive_project",
  driver: "project-header",
  columns: 2,
  cells: [
    { id: "projects-c1", enabled: true, kind: "record", recordType: "executive_project", recordMode: "all", driver: "project-header", pairingId: "e1", renderOutput: "gantt" },
    { id: "projects-c2", enabled: true, kind: "empty", renderOutput: "table", showPager: false },
  ],
} as unknown as PageBuilderSection;

test("a Cell holds its Element and how it is displayed, and nothing else", () => {
  const row = ensureRowCells(stored);
  assert.deepEqual(row.cells?.[0], { id: "projects-c1", enabled: true, pairingId: "e1", renderOutput: "gantt" });
  // An empty Cell has no display settings: they belong to a placement.
  assert.deepEqual(row.cells?.[1], { id: "projects-c2", enabled: true });
  assert.equal(cellHasElement(row.cells?.[0]), true);
  assert.equal(cellHasElement(row.cells?.[1]), false);
});

test("moving an Element to another Cell takes its display settings along", () => {
  const row = patchRowCell(ensureRowCells(stored), 0, { pageNumber: 3, showPager: false });
  const { from } = swapCellBindings(row, 0, row, 1);
  assert.deepEqual(from.cells?.[0], { id: "projects-c1", enabled: true });
  assert.deepEqual(from.cells?.[1], { id: "projects-c2", enabled: true, pairingId: "e1", renderOutput: "gantt", pageNumber: 3, showPager: false });
});

test("removing the Element leaves an empty Cell with its id and On/Off", () => {
  const row = clearCellBinding(patchRowCell(ensureRowCells(stored), 0, { enabled: false }), 0);
  assert.deepEqual(row.cells?.[0], { id: "projects-c1", enabled: false });
});
