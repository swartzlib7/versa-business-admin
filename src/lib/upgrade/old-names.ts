/**
 * Names from before 1.0.0, and Page Builder driver names from before 1.0.3, rewritten once where
 * an install still stores them (1.0.37, state_upgradability.md §11.8).
 *
 * Until 1.0.36 these were folded every time a stored value was read (catalog/name-aliases.ts and
 * foldLegacyDriver, about seventy call sites), and never written back. Now the stored value is
 * rewritten and the reads take it as it is. Three places hold such names:
 *
 * 1. The site settings (canvases, the home page rows, the public menu). They are renamed as they
 *    are read from the database while the step `old-names` is not recorded (site-settings.ts),
 *    so nothing ever sees an old name in memory; the step then saves them.
 * 2. The stored catalog (a custom field or a type stored under an old type name, and layouts saved
 *    for one). Renamed when a stored catalog older than 1.0.37 is laid over the release's
 *    (install-durable.ts), which is also the start that writes it back.
 * 3. Five record fields that hold a record type's name. The step rewrites them.
 *
 * Everything here goes when no install can be older than 1.0.37 (OLDEST_UPGRADE_FROM): the step,
 * this file, and the two calls named above.
 */
import { compareVersions } from "@/lib/upgrade/versions";

export const OLD_NAMES_STEP = "old-names";

/** Record type names until 0.7 → since 1.0.0. */
export const OLD_RECORD_TYPES: Record<string, string> = {
  environment_stat: "statistics",
  public_html: "page",
  communication_report: "inspection_report",
};

/** Home page row ids (also the `/#id` of a menu entry). */
const OLD_HOME_SECTIONS: Record<string, string> = {
  metrics: "statistics",
  support: "inspections-reports",
  contact: "contacts",
};

/** Driver names from before Elements (1.0.3) → the driver, and the Render output that paints the same. */
const OLD_DRIVERS: Record<string, { id: string; output: string }> = {
  "html-block": { id: "page-header", output: "html-block" },
  "record-card": { id: "page-header", output: "record-card" },
  "stat-graph": { id: "statistics-header", output: "grid-1" },
  "header-card": { id: "statistics-header", output: "grid-1" },
  "header-line-stats": { id: "statistics-header", output: "grid-1" },
  "lines-list": { id: "statistics-header", output: "grid-1" },
  "line-card": { id: "statistics-header", output: "grid-1" },
  "contacts-cards": { id: "location-header", output: "location-card" },
};

/** The five record fields that hold a record type's name: [record type, field]. */
const TYPE_NAME_FIELDS: Array<[string, string]> = [
  ["render_driver", "compatible_record_type"],
  ["driver_pairing", "target_record_type"],
  ["print_template", "target_record_type"],
  ["statistics", "source_record_type"],
  ["vendor_integration", "flow_record_type"],
];

function renameType(value: string): string {
  return OLD_RECORD_TYPES[value] ?? value;
}

/** An old driver name on a Cell → today's driver and output. null: not an old name. */
export function renameOldDriver(driver: string, recordType?: string): { id: string; output: string } | null {
  const base = OLD_DRIVERS[driver];
  if (!base) return null;
  // Inspections & Reports has one driver and one output: every old name for that type lands on it.
  if (recordType === "inspection_report") return { id: "inspection-header", output: "tickets" };
  if (driver === "record-card" && recordType === "statistics") return { id: "statistics-header", output: "grid-1" };
  return base;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function unique(list: string[]): string[] {
  return [...new Set(list.filter(Boolean))];
}

/** A Row or a Cell, and the Cells under it: old type and driver names become today's. */
function renameBinding(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(renameBinding);
  if (!isObject(node)) return node;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) next[key] = renameBinding(value);
  if (typeof next.recordType === "string") next.recordType = renameType(next.recordType);
  if (typeof next.driver === "string") {
    const driver = next.driver.trim();
    // "home:…" named a built-in home page block. Those Cells are empty since 1.0.36.
    if (driver.startsWith("home:")) delete next.driver;
    else {
      const renamed = renameOldDriver(driver, typeof next.recordType === "string" ? next.recordType : undefined);
      if (renamed) {
        next.driver = renamed.id;
        if (typeof next.renderOutput !== "string" || !next.renderOutput.trim()) next.renderOutput = renamed.output;
      }
    }
  }
  return next;
}

const SETTINGS_RENAMED_KEY = "__vbaOldNamesInSettings__";

