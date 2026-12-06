import assert from "node:assert/strict";
import test from "node:test";
(globalThis as Record<string, unknown>).__versaSampleDataHydrated__ = true;

const catalog = () => import("@/lib/fixtures/catalog");

test("every hidden field and picklist value that ships says why: retired or internal", async () => {
  const { unmarkedHidden } = await import("./lifecycle");
  assert.deepEqual(unmarkedHidden(), [], "a hidden shipped definition needs `retired: { in, use }` or `internal: \"why\"` (state_upgradability.md §11)");
});

test("nothing a release removed is shipped again under the same name", async () => {
  const { listSeedFieldDefinitions, listSeedValueSetItems, listAllValueSets } = await catalog();
  const { listRecordTypes } = await import("@/lib/fixtures/record-types");
  const { REMOVED_FIELDS, REMOVED_RECORD_TYPES, REMOVED_VALUES, REMOVED_VALUE_SETS, isRemovedField } = await import("./removed");
  const seed = new Set(listSeedFieldDefinitions().map((f) => `${f.object_api_name}.${f.api_name}`));
  assert.deepEqual(REMOVED_FIELDS.filter((f) => seed.has(`${f.object}.${f.api_name}`)), []);
  const types = new Set(listRecordTypes().map((t) => t.api_name));
  assert.deepEqual(REMOVED_RECORD_TYPES.filter((t) => types.has(t.api_name)), []);
  const sets = new Map(listAllValueSets().map((v) => [v.id, v.api_name]));
  const values = new Set(listSeedValueSetItems().map((i) => `${sets.get(i.value_set_id)}=${i.api_value}`));
  assert.deepEqual(REMOVED_VALUES.filter((v) => values.has(`${v.value_set}=${v.api_value}`)), []);
  const setNames = new Set(listAllValueSets().map((v) => v.api_name));
  assert.deepEqual(REMOVED_VALUE_SETS.filter((v) => setNames.has(v.api_name)), []);
  assert.equal(isRemovedField("cycle_strip", "created_at"), true, "a removed record type takes every field with it");
  assert.equal(isRemovedField("page_element", "driver"), true);
  assert.equal(isRemovedField("executive_policy", "owner_id"), false);
});

test("a removed definition does not come back out of the install's stored catalog", async () => {
  const { applyCatalogOverlay, resetCatalog, listAllFieldDefinitionsEverywhere, listSeedFieldDefinitions, listValueSetItemsAll } = await catalog();
  const template = listSeedFieldDefinitions().find((f) => f.object_api_name === "executive_policy" && f.api_name === "name")!;
  const stored = (object: string, api_name: string, extra: Record<string, unknown> = {}) => ({ ...template, id: `x-${object}-${api_name}`, object_api_name: object, api_name, label: api_name, active: false, ...extra });
  resetCatalog();
  applyCatalogOverlay({
    fields: [
      stored("executive_policy", "summary"),
      stored("cycle_strip", "created_at"),
      stored("communication_report", "ticket_subject"), // the type's old name is folded first
      stored("executive_policy", "c_reviewed_by", { is_system: false, active: true }),
      // 1.0.39: fields removed after an install stored their definitions do not come back either.
      stored("production_shipment", "line_unit", { active: false }),
      stored("schedule", "integration_id", { active: false }),
    ],
    valueSets: [
      { id: "vs-page-element-driver", api_name: "page_element_driver", label: "Element driver", description: "" },
      { id: "vs-page-element-kind", api_name: "page_element_kind", label: "Element kind", description: "" },
    ],
    valueSetItems: [
      { id: "vsi-phs-contact", value_set_id: "vs-public-html-slot", api_value: "contacts", label: "Contacts", sort_order: 30, active: false },
      { id: "vsi-ped-cycle", value_set_id: "vs-page-element-driver", api_value: "cycle-strip", label: "Cycle Strip", sort_order: 10, active: true },
      { id: "vsi-pek-feature", value_set_id: "vs-page-element-kind", api_value: "feature", label: "Feature", sort_order: 10, active: true },
    ],
  });
  const keys = new Set(listAllFieldDefinitionsEverywhere().map((f) => `${f.object_api_name}.${f.api_name}`));
  assert.equal(keys.has("executive_policy.summary"), false);
  assert.equal(keys.has("cycle_strip.created_at"), false);
  assert.equal(keys.has("inspection_report.ticket_subject"), false);
  assert.equal(keys.has("executive_policy.c_reviewed_by"), true, "a field made on the install stays");
  assert.equal(keys.has("production_shipment.line_unit"), false);
  assert.equal(keys.has("schedule.integration_id"), false);
  assert.equal(listValueSetItemsAll("vs-public-html-slot").some((i) => i.api_value === "contacts"), false);
  // A removed picklist goes with its values.
  const { listAllValueSets } = await catalog();
  assert.equal(listAllValueSets().some((v) => v.api_name === "page_element_driver" || v.api_name === "page_element_kind"), false);
  assert.equal(listValueSetItemsAll("vs-page-element-driver").length, 0);
  // Unless a field made on this install still uses it: then the install's copy stays.
  resetCatalog();
  applyCatalogOverlay({
    fields: [stored("executive_policy", "c_shown_as", { is_system: false, active: true, data_type: "picklist", value_set_api_name: "page_element_kind" })],
    valueSets: [{ id: "vs-page-element-kind", api_name: "page_element_kind", label: "Element kind", description: "" }],
    valueSetItems: [{ id: "vsi-pek-feature", value_set_id: "vs-page-element-kind", api_value: "feature", label: "Feature", sort_order: 10, active: true }],
  });
  assert.equal(listAllValueSets().some((v) => v.api_name === "page_element_kind"), true);
  assert.equal(listValueSetItemsAll("vs-page-element-kind").length, 1);
  resetCatalog();
});

