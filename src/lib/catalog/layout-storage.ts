/**
 * Layout configuration storage for I5.6.32 Slice 3.
 * Stores form layout configurations per Record Type.
 */

import { getDefaultLayout, listFieldDefinitions, type LayoutDefinition } from '@/lib/fixtures/catalog';
import { DOCUMENTS_OBJECTS } from '@/lib/catalog/documents-objects';
import { normalizeLayoutColumns, type LayoutColumnCount } from '@/lib/catalog/layout-grid';

export type LayoutSection = {
  id: string;
  label: string;
  columns: LayoutColumnCount;
  fields: LayoutField[];
};

export type LayoutField = {
  api_name: string;
  label: string;
  visible: boolean;
  span: number;
};

export type LayoutConfig = {
  objectApiName: string;
  layoutType: 'detail' | 'edit' | 'list';
  sections: LayoutSection[];
};

const LAYOUT_LIVE_KEY = "__versaLayoutConfigsLive__";

function layoutConfigMap(): Map<string, LayoutConfig> {
  const g = globalThis as Record<string, unknown>;
  const existing = g[LAYOUT_LIVE_KEY] as Map<string, LayoutConfig> | undefined;
  if (existing) return existing;
  const next = new Map<string, LayoutConfig>();
  g[LAYOUT_LIVE_KEY] = next;
  return next;
}

type LayoutHook = () => void;
type LayoutHooks = { hydrate: LayoutHook; persist: LayoutHook };
const LAYOUT_HOOKS_KEY = "__versaLayoutDurableHooks__";

export function installLayoutDurableHooks(hooks: LayoutHooks): void {
  (globalThis as Record<string, unknown>)[LAYOUT_HOOKS_KEY] = hooks;
}

function layoutHooks(): LayoutHooks | null {
  return (
    ((globalThis as Record<string, unknown>)[LAYOUT_HOOKS_KEY] as LayoutHooks | null) ??
    null
  );
}

function ensureLayoutsHydrated(): void {
  layoutHooks()?.hydrate();
}

function persistLayouts(): void {
  layoutHooks()?.persist();
}

export function exportLayoutConfigs(): LayoutConfig[] {
  return [...layoutConfigMap().values()];
}

export function applyLayoutOverlay(overlay: { layoutConfigs?: LayoutConfig[] }): void {
  layoutConfigMap().clear();
  for (const config of overlay.layoutConfigs ?? []) {
    if (!config?.objectApiName || !config.layoutType) continue;
    layoutConfigMap().set(getLayoutKey(config.objectApiName, config.layoutType), config);
  }
}

function getLayoutKey(objectApiName: string, layoutType: string): string {
  return `${objectApiName}:${layoutType}`;
}

/** Catalog seed layout (same one the zone form uses when nothing is saved). */
function catalogDefaultToConfig(
  objectApiName: string,
  layoutType: 'detail' | 'edit' | 'list',
): LayoutConfig | undefined {
  const seed = getDefaultLayout(objectApiName, layoutType);
  if (!seed) return undefined;
  const byApi = new Map(listFieldDefinitions(objectApiName).map((f) => [f.api_name, f]));
  const sections = seed.body.sections
    .map((sec) => ({
      id: sec.id,
      label: sec.label,
      columns: normalizeLayoutColumns(sec.columns),
      fields: sec.fields
        .map((api) => {
          const fd = byApi.get(api);
          if (!fd) return null;
          return {
            api_name: fd.api_name,
            label: fd.label,
            visible: true,
            span: 1,
          };
        })
        .filter((f): f is LayoutField => f != null),
    }))
    .filter((sec) => sec.fields.length > 0);
  if (!sections.length) return undefined;
  return { objectApiName, layoutType, sections };
}

/**
 * Save a layout configuration for a specific object and layout type.
 */
export function saveLayoutConfig(config: LayoutConfig): LayoutConfig {
  ensureLayoutsHydrated();
  const key = getLayoutKey(config.objectApiName, config.layoutType);
  layoutConfigMap().set(key, config);
  persistLayouts();
  return config;
}

/**
 * Saved overlay if one exists; otherwise the catalog seed used at runtime.
 */
function ensureStatScaleName(config: LayoutConfig): LayoutConfig {
  return ensureDocuments(ensureStatTimeZone(ensureStatSourceSection(ensureStatTargetFields(ensureStatScaleNameOnly(config)))));
}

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

export function getLayoutConfig(
  objectApiName: string,
  layoutType: 'detail' | 'edit' | 'list'
): LayoutConfig | undefined {
  ensureLayoutsHydrated();
  const key = getLayoutKey(objectApiName, layoutType);
  const raw = layoutConfigMap().get(key) ?? catalogDefaultToConfig(objectApiName, layoutType);
  return raw ? ensureStatScaleName(raw) : undefined;
}

/**
 * Saved overlays for an object, plus catalog defaults for any type not saved.
 */
export function getAllLayoutConfigs(objectApiName: string): LayoutConfig[] {
  ensureLayoutsHydrated();
  const configs: LayoutConfig[] = [];
  const have = new Set<string>();
  for (const [key, config] of layoutConfigMap().entries()) {
    if (key.startsWith(`${objectApiName}:`)) {
      configs.push(ensureStatScaleName(config));
      have.add(config.layoutType);
    }
  }
  for (const layoutType of ['detail', 'edit', 'list'] as const) {
    if (have.has(layoutType)) continue;
    const seed = catalogDefaultToConfig(objectApiName, layoutType);
    if (seed) configs.push(seed);
  }
  return configs;
}

/**
 * Delete a layout configuration.
 */
export function deleteLayoutConfig(
  objectApiName: string,
  layoutType: 'detail' | 'edit' | 'list'
): boolean {
  ensureLayoutsHydrated();
  const key = getLayoutKey(objectApiName, layoutType);
  const removed = layoutConfigMap().delete(key);
  if (removed) persistLayouts();
  return removed;
}

/**
 * Clear all layout configurations (for testing/reset).
 */
export function clearAllLayoutConfigs(): void {
  layoutConfigMap().clear();
}

/**
 * Convert a LayoutConfig to a LayoutDefinition for catalog integration.
 */
export function layoutConfigToDefinition(config: LayoutConfig): LayoutDefinition {
  const sections = config.sections.map((sec) => ({
    id: sec.id,
    label: sec.label,
    columns: sec.columns,
    fields: sec.fields.filter((f) => f.visible).map((f) => f.api_name),
  }));

  return {
    id: `lay-${config.objectApiName}-${config.layoutType}-custom`,
    object_api_name: config.objectApiName,
    api_name: `${config.objectApiName}_${config.layoutType}_custom`,
    label: `${config.objectApiName} ${config.layoutType} (custom)`,
    layout_type: config.layoutType,
    version: 1,
    body: { sections },
    is_default: false,
  };
}
