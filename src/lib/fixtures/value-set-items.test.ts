import test from "node:test";
import assert from "node:assert/strict";
import {
  addValueSetItem,
  applyCatalogOverlay,
  deleteValueSetItem,
  exportCatalogLive,
  listValueSetItems,
  listValueSetItemsAll,
  resetCatalog,
  seedValueSetItem,
  updateValueSetItem,
} from "./catalog";

const SET = "document_status";
const SET_ID = "vs-document-status";
const item = (value: string) => listValueSetItemsAll(SET_ID).find((i) => i.api_value === value);

test("a shipped value takes a label and can be hidden; the release's own row is untouched", () => {
  resetCatalog();
  const r = updateValueSetItem(SET, "draft", { label: "Being written", active: false });
  assert.equal(r.ok, true);
  assert.deepEqual({ label: item("draft")?.label, active: item("draft")?.active, edited: item("draft")?.edited }, { label: "Being written", active: false, edited: true });
  assert.equal(listValueSetItems(SET_ID).some((i) => i.api_value === "draft"), false, "hidden: not offered");
  assert.equal(seedValueSetItem(SET, "draft")?.label, "Draft", "the shipped row keeps the shipped label");
});

test("a shipped value keeps its developer value and its place in the order", () => {
  resetCatalog();
  const rename = updateValueSetItem(SET, "draft", { new_api_value: "writing" });
  assert.equal(rename.ok, false);
  assert.equal(!rename.ok && rename.code, "SYSTEM_VALUE");
  const move = updateValueSetItem(SET, "draft", { sort_order: 999 });
  assert.equal(!move.ok && move.code, "SYSTEM_VALUE");
  assert.equal(updateValueSetItem(SET, "draft", { new_api_value: "draft", sort_order: 10, label: "Draft" }).ok, true, "sending what it already has is not a change");
  assert.equal(item("draft")?.edited, undefined);
});

test("putting the shipped label and Offered back clears the mark", () => {
  resetCatalog();
  updateValueSetItem(SET, "sent", { label: "Mailed" });
  assert.equal(item("sent")?.edited, true);
  updateValueSetItem(SET, "sent", { label: "Sent" });
  assert.equal(item("sent")?.edited, undefined);
});

test("a new release keeps a changed label and Offered, and nothing else", () => {
  resetCatalog();
  updateValueSetItem(SET, "draft", { label: "Being written" });
  updateValueSetItem(SET, "viewed", { active: false });
  addValueSetItem(SET, { api_value: "on_hold", label: "On hold" });
  const saved = JSON.parse(JSON.stringify(exportCatalogLive().valueSetItems)) as ReturnType<typeof exportCatalogLive>["valueSetItems"];
  // What an older release stored for a value nobody changed here, and a stale order on a changed one.
  const stale = saved.map((i) => (i.api_value === "paid" && i.value_set_id === SET_ID ? { ...i, label: "Paid (old wording)" } : i.api_value === "draft" && i.value_set_id === SET_ID ? { ...i, sort_order: 5 } : i));
  resetCatalog();
  applyCatalogOverlay({ valueSetItems: stale, systemSeedWins: true });
  assert.deepEqual({ label: item("draft")?.label, sort: item("draft")?.sort_order, edited: item("draft")?.edited }, { label: "Being written", sort: 10, edited: true });
  assert.equal(item("viewed")?.active, false, "a hidden shipped value stays hidden");
  assert.equal(item("paid")?.label, "Paid", "an unchanged shipped value follows the release");
  assert.equal(item("on_hold")?.label, "On hold", "a value added here is kept");
  resetCatalog();
});

test("a shipped value is not deleted; one added here is", () => {
  resetCatalog();
  const shipped = deleteValueSetItem(SET, "draft");
  assert.equal(!shipped.ok && shipped.code, "SYSTEM_VALUE");
  addValueSetItem(SET, { api_value: "on_hold", label: "On hold" });
  assert.equal(deleteValueSetItem(SET, "on_hold").ok, true);
  resetCatalog();
});