test("the report sorts what is hidden into retired, internal and hidden on this install", async () => {
  const { resetCatalog, retireFieldDefinition } = await catalog();
  const { lifecycleReport } = await import("./lifecycle");
  resetCatalog();
  let report = lifecycleReport();
  const retired = (object: string, api: string) => report.retired.find((r) => r.object === object && r.api_name === api);
  assert.ok(report.removed.some((r) => r.kind === "field" && r.object === "driver_pairing" && r.api_name === "record_mode"));
  // 1.0.39: what two open addresses nothing called had kept is removed, with what was retired and unused.
  for (const key of ["statistics.unit", "page.slot", "user.bio", "user.department_id", "executive_project.owner", "schedule.integration_id", "driver_pairing.render_option", "render_driver.bind_shape", "production_shipment.line_unit"]) {
    const [object, api] = key.split(".");
    assert.equal(retired(object, api), undefined, `${key} is no longer retired`);
    assert.ok(report.removed.some((r) => r.kind === "field" && r.object === object && r.api_name === api && r.removed_in === "1.0.39"), `${key} is in the removed list`);
  }
  assert.equal(report.removed.filter((r) => r.kind === "value_set" && r.removed_in === "1.0.39").length, 7);
  // Retired: the Quote value, which saved transactions still show; and (1.0.49, OI-48) what Exchange
  // carried from the AGi Organization module that the integration engine never used; and (1.0.51)
  // a Location's Organization and Primary address, now bridges to each organization that uses it.
  assert.deepEqual(report.retired.map((r) => `${r.object}.${r.api_name}`).sort(), [
    "document_kind.quote",
    "exchange_origin.agent",
    "exchange_origin.integration",
    "exchange_origin.user",
    "exchange_status.sync-done",
    "exchange_status.sync-failed",
    "location.is_primary",
    "location.organization_id",
    "organization.org_type",
    "vendor_exchange.replicate",
    "vendor_exchange.source_organization_id",
    "vendor_exchange.target_organization_id",
  ]);
  assert.ok(!retired("vendor_exchange", "replicate")?.read_by, "nothing reads it: ready to remove");
  assert.match(retired("location", "organization_id")?.use ?? "", /Related box/);
  assert.match(retired("document_kind", "quote")?.read_by ?? "", /Quote/);
  assert.equal(retired("document_kind", "quote")?.kind, "value");
  assert.deepEqual(report.internal.map((r) => `${r.object}.${r.api_name}`).sort(), ["print_template.shipped_hash", "statistics.status"]);
  assert.deepEqual(report.hidden_here, []);
  assert.ok(report.removed.some((r) => r.kind === "record_type" && r.api_name === "cycle_strip"));
  assert.ok(report.removed.some((r) => r.kind === "field" && r.object === "render_driver" && r.api_name === "recipe_key"));
  // 1.0.45: every step there was is older than the oldest version (1.0.43) and deleted. 1.0.46 has the first since.
  assert.deepEqual(report.steps.map((s) => `${s.key}:${s.since}:${s.done}`), ["saved-layouts-1-0-46:1.0.46:false", "saved-layouts-1-0-47:1.0.47:false", "line-groups-1-0-49:1.0.49:false", "saved-layouts-1-0-50:1.0.50:false", "location-organizations-1-0-51:1.0.51:false", "organization-lists-1-0-53:1.0.53:false"]);
  assert.equal(report.oldest_upgrade_from, "1.0.43");
  // A shipped field an admin hides in Records Editor is the install's choice, not a leftover.
  assert.equal(retireFieldDefinition("location", "notes").ok, true);
  report = lifecycleReport();
  assert.deepEqual(report.hidden_here.map((r) => `${r.object}.${r.api_name}:${r.shipped}`), ["location.notes:true"]);
  resetCatalog();
});

