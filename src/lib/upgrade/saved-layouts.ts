/**
 * Fields that releases 1.0.12 to 1.0.23 added to a type, put on the layouts an install had saved
 * before them (1.0.37, state_upgradability.md §11.8).
 *
 * A saved layout lists its own fields, so a field a release adds does not show on it. Until
 * 1.0.36 these five additions were made every time a saved layout was read and never written
 * back. Now the step `saved-layout-additions` makes them once and saves the layout. A field the
 * operator already placed (even with Visible off) is never added again.
 *
 * A release that adds a field which must show on saved layouts adds its own step; nothing does
 * this on read. Everything here goes when no install can be older than 1.0.37.
 */
import { DOCUMENTS_OBJECTS } from "@/lib/catalog/documents-objects";
import type { LayoutConfig, LayoutField } from "@/lib/catalog/layout-storage";


/**
 * 1.0.23: a layout saved before its type had Documents & Photos gets a Documents section at
 * the end, unless the operator placed the field. To keep it off a form, untick it there
 * (Visible off): a placed field is never added again.
 */
const DOCUMENTS_OBJECT_SET = new Set<string>(DOCUMENTS_OBJECTS);
function ensureDocuments(config: LayoutConfig): LayoutConfig {
  if (!DOCUMENTS_OBJECT_SET.has(config.objectApiName) || config.layoutType === "list") return config;
  if (config.sections.some((s) => s.fields.some((f) => f.api_name === "documents"))) return config;
  const field: LayoutField = { api_name: "documents", label: "Documents & Photos", visible: true, span: 1 };
  return { ...config, sections: [...config.sections, { id: "sec-documents", label: "Documents", columns: 1, fields: [field] }] };
}

/**
 * 1.0.21: layouts saved before statistics had a Time zone get it right after Start
 * datetime (or at the end of the Frequency section), unless the operator placed it.
 */
function ensureStatTimeZone(config: LayoutConfig): LayoutConfig {
  if (config.objectApiName !== "statistics" || config.layoutType === "list") return config;
  if (config.sections.some((s) => s.fields.some((f) => f.api_name === "time_zone"))) return config;
  const field: LayoutField = { api_name: "time_zone", label: "Time zone", visible: true, span: 1 };
  const withStart = config.sections.find((s) => s.fields.some((f) => f.api_name === "start_datetime"));
  const target = withStart ?? config.sections.find((s) => s.label === "Frequency" || s.id.includes("frequency"));
  if (!target) return config;
  return {
    ...config,
    sections: config.sections.map((s) => {
      if (s.id !== target.id) return s;
      const fields = [...s.fields];
      const at = fields.findIndex((f) => f.api_name === "start_datetime");
      fields.splice(at < 0 ? fields.length : at + 1, 0, field);
      return { ...s, fields };
    }),
  };
}

/**
 * 1.0.14: layouts saved before statistics could be fed from records get a
 * Source section at the end, unless the operator already placed any of its
 * fields.
 */
const STAT_SOURCE_FIELDS: Array<[string, string]> = [
  ["source_record_type", "Source record type"],
  ["source_read_from", "Read from"],
  ["source_record_id", "Source record"],
  ["source_date_field", "Date field"],
  ["source_value_field", "Value field"],
  ["source_filter_field", "Only lines where"],
  ["source_filter_value", "equals"],
  ["source_filter_field_2", "And only where"],
  ["source_filter_value_2", "equals"],
];

function ensureStatSourceSection(config: LayoutConfig): LayoutConfig {
  if (config.objectApiName !== "statistics" || config.layoutType === "list") return config;
  const used = new Set(config.sections.flatMap((s) => s.fields.map((f) => f.api_name)));
  if (STAT_SOURCE_FIELDS.some(([api]) => used.has(api))) {
    // 1.0.15: a 1.0.14 Source section gets Read from after Source record type.
    if (used.has("source_read_from")) return config;
    return {
      ...config,
      sections: config.sections.map((s) => {
        const at = s.fields.findIndex((f) => f.api_name === "source_record_type");
        if (at < 0) return s;
        const fields = [...s.fields];
        fields.splice(at + 1, 0, { api_name: "source_read_from", label: "Read from", visible: true, span: 1 });
        return { ...s, fields };
      }),
    };
  }
  return {
    ...config,
    sections: [
      ...config.sections,
      {
        id: "sec-stat-source",
        label: "Source",
        columns: 2,
        fields: STAT_SOURCE_FIELDS.map(([api_name, label]) => ({ api_name, label, visible: true, span: 1 })),
      },
    ],
  };
}

/**
 * 1.0.12: layouts saved before the Period target existed get Period target and
 * Target per step at the end of their Frequency section (same rule as Scale
 * Name above). A layout without a Frequency section is left alone.
 */
function ensureStatTargetFields(config: LayoutConfig): LayoutConfig {
  if (config.objectApiName !== "statistics" || config.layoutType === "list") return config;
  const used = new Set(config.sections.flatMap((s) => s.fields.map((f) => f.api_name)));
  const missing: LayoutField[] = (
    [
      ["period_target", "Period target"],
      ["slot_target", "Target per step"],
    ] as const
  )
    .filter(([api]) => !used.has(api))
    .map(([api_name, label]) => ({ api_name, label, visible: true, span: 1 }));
  if (!missing.length) return config;
  const frequency = config.sections.find(
    (s) => s.label === "Frequency" || s.id.includes("frequency"),
  );
  if (!frequency) return config;
  return {
    ...config,
    sections: config.sections.map((s) =>
      s.id === frequency.id ? { ...s, fields: [...s.fields, ...missing] } : s,
    ),
  };
}

function ensureStatScaleNameOnly(config: LayoutConfig): LayoutConfig {
  if (config.objectApiName !== "statistics") return config;
  const used = new Set(config.sections.flatMap((s) => s.fields.map((f) => f.api_name)));
  if (used.has("scale_name")) return config;
  const field: LayoutField = {
    api_name: "scale_name",
    label: "Scale Name",
    visible: true,
    span: 1,
  };
  const scale = config.sections.find(
    (s) => s.label === "Scale" || s.id.includes("scale"),
  );
  if (!scale) return config;
  return {
    ...config,
    sections: config.sections.map((s) =>
      s.id === scale.id ? { ...s, fields: [field, ...s.fields] } : s,
    ),
  };
}

/** A saved layout with every addition it is missing. Returns the layout it was given when none is. */
export function withAdditions(config: LayoutConfig): LayoutConfig {
  return ensureDocuments(ensureStatTimeZone(ensureStatSourceSection(ensureStatTargetFields(ensureStatScaleNameOnly(config)))));
}

/** The step: every saved layout gets the additions it is missing, and is saved. */
export async function addToSavedLayouts(): Promise<string | void> {
  const { exportLayoutConfigs, saveLayoutConfig } = await import("@/lib/catalog/layout-storage");
  let changed = 0;
  for (const config of exportLayoutConfigs()) {
    const next = withAdditions(config);
    if (next === config) continue;
    saveLayoutConfig(next);
    changed += 1;
  }
  // Stored before the step is recorded as done.
  if (changed) await (await import("@/lib/catalog/install-durable")).flushDurableCatalog();
  return changed ? `${changed} saved layout(s) now hold the fields releases 1.0.12 to 1.0.23 added.` : undefined;
}
