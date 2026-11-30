/**
 * The Rendering Drivers: how records are painted (state_page_builder.md "The three layers").
 * One released driver per record type. Everything about display is declared here, in code: the
 * Render outputs a driver can paint, whether it pages, and which selections it can show. An
 * Element says which records; a Cell says which of these display options it uses.
 * Spatial Twin, Cells, and the visitor canvas all read this list.
 *
 * Touchpoints: docs/production/state/state_page_builder.md (PB-53)
 */

export type DriverRenderOutput = {
  id: string;
  label: string;
  tiles?: number;
};

export type ElementSelectionMode = "one" | "filter" | "all";

export type DriverCatalogEntry = {
  id: string;
  label: string;
  /** The ways it can paint. A Cell picks one (its Render output); the first is the default. */
  outputs: DriverRenderOutput[];
  /** The record type it paints, or `*` for every type. */
  recordType: string;
  compatibleTypes: string[];
  /** The selections an Element may make for it. */
  elementModes: ElementSelectionMode[];
  /** It paints in pages: a Cell then has a Page and a Pagination on display setting. */
  supportsPagination?: boolean;
  description?: string;
};

export const STAT_GRAPH_OUTPUTS: DriverRenderOutput[] = [
  { id: "grid-1", label: "Grid 1", tiles: 1 },
  { id: "grid-2", label: "Grid 2", tiles: 2 },
  { id: "grid-4", label: "Grid 4", tiles: 4 },
  { id: "grid-8", label: "Grid 8", tiles: 8 },
  { id: "grid-12", label: "Grid 12", tiles: 12 },
];

export const GRAPH_LAYOUTS = [1, 2, 4, 8, 12] as const;
export type GraphLayout = (typeof GRAPH_LAYOUTS)[number];

function entry(
  id: string,
  label: string,
  recordType: string,
  outputs: DriverRenderOutput[],
  extra: Partial<DriverCatalogEntry> & { elementModes: ElementSelectionMode[] },
): DriverCatalogEntry {
  const compatible =
    extra.compatibleTypes ?? (recordType === "*" ? ["*"] : [recordType]);
  return {
    id,
    label,
    outputs,
    recordType,
    compatibleTypes: compatible,
    supportsPagination: extra.supportsPagination,
    description: extra.description,
    elementModes: extra.elementModes,
  };
}

export const DRIVER_RENDER_CATALOG: Record<string, DriverCatalogEntry> = {
  "page-header": entry("page-header", "Page header", "page", [
    { id: "html-block", label: "HTML block" },
    { id: "record-card", label: "Record card" },
  ], {
    elementModes: ["one"],
    description: "Header paint for a Pages record.",
  }),
  "statistics-header": entry("statistics-header", "Statistics header", "statistics", STAT_GRAPH_OUTPUTS, {
    // One statistic per Element: the graph is that statistic's own lines.
    elementModes: ["one"],
    supportsPagination: true,
    description: "One Statistics header and its lines, paged in the same grid as the Spatial Twin.",
  }),
  "inspection-header": entry("inspection-header", "Inspections & Reports", "inspection_report", [
    { id: "tickets", label: "Table" },
  ], {
    elementModes: ["one", "filter", "all"],
    description: "Inspections and reports as a table.",
  }),
  "integration-header": entry("integration-header", "Integration", "vendor_integration", [
    { id: "table", label: "Table" },
  ], {
    elementModes: ["one", "filter", "all"],
    description: "Integrations in a table with the vendor and its logo.",
  }),
  "schedule-header": entry("schedule-header", "Schedule", "schedule", [
    { id: "board", label: "Board" },
  ], {
    elementModes: ["one", "filter", "all"],
    description: "A calendar board of planned points on the frequency spectrum.",
  }),
  "project-header": entry("project-header", "Project", "executive_project", [
    { id: "table", label: "Table" },
    { id: "cards", label: "Cards" },
    { id: "gantt", label: "Gantt" },
  ], {
    elementModes: ["one", "filter", "all"],
    description: "Projects as a table with task counts, as cards that open the tasks, or as a Gantt chart of the tasks.",
  }),
  "transaction-header": entry("transaction-header", "Transaction", "treasury_transaction", [
    { id: "job-money", label: "Job and money" },
  ], {
    elementModes: ["one"],
    description: "One job: the estimate, the invoice, the vendor bills matched to its lines, the lines and the margin.",
  }),
  "asset-header": entry("asset-header", "Asset", "treasury_records_assets_materiel", [
    { id: "asset-card", label: "Asset card" },
  ], {
    elementModes: ["one", "filter", "all"],
    description: "An asset with its details, document names, and its latest vehicle mileage log.",
  }),
  "org-board-header": entry("org-board-header", "Organization board", "*", [
    { id: "org-records", label: "Divisions and records" },
  ], {
    elementModes: ["filter", "all"],
    compatibleTypes: ["*"],
    description: "The divisions as columns, each with its hats (and who holds them) and records.",
  }),
  "location-header": entry("location-header", "Location", "location", [
    { id: "location-card", label: "Location Card" },
    { id: "location-map", label: "Location with Map" },
  ], {
    elementModes: ["one"],
    description: "A location card, or the same card with a map.",
  }),
  "contact-header": entry("contact-header", "Contact", "contact", [
    { id: "signup-form", label: "Sign-up form" },
  ], {
    elementModes: ["all"],
    description: "Email sign-up. Each sign-up saves a public Contact.",
  }),
};

