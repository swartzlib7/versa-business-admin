import assert from "node:assert/strict";
import test from "node:test";
import { countCopiedKeys } from "./page-builder-layers";

test("the step counts the stored Rows and Cells that still hold a key from before Elements", () => {
  const body = {
    page_builder: {
      home_sections: [
        { id: "statistics", label: "Statistics", kind: "record", recordType: "statistics", cells: [{ id: "statistics-c1", kind: "record", recordType: "statistics", driver: "statistics-header", pairingId: "e1", renderOutput: "grid-4" }] },
        { id: "blank", label: "Blank", cells: [{ id: "blank-c1", enabled: true }] },
      ],
      canvases: [
        {
          id: "cv-1",
          sections: [{ id: "r1", label: "Row", kind: "empty", cells: [{ id: "r1-c1", kind: "empty" }, { id: "r1-c2", pairingId: "e2", renderOutput: "table" }] }],
        },
      ],
    },
  };
  assert.deepEqual(countCopiedKeys(body), { rows: 2, cells: 2 });
  assert.deepEqual(countCopiedKeys({}), { rows: 0, cells: 0 });
});