/** The settings as read from the database, renamed; notes for the step's log line that they held an old name. */
export function renameSettingsOnRead(body: Record<string, unknown>): Record<string, unknown> {
  const next = renameInSiteSettings(body);
  if (next !== body) (globalThis as Record<string, unknown>)[SETTINGS_RENAMED_KEY] = true;
  return next;
}

/** The site settings as stored → the same with today's names. Returns the body it was given when nothing changes. */
export function renameInSiteSettings(body: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...body };
  for (const key of ["public_menu_order", "public_menu_enabled"] as const) {
    const list = body[key];
    if (!Array.isArray(list)) continue;
    next[key] = unique(
      list.filter((href): href is string => typeof href === "string").map((href) => {
        const id = href.startsWith("/#") ? href.slice(2) : "";
        return OLD_HOME_SECTIONS[id] ? `/#${OLD_HOME_SECTIONS[id]}` : href;
      }),
    );
  }
  if (isObject(body.page_builder)) {
    const pb = renameBinding(body.page_builder) as Record<string, unknown>;
    if (Array.isArray(pb.home_section_order)) {
      pb.home_section_order = unique(
        pb.home_section_order.filter((id): id is string => typeof id === "string").map((id) => OLD_HOME_SECTIONS[id] ?? id),
      );
    }
    if (Array.isArray(pb.home_sections)) {
      pb.home_sections = pb.home_sections.map((row) =>
        isObject(row) && typeof row.id === "string" && OLD_HOME_SECTIONS[row.id] ? { ...row, id: OLD_HOME_SECTIONS[row.id] } : row,
      );
    }
    next.page_builder = pb;
  }
  return JSON.stringify(next) === JSON.stringify(body) ? body : next;
}

type OverlayLike = {
  seed_pack?: string;
  fields?: Array<{ object_api_name: string }>;
  layouts?: Array<{ object_api_name: string }>;
  recordTypes?: Array<{ api_name: string; object_api_name?: string }>;
  layoutConfigs?: Array<{ objectApiName: string }>;
};

/**
 * A stored catalog last written by a release before 1.0.37 → the same with today's type names.
 * A layout saved for an old type name is dropped: nothing has read it since 1.0.0, and the type
 * has shown the layout saved under today's name, or the release's, ever since.
 */
export function renameInOverlay<T extends OverlayLike>(overlay: T): T {
  if (compareVersions(String(overlay.seed_pack ?? "0"), "1.0.37") >= 0) return overlay;
  return {
    ...overlay,
    fields: overlay.fields?.map((row) => ({ ...row, object_api_name: renameType(row.object_api_name) })),
    layouts: overlay.layouts?.map((row) => ({ ...row, object_api_name: renameType(row.object_api_name) })),
    recordTypes: overlay.recordTypes?.map((row) => ({
      ...row,
      api_name: renameType(row.api_name),
      ...(row.object_api_name ? { object_api_name: renameType(row.object_api_name) } : {}),
    })),
    layoutConfigs: overlay.layoutConfigs?.filter((config) => !OLD_RECORD_TYPES[config?.objectApiName]),
  };
}

/** The step: save the renamed site settings and rewrite the record fields that hold a type name. */
export async function carryOldNames(): Promise<string | void> {
  // Memory already holds today's names (they were renamed as the settings were read), and the
  // step runner writes the settings back when it records a step.
  const settingsChanged = (globalThis as Record<string, unknown>)[SETTINGS_RENAMED_KEY] === true;
  const { adapter } = await import("@/lib/data/adapter");
  const { touchRecordFieldDb } = await import("@/lib/db/records-store");
  let fields = 0;
  if (adapter.listRecords) {
    for (const [type, field] of TYPE_NAME_FIELDS) {
      for (const record of await adapter.listRecords({ type_api_name: type })) {
        const value = String(record.data?.[field] ?? "").trim();
        if (!OLD_RECORD_TYPES[value]) continue;
        await touchRecordFieldDb(record.id, field, OLD_RECORD_TYPES[value]);
        fields += 1;
      }
    }
  }
  if (!settingsChanged && !fields) return;
  return [
    settingsChanged ? "the site settings (canvases, home page rows, public menu) now hold today's names" : "",
    fields ? `${fields} record field(s) that named a record type by its old name now hold today's` : "",
  ]
    .filter(Boolean)
    .join("; ") + ".";
}