test("upgrade steps: unique keys, in release order, and none older than the stated oldest version", async () => {
  const { UPGRADE_STEPS, OLDEST_UPGRADE_FROM, stepsPastTheFloor } = await import("@/lib/upgrade/steps");
  const { compareVersions } = await import("@/lib/upgrade/versions");
  assert.equal(new Set(UPGRADE_STEPS.map((s) => s.key)).size, UPGRADE_STEPS.length);
  for (let i = 1; i < UPGRADE_STEPS.length; i++) assert.ok(compareVersions(UPGRADE_STEPS[i - 1].since, UPGRADE_STEPS[i].since) <= 0, `${UPGRADE_STEPS[i].key} is out of order`);
  const step = (key: string, since: string) => ({ key, since, what: "", run: async () => {} });
  assert.deepEqual(stepsPastTheFloor("1.0.43", [step("a", "1.0.41"), step("b", "1.0.43"), step("c", "1.0.44")]).map((s) => s.key), ["a", "b"]);
  // A step no install can still need is deleted, with its code.
  assert.deepEqual(stepsPastTheFloor(OLDEST_UPGRADE_FROM).map((s) => s.key), [], "delete these steps and the code only they call");
  assert.ok(compareVersions("1.0.9", "1.0.36") < 0 && compareVersions("1.0.36", "1.0.36") === 0 && compareVersions("0.7", "1.0.0") < 0);
});

test("1.0.45: the deleted steps an install never finished are named, and their keys go once it is past them", async () => {
  const { unfinishedFloorSteps, stepsDoneToKeep, olderThanTheFloor } = await import("@/lib/upgrade/steps");
  const floor = (await import("@/lib/upgrade/floor.json")).default;
  assert.equal(floor.version, "1.0.43");
  assert.equal(floor.steps.length, 15);
  // Older than the oldest version: refused before this is asked.
  assert.equal(olderThanTheFloor("1.0.42-r1"), true);
  assert.equal(olderThanTheFloor("1.0.43-r1"), false);
  assert.equal(olderThanTheFloor(null), false, "no catalog stored yet: a new install");
  // An install from 1.0.43 or 1.0.44 must have done every step those releases had.
  assert.deepEqual(unfinishedFloorSteps("1.0.43-r1", floor.steps), []);
  assert.deepEqual(unfinishedFloorSteps("1.0.44-r1", floor.steps.filter((key) => key !== "old-names" && key !== "backup-schedule")), ["old-names", "backup-schedule"]);
  assert.deepEqual(unfinishedFloorSteps("1.0.43-r1", []), floor.steps);
  // A new install, and one already started on a release without them, has nothing to finish.
  assert.deepEqual(unfinishedFloorSteps(null, []), []);
  assert.deepEqual(unfinishedFloorSteps("1.0.45-r1", []), []);
  assert.deepEqual(unfinishedFloorSteps("1.0.46-r1", []), []);
  // The keys stay while the install's stored stamp is from a release that had the steps
  // (`npm run db:migrate` still reads them), and go on the first start after that.
  assert.deepEqual(stepsDoneToKeep("1.0.43-r1", floor.steps), floor.steps);
  assert.deepEqual(stepsDoneToKeep("1.0.45-r1", floor.steps), []);
  assert.deepEqual(stepsDoneToKeep("1.0.43-r1", [...floor.steps, "never-a-step"]), floor.steps);
  const later = [{ key: "later-step", since: "1.0.46", what: "", run: async () => {} }];
  assert.deepEqual(stepsDoneToKeep("1.0.46-r1", [...floor.steps, "later-step"], later), ["later-step"]);
});
