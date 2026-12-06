import test from "node:test";
import assert from "node:assert/strict";
import { applyCatalogOverlay, exportCatalogLive, listSeedFieldDefinitions, resetCatalog, updateFieldDefinition } from "./catalog";
import { applyRecordTypeOverlay, exportRecordTypesLive, getRecordType, resetRecordTypes, updateRecordType } from "./record-types";

// 1.0.55 (OI-30): what an install changed on a shipped type or field outlasts a new release.

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const field = (object: string, name: string) => exportCatalogLive().fields.find((f) => f.object_api_name === object && f.api_name === name);
const shippedField = (object: string, name: string) => listSeedFieldDefinitions().find((f) => f.object_api_name === object && f.api_name === name);

test("a shipped type remembers which attributes this install changed, and forgets one put back", () => {
  resetRecordTypes();
  const was = getRecordType("event");
  assert.ok(was?.is_system && was.show_as_tab);
  updateRecordType("event", { show_as_tab: false, label: "Happenings" });
  assert.deepEqual(getRecordType("event")?.edited, ["label", "show_as_tab"]);
  updateRecordType("event", { label: was.label });
  assert.deepEqual(getRecordType("event")?.edited, ["show_as_tab"]);
  updateRecordType("event", { show_as_tab: true });
  assert.equal(getRecordType("event")?.edited, undefined);
  resetRecordTypes();
});

test("a new release keeps a shipped type's changed attributes, and nothing else of the stored copy", () => {
  resetRecordTypes();
  const shipped = copy(getRecordType("event"));
  updateRecordType("event", { show_as_tab: false });
  // What an older release stored: a description nobody changed here, and an unmarked label on another type.
  const stored = copy(exportRecordTypesLive().recordTypes).map((t) => (t.api_name === "event" ? { ...t, description: "Old wording" } : t.api_name === "schedule" ? { ...t, label: "Old label" } : t));
  resetRecordTypes();
  applyRecordTypeOverlay({ recordTypes: stored, systemSeedWins: true });
  assert.equal(getRecordType("event")?.show_as_tab, false, "the tab this install turned off stays off");
  assert.deepEqual(getRecordType("event")?.edited, ["show_as_tab"]);
  assert.equal(getRecordType("event")?.description, shipped?.description, "the rest follows the release");
  assert.notEqual(getRecordType("schedule")?.label, "Old label", "an unmarked difference is the release's to set");
  resetRecordTypes();
});

test("a start that is not a new release takes the stored type whole, marks and all", () => {
  resetRecordTypes();
  updateRecordType("event", { label: "Happenings" });
  const stored = copy(exportRecordTypesLive().recordTypes);
  resetRecordTypes();
  applyRecordTypeOverlay({ recordTypes: stored });
  assert.equal(getRecordType("event")?.label, "Happenings");
  assert.deepEqual(getRecordType("event")?.edited, ["label"]);
  resetRecordTypes();
});

test("a shipped field remembers its changed attributes; a new release keeps them and nothing else", () => {
  resetCatalog();
  const shipped = shippedField("event", "kind");
  assert.ok(shipped?.is_system);
  const r = updateFieldDefinition("event", "kind", { label: "Sort of event", active: false });
  assert.equal(r.ok, true);
  assert.deepEqual(field("event", "kind")?.edited, ["label", "active"]);
  const stored = copy(exportCatalogLive().fields).map((f) => (f.object_api_name === "event" && f.api_name === "kind" ? { ...f, data_type: "text" as const } : f.object_api_name === "event" && f.api_name === "occurs_at" ? { ...f, label: "Old label" } : f));
  resetCatalog();
  applyCatalogOverlay({ fields: stored, systemSeedWins: true });
  const now = field("event", "kind");
  assert.deepEqual({ label: now?.label, active: now?.active, edited: now?.edited }, { label: "Sort of event", active: false, edited: ["label", "active"] });
  assert.equal(now?.data_type, shipped?.data_type, "what the field is follows the release");
  assert.equal(field("event", "occurs_at")?.label, shippedField("event", "occurs_at")?.label, "an unmarked difference is the release's to set");
  assert.equal(field("event", "occurs_at")?.edited, undefined);
  resetCatalog();
});

test("a shipped field put back to the release's loses its mark", () => {
  resetCatalog();
  const shipped = shippedField("event", "kind");
  updateFieldDefinition("event", "kind", { label: "Sort of event" });
  updateFieldDefinition("event", "kind", { label: shipped?.label });
  assert.equal(field("event", "kind")?.edited, undefined);
  resetCatalog();
});

test("a field the release retires is hidden even where the install had shown it", () => {
  resetCatalog();
  const retired = listSeedFieldDefinitions().find((f) => f.is_system && f.retired && f.active === false);
  assert.ok(retired, "the release ships at least one retired field");
  // An install that had changed whether the field shows, stored before the release retired it.
  const stored = copy(exportCatalogLive().fields).map((f) => (f.object_api_name === retired.object_api_name && f.api_name === retired.api_name ? { ...f, active: true, label: "Mine", edited: ["label", "active"] } : f));
  applyCatalogOverlay({ fields: stored, systemSeedWins: true });
  const now = field(retired.object_api_name, retired.api_name);
  assert.equal(now?.active, false);
  assert.equal(now?.label, "Mine", "its label is still the install's");
  resetCatalog();
});
