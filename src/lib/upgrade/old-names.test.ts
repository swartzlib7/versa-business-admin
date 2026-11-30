import assert from "node:assert/strict";
import test from "node:test";
import { DRIVER_RENDER_CATALOG, isKnownOutput } from "@/lib/public/render-drivers";
import { getRecordType } from "@/lib/fixtures/record-types";
import { OLD_RECORD_TYPES, renameInOverlay, renameInSiteSettings, renameOldDriver } from "./old-names";

(globalThis as Record<string, unknown>).__versaSampleDataHydrated__ = true;

test("every old name lands on something this release has", () => {
  for (const [old, now] of Object.entries(OLD_RECORD_TYPES)) {
    assert.ok(getRecordType(now), `${old} → ${now} is a record type`);
    assert.equal(getRecordType(old), undefined, `${old} is not a record type any more`);
  }
  for (const key of ["html-block", "record-card", "stat-graph", "header-card", "header-line-stats", "lines-list", "line-card", "contacts-cards"]) {
    for (const type of [undefined, "page", "statistics", "inspection_report", "location"]) {
      const renamed = renameOldDriver(key, type);
      assert.ok(renamed && DRIVER_RENDER_CATALOG[renamed.id], `${key} (${type}) → ${renamed?.id}`);
      assert.ok(isKnownOutput(renamed.id, renamed.output), `${key} (${type}) → ${renamed.id} · ${renamed.output}`);
    }
  }
  assert.equal(renameOldDriver("page-header"), null, "today's driver names are left alone");
});

test("stored site settings: old type, row, driver and menu names become today's; the rest is untouched", () => {
  const stored = {
    brand_name: "Acme",
    public_menu_order: ["/#metrics", "/#knowledge", "/#statistics", "/p/about"],
    public_menu_enabled: ["/#support"],
    page_builder: {
      home_section_order: ["facets", "metrics", "contact"],
      home_sections: [
        { id: "metrics", label: "Statistics", kind: "record", recordType: "environment_stat", cells: [{ id: "metrics-c1", kind: "record", recordType: "environment_stat", driver: "stat-graph" }] },
        { id: "support", label: "Support", cells: [{ id: "support-c1", kind: "record", recordType: "communication_report", driver: "header-card" }] },
        { id: "facets", label: "Facets", cells: [{ id: "facets-c1", kind: "feature", driver: "home:facets" }] },
      ],
      canvases: [
        {
          id: "about",
          sections: [
            { id: "r1", label: "Row", cells: [
              { id: "r1-c1", kind: "record", recordType: "public_html", driver: "html-block", recordId: "p1" },
              { id: "r1-c2", kind: "record", recordType: "page", driver: "page-header", renderOutput: "record-card", pairingId: "e1" },
              { id: "r1-c3", kind: "record", recordType: "location", driver: "contacts-cards", renderOutput: "location-map" },
            ] },
          ],
        },
      ],
    },
  };
  const next = renameInSiteSettings(stored) as typeof stored;
  assert.deepEqual(next.public_menu_order, ["/#statistics", "/#knowledge", "/p/about"], "renamed, and not twice");
  assert.deepEqual(next.public_menu_enabled, ["/#inspections-reports"]);
  assert.deepEqual(next.page_builder.home_section_order, ["facets", "statistics", "contacts"]);
  const [stats, support, facets] = next.page_builder.home_sections as Array<Record<string, unknown> & { cells: Array<Record<string, unknown>> }>;
  assert.equal(stats.id, "statistics");
  assert.equal(stats.recordType, "statistics");
  assert.deepEqual(stats.cells[0], { id: "metrics-c1", kind: "record", recordType: "statistics", driver: "statistics-header", renderOutput: "grid-1" });
  assert.equal(support.id, "inspections-reports");
  assert.deepEqual(support.cells[0], { id: "support-c1", kind: "record", recordType: "inspection_report", driver: "inspection-header", renderOutput: "tickets" });
  assert.deepEqual(facets.cells[0], { id: "facets-c1", kind: "feature" }, "a built-in home block's driver goes");
  const cells = (next.page_builder.canvases[0].sections[0] as { cells: Array<Record<string, unknown>> }).cells;
  assert.deepEqual(cells[0], { id: "r1-c1", kind: "record", recordType: "page", driver: "page-header", recordId: "p1", renderOutput: "html-block" });
  assert.deepEqual(cells[1], stored.page_builder.canvases[0].sections[0].cells[1], "today's names are left as they are");
  assert.deepEqual(cells[2], { id: "r1-c3", kind: "record", recordType: "location", driver: "location-header", renderOutput: "location-map" }, "a chosen Render output is kept");
  assert.equal(next.brand_name, "Acme");
  // Settings that hold no old name come back as the same object: nothing to write.
  assert.equal(renameInSiteSettings(next), next);
});

test("a stored catalog from before 1.0.37: old type names are renamed and a layout saved for one is dropped", () => {
  const stored = {
    seed_pack: "1.0.16-r1",
    fields: [{ id: "f1", object_api_name: "environment_stat", api_name: "region" }, { id: "f2", object_api_name: "location", api_name: "x" }],
    layouts: [{ id: "l1", object_api_name: "public_html" }],
    recordTypes: [{ id: "rt-environment_stat", api_name: "environment_stat", object_api_name: "environment_stat" }, { id: "rt-x", api_name: "custom_x" }],
    layoutConfigs: [{ objectApiName: "environment_stat", layoutType: "edit" }, { objectApiName: "statistics", layoutType: "edit" }],
  };
  const next = renameInOverlay(stored);
  assert.deepEqual(next.fields.map((f) => f.object_api_name), ["statistics", "location"]);
  assert.equal(next.layouts[0].object_api_name, "page");
  assert.deepEqual(next.recordTypes, [{ id: "rt-environment_stat", api_name: "statistics", object_api_name: "statistics" }, { id: "rt-x", api_name: "custom_x" }]);
  assert.deepEqual(next.layoutConfigs, [{ objectApiName: "statistics", layoutType: "edit" }]);
  // One this release wrote is not looked at again.
  const current = { ...stored, seed_pack: "1.0.37-r1" };
  assert.equal(renameInOverlay(current), current);
});
