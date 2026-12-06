import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_ENTRIES, INITIAL_SECTIONS } from "@/lib/fixtures/glossary-terms";
import { FUNCTION_ENTRIES, FUNCTION_SECTIONS_AFTER_MONEY, FUNCTION_SECTIONS_BEFORE_MONEY } from "@/lib/fixtures/glossary-functions";
import { listAllFieldDefinitions } from "@/lib/fixtures/catalog";
import { PRINT_PACK } from "@/lib/print/pack-templates";

const sections = [...FUNCTION_SECTIONS_BEFORE_MONEY, ...FUNCTION_SECTIONS_AFTER_MONEY];

test("1.0.48: every Glossary section and entry has an id of its own, and every entry a section", () => {
  const sectionIds = INITIAL_SECTIONS.map((s) => s.id);
  assert.equal(new Set(sectionIds).size, sectionIds.length, "section ids");
  const entryIds = INITIAL_ENTRIES.map((e) => e.id);
  assert.deepEqual(entryIds.filter((id, i) => entryIds.indexOf(id) !== i), [], "entry ids");
  assert.deepEqual(INITIAL_ENTRIES.filter((e) => !sectionIds.includes(e.sectionId)).map((e) => e.id), []);
});

test("1.0.48: the sections of the newer functions are there, each with entries, in plain sentences", () => {
  assert.deepEqual(sections.map((s) => s.id), ["records", "jobs", "paying", "stock", "making", "shipments", "printing", "statistics", "integrations", "related", "keeping"]);
  for (const s of sections) {
    const own = FUNCTION_ENTRIES.filter((e) => e.sectionId === s.id);
    assert.ok(own.length >= 5, `${s.name} has ${own.length} entries`);
    const names = own.map((e) => e.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, `${s.name}: one entry per word`);
  }
  for (const e of FUNCTION_ENTRIES) {
    assert.ok(e.definition.length >= 30 && e.definition.endsWith("."), `${e.name}: a sentence`);
    assert.ok(!/[—–]/.test(e.definition) && !/\b(OI-\d+|api_name|src\/)\b/.test(e.definition), `${e.name}: no dashes, item numbers or code paths`);
  }
  // Money on a project sits between the jobs and paying people.
  const order = INITIAL_SECTIONS.map((s) => s.id);
  assert.ok(order.indexOf("jobs") < order.indexOf("money") && order.indexOf("money") < order.indexOf("paying"));
});

test("1.0.48: an entry named after a field or a print template uses the name the release ships", () => {
  const labels = new Set(["treasury_transaction", "organization", "production_run", "production_shipment", "production_product"].flatMap((t) => listAllFieldDefinitions(t).filter((f) => f.active !== false).map((f) => f.label)));
  for (const word of ["Document kind", "Counterparty", "Issuer", "Unit cost", "Markup %", "Cost total", "Margin", "Vendor bill", "Actual cost", "Allocated", "Cost of shipment", "Payee kind", "Tax form", "Rate", "Payment reference", "Withhold %", "Withheld", "Paid out", "Total cost", "Ship from", "Ship to", "Backordered", "Ordered", "Stock unit", "Made here"]) {
    assert.ok(FUNCTION_ENTRIES.some((e) => e.name === word), `the Glossary has "${word}"`);
    assert.ok(labels.has(word), `a shipped field is labelled "${word}"`);
  }
  for (const word of ["Payment Voucher", "Packing Slip"]) {
    assert.ok(FUNCTION_ENTRIES.some((e) => e.name === word) && PRINT_PACK.some((t) => t.name === word), word);
  }
});