export const PAIRABLE_DRIVER_IDS = [
  "page-header",
  "statistics-header",
  "location-header",
  "integration-header",
  "schedule-header",
  "inspection-header",
  "project-header",
  "contact-header",
  "transaction-header",
  "asset-header",
  "org-board-header",
] as const;

/** The released driver that paints a record type ("" when none does). */
export function catalogIdForType(recordType: string): string | undefined {
  const type = recordType.trim();
  return type ? Object.values(DRIVER_RENDER_CATALOG).find((row) => row.recordType === type)?.id : undefined;
}

/** What canvas-slot-drivers.tsx paints for a driver and a Render output ("" when there is no driver). */
export function paintKind(codeKey: string | undefined, renderOutput?: string): string {
  if (!codeKey) return "";
  const out = renderOutput || "";
  if (codeKey === "page-header") return out === "record-card" ? "record-card" : "html-block";
  if (codeKey === "statistics-header") return "stat-graph";
  if (codeKey === "location-header") return "location-card";
  if (codeKey === "integration-header") return "integration-table";
  if (codeKey === "schedule-header") return "schedule-board";
  if (codeKey === "inspection-header") return "inspection-tickets";
  if (codeKey === "project-header") return out === "cards" ? "project-cards" : out === "gantt" ? "project-gantt" : "project-table";
  if (codeKey === "transaction-header") return "job-money";
  if (codeKey === "asset-header") return "asset-card";
  if (codeKey === "org-board-header") return "org-records";
  if (codeKey === "contact-header") return "signup-form";
  return codeKey;
}

export function driverEntry(driver?: string): DriverCatalogEntry | undefined {
  return driver ? DRIVER_RENDER_CATALOG[driver] : undefined;
}

export function outputsForDriver(driver?: string): DriverRenderOutput[] {
  return driverEntry(driver)?.outputs ?? [{ id: "default", label: driver || "Default" }];
}

export function defaultOutputId(driver?: string): string {
  return outputsForDriver(driver)[0]?.id ?? "default";
}

export function outputIdFromTiles(tiles: number): string {
  return `grid-${tiles}`;
}

export function tilesFromOutputId(id?: string | null): GraphLayout {
  if (!id) return 1;
  const n = Number.parseInt(id.replace(/^grid-/, ""), 10);
  return (GRAPH_LAYOUTS as readonly number[]).includes(n) ? (n as GraphLayout) : 1;
}

export function isKnownOutput(driver: string | undefined, outputId: string | undefined): boolean {
  if (!outputId) return false;
  return outputsForDriver(driver).some((row) => row.id === outputId);
}

