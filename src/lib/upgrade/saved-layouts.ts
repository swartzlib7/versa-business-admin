/**
 * Upgrade steps `saved-layouts-1-0-46`, `saved-layouts-1-0-47` and `saved-layouts-1-0-50`
 * (state_payee_payments_project_costs.md §4.1, A2 and A3; §4.2, B2 and B6; OI-64).
 *
 * A saved layout lists its own fields, so a field a release adds does not show on it. 1.0.46 adds
 * Project to Production Runs and Cost of shipment to Transactions. An install that saved a detail
 * or edit layout for one of those types before 1.0.46 gets the field on it here, once, right after
 * the field it belongs with. A field the operator already placed (even with Visible off) is never
 * added again. Nothing does this when a layout is read.
 *
 * 1.0.47 adds six fields to Transactions (Payment reference, Period from, Period to, Withhold %,
 * Withheld, Paid out). Organizations got fields too, but their form reads the catalog, not a saved
 * layout, so they need no step.
 *
 * A release that adds a field which must show on saved layouts adds its own list and its own step.
 * Each goes when no install can be older than its release.
 */
import type { LayoutConfig, LayoutField } from "@/lib/catalog/layout-storage";

/** A field a release added to a shipped type, and the field it goes after on a saved layout. */
export type AddedField = { object: string; api_name: string; label: string; after: string };

export const ADDED_IN_1_0_46: AddedField[] = [
  { object: "production_run", api_name: "project_id", label: "Project", after: "location_id" },
  { object: "treasury_transaction", api_name: "shipment_id", label: "Cost of shipment", after: "project_id" },
];

/** Each field goes after the one before it, so the six stand in this order after Paid date and Amount. */
export const ADDED_IN_1_0_47: AddedField[] = [
  { object: "treasury_transaction", api_name: "payment_reference", label: "Payment reference", after: "paid_date" },
  { object: "treasury_transaction", api_name: "period_from", label: "Period from", after: "payment_reference" },
  { object: "treasury_transaction", api_name: "period_to", label: "Period to", after: "period_from" },
  { object: "treasury_transaction", api_name: "withhold_pct", label: "Withhold %", after: "amount" },
  { object: "treasury_transaction", api_name: "withheld", label: "Withheld", after: "withhold_pct" },
  { object: "treasury_transaction", api_name: "paid_out", label: "Paid out", after: "withheld" },
];

/**
 * A saved layout with the added fields it is missing: after the field each belongs with, or at the
 * end of the first section when the layout does not hold that one. Returns the layout it was given
 * when nothing is missing. List layouts hold columns and are left alone.
 */
export function withAddedFields(config: LayoutConfig, added: AddedField[]): LayoutConfig {
  if (config.layoutType === "list" || !config.sections.length) return config;
  let next = config;
  for (const add of added) {
    if (add.object !== next.objectApiName) continue;
    if (next.sections.some((s) => s.fields.some((f) => f.api_name === add.api_name))) continue;
    const field: LayoutField = { api_name: add.api_name, label: add.label, visible: true, span: 1 };
    const home = next.sections.find((s) => s.fields.some((f) => f.api_name === add.after)) ?? next.sections[0];
    next = {
      ...next,
      sections: next.sections.map((s) => {
        if (s.id !== home.id) return s;
        const fields = [...s.fields];
        const at = fields.findIndex((f) => f.api_name === add.after);
        fields.splice(at < 0 ? fields.length : at + 1, 0, field);
        return { ...s, fields };
      }),
    };
  }
  return next;
}

/** A field a release gave another label, as a saved layout may still hold the old one. */
export type RenamedField = { object: string; api_name: string; was: string; label: string };

/** 1.0.50 (OI-64): Statistics shipped two fields labelled "equals"; the second filter's is "also equals". */
export const RENAMED_IN_1_0_50: RenamedField[] = [
  { object: "statistics", api_name: "source_filter_value_2", was: "equals", label: "also equals" },
];

/**
 * A saved layout with the new labels of renamed fields. A saved layout keeps its own copy of each
 * field's label. Only a copy that still reads as the release wrote it is changed: one the layout's
 * owner typed over stays. Returns the layout it was given when nothing changes.
 */
export function withRenamedFields(config: LayoutConfig, renamed: RenamedField[]): LayoutConfig {
  const mine = renamed.filter((r) => r.object === config.objectApiName);
  const stale = (f: LayoutField) => mine.find((r) => r.api_name === f.api_name && f.label === r.was);
  if (!mine.length || !config.sections.some((s) => s.fields.some(stale))) return config;
  return { ...config, sections: config.sections.map((s) => ({ ...s, fields: s.fields.map((f) => (stale(f) ? { ...f, label: stale(f)!.label } : f)) })) };
}

/** The step of 1.0.50. */
export async function renameFieldsOf1050OnSavedLayouts(): Promise<string | void> {
  const { exportLayoutConfigs, saveLayoutConfig } = await import("@/lib/catalog/layout-storage");
  let changed = 0;
  for (const config of exportLayoutConfigs()) {
    const next = withRenamedFields(config, RENAMED_IN_1_0_50);
    if (next === config) continue;
    saveLayoutConfig(next);
    changed += 1;
  }
  if (changed) {
    await (await import("@/lib/catalog/install-durable")).flushDurableCatalog();
    return `${changed} saved layout(s) of Statistics now say "also equals" for the second filter's value (it was a second "equals").`;
  }
}

/** Every saved layout gets the fields a release added to its type, and is saved. The number changed. */
async function addToSavedLayouts(added: AddedField[]): Promise<number> {
  const { exportLayoutConfigs, saveLayoutConfig } = await import("@/lib/catalog/layout-storage");
  let changed = 0;
  for (const config of exportLayoutConfigs()) {
    const next = withAddedFields(config, added);
    if (next === config) continue;
    saveLayoutConfig(next);
    changed += 1;
  }
  // Stored before the step is recorded as done.
  if (changed) await (await import("@/lib/catalog/install-durable")).flushDurableCatalog();
  return changed;
}

/** The step of 1.0.46. */
export async function addFieldsOf1046ToSavedLayouts(): Promise<string | void> {
  const changed = await addToSavedLayouts(ADDED_IN_1_0_46);
  if (changed) return `${changed} saved layout(s) now hold the fields 1.0.46 added (Project on Production Runs, Cost of shipment on Transactions).`;
}

/** The step of 1.0.47. */
export async function addFieldsOf1047ToSavedLayouts(): Promise<string | void> {
  const changed = await addToSavedLayouts(ADDED_IN_1_0_47);
  if (changed) return `${changed} saved layout(s) now hold the fields 1.0.47 added to Transactions (Payment reference, Period from, Period to, Withhold %, Withheld, Paid out).`;
}
