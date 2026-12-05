/**
 * Upgrade step `saved-layouts-1-0-46` (state_payee_payments_project_costs.md §4.1, A2 and A3).
 *
 * A saved layout lists its own fields, so a field a release adds does not show on it. 1.0.46 adds
 * Project to Production Runs and Cost of shipment to Transactions. An install that saved a detail
 * or edit layout for one of those types before 1.0.46 gets the field on it here, once, right after
 * the field it belongs with. A field the operator already placed (even with Visible off) is never
 * added again. Nothing does this when a layout is read.
 *
 * A release that adds a field which must show on saved layouts adds a row to its own list and its
 * own step. This one goes when no install can be older than 1.0.46.
 */
import type { LayoutConfig, LayoutField } from "@/lib/catalog/layout-storage";

/** A field a release added to a shipped type, and the field it goes after on a saved layout. */
export type AddedField = { object: string; api_name: string; label: string; after: string };

export const ADDED_IN_1_0_46: AddedField[] = [
  { object: "production_run", api_name: "project_id", label: "Project", after: "location_id" },
  { object: "treasury_transaction", api_name: "shipment_id", label: "Cost of shipment", after: "project_id" },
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

/** The step: every saved layout gets the fields 1.0.46 added to its type, and is saved. */
export async function addFieldsOf1046ToSavedLayouts(): Promise<string | void> {
  const { exportLayoutConfigs, saveLayoutConfig } = await import("@/lib/catalog/layout-storage");
  let changed = 0;
  for (const config of exportLayoutConfigs()) {
    const next = withAddedFields(config, ADDED_IN_1_0_46);
    if (next === config) continue;
    saveLayoutConfig(next);
    changed += 1;
  }
  if (!changed) return;
  // Stored before the step is recorded as done.
  await (await import("@/lib/catalog/install-durable")).flushDurableCatalog();
  return `${changed} saved layout(s) now hold the fields 1.0.46 added (Project on Production Runs, Cost of shipment on Transactions).`;
}
