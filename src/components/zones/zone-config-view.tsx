"use client";
import type { OrganizationListUse } from "@/lib/organizations/lists";
import type { LookupFilter } from "@/lib/catalog/lookup-filter";
import { isTimeZone } from "@/lib/statistics/time-zone";
import { useInstallTimeZone } from "@/components/shell/site-mode-provider";

import { IssueTokenButton } from "@/components/integrations/issue-token";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ListingBadge } from "@/components/ui/kind-badge";

import { theme } from "@/lib/theme";
import {
  FloatTwinDock,
  SpatialTwinPane,
} from "@/components/zones/spatial-twin-pane";
import { TwinSlotProvider, useTwinSlot } from "@/components/zones/twin-slot-context";
import { ProjectTaskLines } from "@/components/zones/project-task-lines";
import { loadHatWriteup } from "@/components/zones/hat-writeup-preview";
import { projectGanttPreview } from "@/components/zones/project-gantt-preview";
import { projectTaskLines } from "@/lib/records/project-task-lines";
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import { twinFocusNodeId } from "@/lib/zones/spatial-twin";
import { defaultListColumns } from "@/lib/zones/list-columns";
import { isAuditField } from "@/lib/catalog/audit-fields";
import { useSession } from "@/lib/auth/use-session";
import { EntityListing, type ListingField } from "@/components/listing/entity-listing";
import { PageHeader } from "@/components/ui/page-header";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SubTabBar } from "@/components/ui/sub-tab-bar";
import { OrganizationsPanel, OrgListPanel, PrimaryOrgPanel } from "@/components/organizations/organizations-panel";
import { DivisionConfigPanel } from "@/components/zones/element-config-panel";
import { RelatedBox } from "@/components/zones/related-box";
import { bridgeCells, bridgeColumnsOf } from "@/lib/relations/list-columns";
import { LayoutDrivenForm } from "@/components/catalog/layout-driven-form";
import { useSavedRuntimeLayouts } from "@/lib/catalog/use-saved-runtime-layouts";
import { dataTypeToUiKind, helpForField, optionsFromValueSets, type ValueSetOptionSource } from "@/lib/catalog/layout-to-fields";
import { type ListedRecord } from "@/lib/public/driver-pairings";
import {
  driverBreakConfirmBody,
  driverLeavesActive,
  isDriverCodeOwnedField,
  pairingsForDriver,
} from "@/lib/public/render-driver-locks";

async function countDriverPairings(driverId: string): Promise<number> {
  const res = await fetch("/api/records?type=driver_pairing", { credentials: "include" });
  if (!res.ok) return 0;
  const json = (await res.json()) as { data?: ListedRecord[] };
  return pairingsForDriver(json.data ?? [], driverId).length;
}
import type { CatalogDataType } from "@/lib/fixtures/catalog";
// I5.6.35 S-4: statistics capture interception - lines on environment_stat
// headers go through the capture API (ONE validation layer with the REST
// endpoint), not the generic record-lines PATCH path.
import {
  frequencyTypeLabel,
  openSeriesNumber,
  parseStatHeaderConfig,
  usedSlotsInSeries,
  applyStatHeaderChange,
  statValueSteps,
  type StatHeaderConfig,
} from "@/lib/statistics/model";
import {
  formatStamp,
  frequencySlotLabels,
  parseStartDatetime,
  stampForSlot,
  toDatetimeLocalValue,
} from "@/lib/statistics/frequency";
import { formatStatLineValue, isLiveStatField } from "@/lib/statistics/fields";
import { StatGraphPanel } from "@/components/statistics/stat-graph-panel";
import type { StatGraphLine } from "@/components/statistics/stat-graph";
import { hasCalculatedFields, previewCalculations, type CalcFieldLike } from "@/lib/records/calculated-fields";
import { LinkedFromPanel } from "@/components/zones/linked-from-panel";
import { ListTotals } from "@/components/listing/list-totals";
import { MoneyPanel } from "@/components/zones/money-panel";
import { ProductStockPanel } from "@/components/stock/product-stock-panel";
import { StockListPanel } from "@/components/stock/stock-list-panel";
import { fieldGroup, lineGroupKey, mainGroupKey } from "@/lib/records/line-groups";
import { PrintMenu } from "@/components/print/print-menu";
import {
  StatValueCell,
  StatValuesGrid,
  StatValuesModeSwitch,
  useStatValuesMode,
  type StatValueLine,
  type StatValueSave,
} from "@/components/statistics/stat-values-grid";
import { useRecordTypeLabels } from "@/components/catalog/use-record-type-labels";
import { loadPairingTwinPreview } from "@/lib/public/pairing-twin-preview";
import { pairingFieldRequired } from "@/components/catalog/pairing-fields";

function filterLiveCatalogFields<T extends { api_name: string }>(
  objectApiName: string,
  fields: T[],
): T[] {
  if (objectApiName !== "statistics") return fields;
  return fields.filter((f) => isLiveStatField(f.api_name));
}

// #249 Slice E2 (rev E section 2.6): the 7 organization-zone elements are
// divisions; element_config keys on the tab id (element_api_name).
/** Gate 3: these divisions keep named children (Contacts, Messages, …) and do not host a generic Records self-tab. */
const NO_RECORDS_SELF_TAB = new Set([
  "public",
  "communications",
  "dissemination",
  "treasury",
  "production",
  "qualification",
  "executive",
  "custom",
]);

function defaultChildIdForTab(tab: ZoneTab): string {
  if (tab.id === "org-configuration") return "org-organizations";
  if (NO_RECORDS_SELF_TAB.has(tab.id) && tab.children?.[0]) return tab.children[0].id;
  return tab.id;
}

function selfTabLabel(tab: ZoneTab): string {
  if (tab.id === "executive") return "Organizations";
  if (tab.id === "org-configuration") return "Configuration";
  const labels: Record<string, string> = {
    vendor: "Vendors",
    customer: "Customers",
    partner: "Partners",
    branch: "Branches",
    locations: "Locations",
    events: "Events",
    knowledge: "Knowledge",
    schedules: "Schedules",
  };
  return labels[tab.id] ?? "Records";
}

/**
 * I5.6.10 zone config UI pattern (Stephen):
 * - Nested parents synthesize a Configuration sub-tab first (I5.6.9 / 2026-07-22).
 * - Entity surfaces use presentation "listing": polished table + New/Edit,
 *   collapsible form INLINE on the row (Edit) or under header (New) - not modal.
 * - Nested lists (Policy/Projects/Tasks, Product/Service, Records) use listing; parent Configuration is form.
 * Spec: docs/production/state/state_zone_erd.md
 *
 * I5.6.34 (2026-07-24): Stable zone chrome — single sticky container for zone header + primary tabs.
 * Sub-tab strip + description live in a stable position outside the card body (no jump on sub-tab change).
 * No repeated faculty heading inside sub-tab panels.
 */

export type ZoneField = {
  label: string;
  placeholder: string;
  kind?: "text" | "textarea" | "select" | "datetime";
  options?: string[];
};

export type ZoneTab = {
  id: string;
  label: string;
  summary: string;
  fields: ZoneField[];
  relations: { zone: string; label: string; hint: string }[];
  links?: { href: string; label: string }[];
  /** Nested UIs under this tab. Parent self-tab is synthesized first in TabPanel (I5.6.9). */
  children?: ZoneTab[];
  /**
   * form = single-record mock (default for Executive tree).
   * listing = multi-row table + collapsible New form (I5.6.10 default for entity tabs).
   */
  presentation?: "form" | "listing";
  /** Runtime structure mode for dynamic record types (I2). */
  structure?: "list" | "header" | "header_lines";
  /** Column headers for listing tables (defaults derived from fields). */
  listColumns?: string[];
  /** Seed rows for listing mocks. */
  sampleRows?: string[][];
  recordTypeApiName?: string;
  objectApiName?: string;
  parentKind?: string;
  parentApiName?: string;
  /** This tab is the listing. Do not add a sub-tab with the same name. */
  listingOnTab?: boolean;
  /** #248 Slice D (C6): collaboration tabs render organizations of this type. */
  orgListPanel?: "vendor" | "customer" | "partner" | "branch";
  /** 1.0.29: a screen of its own instead of a record listing (Production → Stock). */
  customPanel?: "stock";
};

export type ZoneId = "organization" | "collaboration" | "environment";

export type ZoneConfig = {
  id: ZoneId | "statistics" | "custom-records";
  title: string;
  subtitle: string;
  accent: string;
  accentSoft: string;
  tabs: ZoneTab[];
};

function isHubZone(id: ZoneConfig["id"]): id is ZoneId {
  return id === "organization" || id === "collaboration" || id === "environment";
}

const ORG_CONFIGURATION_TAB: ZoneTab = {
  id: "org-configuration",
  label: "Configuration",
  summary: "Primary Org and appointed staff for this Versa - Business Admin.",
  fields: [],
  relations: [],
};

function makeSelfPanel(tab: ZoneTab): ZoneTab {
  return {
    id: tab.id,
    label: selfTabLabel(tab),
    summary: tab.summary,
    fields: tab.fields,
    relations: tab.relations,
    orgListPanel: tab.orgListPanel,
    links: [
      ...(tab.links ?? []),
      { href: `/records-editor?parent=${tab.parentKind}:${tab.parentApiName}`, label: "record types" },
    ],
    ...(tab.recordTypeApiName
      ? {
          structure: tab.structure,
          presentation: tab.presentation,
          listColumns: tab.listColumns,
          recordTypeApiName: tab.recordTypeApiName,
          objectApiName: tab.objectApiName,
          parentKind: tab.parentKind,
          parentApiName: tab.parentApiName,
        }
      : {
          presentation: undefined,
          listColumns: undefined,
        }),
    sampleRows: undefined,
  };
}

/**
 * 1.0.26: open a record on another tab of this zone (Create shipment on an invoice opens the
 * new shipment under Production → Shipments). False when no tab here lists that type.
 */
const OpenRecordContext = createContext<((typeApiName: string, recordId: string) => boolean) | null>(null);

function zoneSubTabs(tab: ZoneTab): ZoneTab[] {
  if (tab.listingOnTab) return [];
  if (tab.id === "org-configuration") {
    return [
      {
        id: "org-organizations",
        label: "Organizations",
        summary: "Organizations in this Versa - Business Admin.",
        fields: [],
        relations: [],
        sampleRows: undefined,
      },
      { ...tab, label: "Configuration", sampleRows: undefined },
    ];
  }
  const hideRecordsSelf = NO_RECORDS_SELF_TAB.has(tab.id);
  const selfPanel = makeSelfPanel(tab);
  if (hideRecordsSelf) return tab.children?.length ? tab.children : [];
  if (!tab.children?.length) return [selfPanel];
  return [selfPanel, ...tab.children];
}

function organizationTabs(config: ZoneConfig): ZoneTab[] {
  if (config.id !== "organization") return config.tabs;
  const base = config.tabs.filter((t) => t.id !== "org-configuration");
  return [...base, ORG_CONFIGURATION_TAB];
}

function FieldMock({
  label,
  placeholder,
  kind = "text",
  options,
  value,
  onChange,
}: ZoneField & {
  value?: string;
  onChange?: (v: string) => void;
}) {
  const base =
    "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
  const controlled = value !== undefined;
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {kind === "textarea" ? (
        <textarea
          className={cn(base, "min-h-[72px] resize-y")}
          placeholder={placeholder}
          value={controlled ? value : undefined}
          defaultValue={controlled ? undefined : ""}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        />
      ) : kind === "select" ? (
        <select
          className={base}
          value={controlled ? value : undefined}
          defaultValue={controlled ? undefined : ""}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {(options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <input
          className={base}
          placeholder={placeholder}
          value={controlled ? value : undefined}
          defaultValue={controlled ? undefined : ""}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        />
      )}
    </label>
  );
}

function RelationsCard({
  relations,
}: {
  relations: ZoneTab["relations"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Relationships</CardTitle>
        <p className="text-sm text-muted-foreground">
          Connect this element across zones (keystone ERD pattern).
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {relations.map((r) => (
          <div
            key={r.label + r.zone}
            className="rounded-lg border border-border bg-muted/20 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{r.label}</span>
              <Badge variant="secondary" className="font-normal">
                {r.zone}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{r.hint}</p>
          </div>
        ))}
        {relations.length === 0 && (
          <p className="text-sm text-muted-foreground">No relations defined yet.</p>
        )}
      </CardContent>
    </Card>
  );
}

/** I5.6.11 — zone entity tabs use shared EntityListing (parity with Users). */
/** `own`: values the list shows that are not fields of the record (1.0.51: the names its bridges join it to). Never part of a save. */
type ZoneListRow = { id: string; cells: Record<string, string>; own?: Record<string, string> };

/** J4: filter a field list by header_lines placement. role "header" keeps
 *  header-placed + unassigned (default) fields; "list" keeps list-placed +
 *  unassigned. Explicit opposite placement is excluded. */
function filterByZoneRole<T extends { zoneRole?: "header" | "list" | null }>(
  fields: T[],
  role: "header" | "list",
): T[] {
  // L2: on header_lines, migration guarantees every field is exactly header or
  // list (never null), so this enforces strict separation. Pure Header/List
  // types keep null zoneRole, so they must be included (all fields belong to
  // that single mode).
  return fields.filter((f) => f.zoneRole == null || f.zoneRole === role);
}

function ListingPanel({
  panel,
  accent,
  headerRecordId: headerRecordIdProp,
  onHeaderRecord,
  viewMode = "lines",
  onRowOpen,
  expandedRowId,
  onExpandedRowChange,
  renderExpandedRow,
  expandedEditing = false,
  onRowEdit,
  onRowCancelEdit,
  selectedRowId = null,
  onRowSelect,
  suppressTwinPreview = false,
  allowCreate = true,
  lineGroup,
}: {
  panel: ZoneTab;
  accent: string;
  headerRecordId?: string | null;
  onHeaderRecord?: (id: string | null) => void;
  /** #185 Slice A (rev E section 7.3): "instances" renders the header-instance
   *  list (list view of list-to-detail); "lines" renders the lines table of
   *  the bound header record (I2 default). */
  viewMode?: "instances" | "lines";
  /** #185 Slice A: row-click detail navigation (instances view only). */
  onRowOpen?: (recordId: string) => void;
  expandedRowId?: string | null;
  onExpandedRowChange?: (id: string | null) => void;
  renderExpandedRow?: (recordId: string) => ReactNode;
  expandedEditing?: boolean;
  onRowEdit?: (recordId: string) => void;
  onRowCancelEdit?: () => void;
  selectedRowId?: string | null;
  onRowSelect?: (recordId: string) => void;
  /** When a header form is also publishing the twin preview, skip this listing. */
  suppressTwinPreview?: boolean;
  allowCreate?: boolean;
  /** 1.0.29: the lines group this table shows (an extra group, e.g. a Product's Units); empty = the main lines. */
  lineGroup?: string;
}) {
  const installZone = useInstallTimeZone();
  const { preview, setPreview, bumpLines, linesEpoch } = useTwinSlot();
  const publishesTwin =
    panel.recordTypeApiName === "statistics" ||
    panel.recordTypeApiName === "driver_pairing" ||
    panel.recordTypeApiName === "executive_project" ||
    panel.recordTypeApiName === "executive_hat";

  useEffect(() => {
    return () => {
      if (!suppressTwinPreview && publishesTwin) {
        setPreview(null);
      }
    };
  }, [publishesTwin, setPreview, suppressTwinPreview]);
  type CatalogField = {
    api_name: string;
    label: string;
    data_type: string;
    value_set_api_name?: string | null;
    active?: boolean;
    is_required?: boolean;
    zone_role?: "header" | "list" | null;
    show_in_column?: boolean;
    is_secret?: boolean;
    lookup_object_api_name?: string | null;
    default_value?: string | null;
    line_group?: string | null;
  };

  const isDynamic = !!panel.recordTypeApiName;
  // 1.0.29 (line-groups.ts): on a type with several tables of lines, the main group's key (null =
  // one table only). This table shows and edits its own group's lines; the others are kept and
  // sent back unchanged with every save (a save replaces all of a record's lines).
  const [groupMain, setGroupMain] = useState<string | null>(null);
  const otherLinesRef = useRef<Array<{ id: string; line_group?: string; data: Record<string, string> }>>([]);
  const splitLines = useCallback(
    <L extends { id: string; line_group?: string | null; data?: Record<string, string> }>(lines: L[]): L[] => {
      if (groupMain === null) {
        otherLinesRef.current = [];
        return lines;
      }
      const mine = lineGroup || groupMain;
      const own: L[] = [];
      const other: Array<{ id: string; line_group?: string; data: Record<string, string> }> = [];
      for (const ln of lines) {
        if (lineGroupKey({ line_group: ln.line_group ?? undefined }, groupMain) === mine) own.push(ln);
        else other.push({ id: ln.id, line_group: ln.line_group ?? undefined, data: ln.data ?? {} });
      }
      otherLinesRef.current = other;
      return own;
    },
    [groupMain, lineGroup],
  );
  /** The other groups' lines as stored now (another table on the page may have just saved them). */
  const freshOtherLines = useCallback(
    async (recordId: string): Promise<Array<{ id: string; line_group?: string; data: Record<string, string> }>> => {
      if (groupMain === null) return [];
      const res = await fetch("/api/records/" + recordId, { credentials: "include" });
      if (!res.ok) return otherLinesRef.current;
      const json = await res.json();
      splitLines(((json.data?.lines ?? []) as Array<{ id: string; line_group?: string; data?: Record<string, string> }>));
      return otherLinesRef.current;
    },
    [groupMain, splitLines],
  );
  const objectApiName = panel.objectApiName || panel.recordTypeApiName || "";
  const [catalogFields, setCatalogFields] = useState<CatalogField[]>([]);
  const [valueSets, setValueSets] = useState<ValueSetOptionSource[]>([]);
  const [statHeader, setStatHeader] = useState<StatHeaderConfig | null>(null);
  const runtime = useSavedRuntimeLayouts(
    isDynamic ? objectApiName : "",
    isDynamic ? catalogFields : undefined,
  );
  const [fieldsLoading, setFieldsLoading] = useState(false);
  // The Render output being looked at in an Element's preview (not stored: a Cell picks its own).
  const [elementOutput, setElementOutput] = useState<{ id: string; output: string } | null>(null);
  const [driverBreakPending, setDriverBreakPending] = useState<{
    id: string;
    draft: Record<string, string>;
    count: number;
  } | null>(null);

  useEffect(() => {
    if (panel.recordTypeApiName !== "statistics" || !headerRecordIdProp) {
      setStatHeader(null);
      return;
    }
    const controller = new AbortController();
    void fetch("/api/records/" + headerRecordIdProp, {
      credentials: "include",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((json) => {
        const data = ((json.data as { data?: Record<string, unknown> } | null)?.data ??
          {}) as Record<string, unknown>;
        const parsed = parseStatHeaderConfig(data, installZone);
        const next = parsed.ok ? parsed.config : null;
        // A value save re-reads the header (linesEpoch). Keep the same object
        // when nothing changed, so the values editor is not reloaded and the
        // cursor stays where the operator is typing.
        setStatHeader((prev) =>
          prev && next && JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
        );
      })
      .catch((e: unknown) => {
        // A newer read replaced this one (two saves in a row): keep the header.
        if ((e as { name?: string }).name !== "AbortError") setStatHeader(null);
      });
    return () => controller.abort();
  }, [panel.recordTypeApiName, headerRecordIdProp, linesEpoch, installZone]);

  useEffect(() => {
    if (!isDynamic || !panel.recordTypeApiName) {
      return;
    }
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kick loading flag before async catalog fetch
    setFieldsLoading(true);
    const url = "/api/catalog/record-types/" + encodeURIComponent(panel.recordTypeApiName);
    void fetch(url, {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Failed to load field definitions");
        return response.json();
      })
      .then((payload: { data?: { type?: { line_groups?: Array<{ key: string; label: string }> } | null; fields?: CatalogField[]; schema?: { value_sets?: ValueSetOptionSource[] } | null } }) => {
        const all = filterLiveCatalogFields(
          objectApiName,
          (payload.data?.fields ?? []).filter((f) => f.active !== false),
        );
        // 1.0.29: a type with several tables of lines - this table's lines fields only.
        const groups = payload.data?.type?.line_groups ?? [];
        const main = mainGroupKey(all);
        const next = groups.length
          ? all.filter((f) => f.zone_role !== "list" || fieldGroup(f, main) === (lineGroup || main))
          : all;
        setGroupMain(groups.length ? main : null);
        setCatalogFields(next);
        setValueSets(payload.data?.schema?.value_sets ?? []);
        setFieldsLoading(false);
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name !== "AbortError") {
          setCatalogFields([]);
          setValueSets([]);
          setFieldsLoading(false);
        }
      });
    return () => controller.abort();
  }, [isDynamic, panel.recordTypeApiName, objectApiName, lineGroup]);

  // 1.0.43: a catalog type's columns are named by the field's api_name, not by its label, so a
  // second field that carries the label of a column ("Status") is not made a column with it.
  const columns = useMemo(() => {
    if (isDynamic && catalogFields.length > 0) {
      // O1: explicit per-field column control. A list-zone field is a column
      // only when show_in_column is true (explicit, not first-only). Header
      // fields never appear as lines-table columns. Non-header_lines types
      // keep the legacy first-four behavior.
      const isHeaderLines = panel.structure === "header_lines";
      if (isHeaderLines) {
        // #185 Slice A: instances view (list-to-detail list view) shows the
        // header fields as columns; lines view keeps the O1 list columns.
        if (viewMode === "instances") {
          if (objectApiName === "statistics") {
            return catalogFields
              .filter((f) => f.api_name === "name")
              .map((f) => f.api_name);
          }
          // 1.0.26: header fields with Show as column on are the list's columns (Shipments);
          // with none on, every header field is (the Columns picker adds the rest).
          const header = catalogFields.filter((f) => f.zone_role === "header");
          const chosen = header.filter((f) => f.show_in_column === true);
          return (chosen.length ? chosen : header).map((f) => f.api_name);
        }
        if (objectApiName === "statistics") {
          return [frequencyTypeLabel(statHeader?.frequencyType), "Stamp", "Value"];
        }
        return catalogFields
          .filter((f) => f.zone_role === "list" && f.show_in_column === true && f.active !== false)
          .map((f) => f.api_name);
      }
      if (objectApiName === "driver_pairing" || objectApiName === "executive_hat") {
        const known = new Set(catalogFields.map((f) => f.api_name));
        const preferred =
          objectApiName === "executive_hat"
            ? ["name", "status", "holder_ids"]
            : ["name", "target_record_type", "driver_id", "target_record_id"];
        return preferred.filter((key) => known.has(key));
      }
      // 1.0.50 (OI-61): a list type opens with the fields that have Show as column on, Name first.
      // With none on it opens with its first four, as before.
      return defaultListColumns(catalogFields);
    }
    if (panel.listColumns && panel.listColumns.length > 0) {
      return panel.listColumns;
    }
    return panel.fields.slice(0, 4).map((f) => f.label);
  }, [isDynamic, catalogFields, panel.listColumns, panel.fields, panel.structure, viewMode, objectApiName, statHeader]);

  const fields: ListingField[] = useMemo(() => {
    if (isDynamic && catalogFields.length > 0) {
      const colSet = new Set(columns);
      const byApi = new Map(catalogFields.map((f) => [f.api_name, f]));
      // Prefer saved edit layout field order when present (runtime effect of Layout Editor).
      const orderedApis: string[] = [];
      for (const sec of runtime.edit) {
        for (const f of sec.fields) {
          if (byApi.has(f.key) && !orderedApis.includes(f.key)) orderedApis.push(f.key);
        }
      }
      for (const f of catalogFields) {
        if (!orderedApis.includes(f.api_name)) orderedApis.push(f.api_name);
      }
      const spanByApi = new Map<string, number>();
      for (const sec of runtime.edit) {
        for (const f of sec.fields) {
          if (f.span && f.span > 1) spanByApi.set(f.key, f.span);
        }
      }
      const mapped: ListingField[] = orderedApis.map((api) => {
        const f = byApi.get(api)!;
        const opts = optionsFromValueSets(f, valueSets);
        return {
          key: f.api_name,
          object: objectApiName,
          label: f.label,
          kind: dataTypeToUiKind(f.data_type as CatalogDataType),
          options: opts.options,
          optionLabels: opts.optionLabels,
          hiddenLabels: opts.hiddenLabels,
          required: f.is_required,
          lookupObjectApiName: (f as { lookup_object_api_name?: string | null }).lookup_object_api_name ?? null,
          defaultValue: (f as { default_value?: string | null }).default_value ?? undefined,
          readOnly:
            isAuditField(f.api_name) ||
            isDriverCodeOwnedField(objectApiName, f.api_name) ||
            (f as { read_only?: boolean }).read_only === true ||
            !!(f as { auto_number?: unknown }).auto_number,
          lookupFilter: (f as { lookup_filter?: LookupFilter | null }).lookup_filter ?? null,
          organizationList: (f as { organization_list?: OrganizationListUse | null }).organization_list ?? null,
          unitOf: (f as { unit_of?: { product_field: string } | null }).unit_of ?? null,
          column:
            colSet.has(f.api_name) &&
            !isAuditField(f.api_name) &&
            !f.is_secret &&
            f.api_name !== "configuration",
          span: spanByApi.get(api) ?? 1,
          secret: f.is_secret === true || f.api_name === "configuration",
          zoneRole: (f as { zone_role?: "header" | "list" | null }).zone_role ?? null,
          summaryPercent: !!(f as { summary?: { percent_of?: string | null } | null }).summary?.percent_of,
        };
      });
      // Instances list = header + platform fields. Lines table = list + platform.
      // Inactive catalog rows are already excluded. column:false fields stay
      // in the Columns picker so the operator can add every ERD listing field.
      if (viewMode === "instances") {
        const headerFields = mapped.filter((f) => f.zoneRole == null || f.zoneRole === "header");
        if (objectApiName === "statistics") {
          return headerFields.map((f) =>
            f.key === "start_datetime"
              ? { ...f, required: true, defaultValue: toDatetimeLocalValue(new Date(), installZone) }
              : f.key === "time_zone"
                ? { ...f, defaultValue: installZone }
                : f,
          );
        }
        return headerFields;
      }
      if (panel.structure === "header_lines") {
        const listFields = mapped.filter((f) => f.zoneRole == null || f.zoneRole === "list");
        if (objectApiName === "statistics") {
          const freqLabel = frequencyTypeLabel(statHeader?.frequencyType);
          const slotLabels = statHeader
            ? frequencySlotLabels(statHeader, statHeader.frequencyQty)
            : [];
          return listFields.map((f) => {
            if (f.key === "line_value") return { ...f, label: "Value", column: true };
            if (f.key === "line_slot") {
              return {
                ...f,
                label: freqLabel,
                column: true,
                kind: "select" as const,
                options: slotLabels.map((_, i) => String(i)),
                optionLabels: slotLabels.length ? slotLabels : undefined,
              };
            }
            if (f.key === "line_stamp") {
              return {
                ...f,
                label: "Stamp",
                column: true,
                readOnly: true,
                required: false,
              };
            }
            return f;
          });
        }
        return listFields;
      }
      return mapped;
    }
      const colSet = new Set(columns);
    const fromFields: ListingField[] = panel.fields.map((f) => ({
      key: f.label,
      label: f.label,
      kind: f.kind ?? "text",
      options: f.options,
      column: colSet.has(f.label),
    }));
    for (const c of columns) {
      if (!fromFields.some((f) => f.key === c)) {
        fromFields.unshift({ key: c, label: c, kind: "text", column: true });
      }
    }
    const ordered: ListingField[] = [];
    for (const c of columns) {
      const f = fromFields.find((x) => x.key === c);
      if (f) ordered.push({ ...f, column: true });
    }
    for (const f of fromFields) {
      if (!columns.includes(f.key)) ordered.push({ ...f, column: false });
    }
    return ordered;
  }, [isDynamic, catalogFields, valueSets, panel.fields, columns, runtime.edit, viewMode, objectApiName, statHeader, installZone]);

  const seedRows: ZoneListRow[] = useMemo(() => {
    const seed: string[][] =
      panel.sampleRows && panel.sampleRows.length > 0
        ? panel.sampleRows.map((r) => [...r])
        : [
            columns.map((_, i) => (i === 0 ? ("Sample " + panel.label + " A") : "-")),
            columns.map((_, i) => (i === 0 ? ("Sample " + panel.label + " B") : "-")),
          ];
    return seed.map((cells, idx) => {
      const rec: Record<string, string> = {};
      columns.forEach((c, i) => {
        rec[c] = cells[i] === "-" ? "" : (cells[i] ?? "");
      });
      return { id: panel.id + "-row-" + idx, cells: rec };
    });
  }, [panel.id, panel.sampleRows, panel.label, columns]);

  const [rows, setRows] = useState<ZoneListRow[]>(seedRows);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  /** Slots that already have a captured value — empty seeds stay available. */
  const capturedSlots = useMemo(
    () =>
      rows
        .filter((r) => String(r.cells.line_value ?? "").trim() !== "")
        .map((r) => ({
          series: Number(r.cells.series || 1) || 1,
          slot: Number(r.cells.line_slot),
        }))
        .filter((r) => Number.isInteger(r.slot)),
    [rows],
  );
  const listingFields = useMemo(() => {
    if (panel.recordTypeApiName === "executive_project" && viewMode !== "instances") {
      return fields.map((f) => {
        if (f.key === "task_parent_id") {
          return {
            ...f,
            kind: "select" as const,
            options: rows.map((row) => row.id),
            optionLabels: rows.map((row) => row.cells.task_title || "Task"),
          };
        }
        if (f.key === "task_percent") return { ...f, kind: "slider" as const, step: 5 };
        if (f.key === "task_notes") return { ...f, kind: "html" as const };
        return f;
      });
    }
    if (
      panel.recordTypeApiName !== "statistics" ||
      viewMode === "instances" ||
      !statHeader
    ) {
      return fields;
    }
    const open = openSeriesNumber(
      capturedSlots,
      statHeader.frequencyQty,
      statHeader.seriesMode,
    );
    const used = new Set(usedSlotsInSeries(capturedSlots, open).map(String));
    let nextSlot = "";
    for (let i = 0; i < statHeader.frequencyQty; i++) {
      if (!used.has(String(i))) {
        nextSlot = String(i);
        break;
      }
    }
    return fields.map((f) => {
      if (f.key === "line_slot") {
        return { ...f, disabledOptions: [...used], defaultValue: nextSlot };
      }
      if (f.key === "line_value") {
        return {
          ...f,
          numberRange: {
            min: statHeader.scaleStart,
            max: statHeader.scaleEnd,
            ...statValueSteps(statHeader),
          },
        };
      }
      if (f.key === "line_stamp") {
        return {
          ...f,
          readOnly: true,
          required: false,
          stampConfig: {
            startDatetime: statHeader.startDatetime,
            frequencyType: statHeader.frequencyType,
            frequencyQty: statHeader.frequencyQty,
            series: open,
            timeZone: statHeader.timeZone,
          },
        };
      }
      return f;
    });
  }, [fields, rows, capturedSlots, panel.recordTypeApiName, viewMode, statHeader]);
  const statCanAdd = useMemo(() => {
    if (panel.recordTypeApiName !== "statistics" || viewMode === "instances") {
      return true;
    }
    if (!statHeader || statHeader.seriesMode === "dynamic") return true;
    const open = openSeriesNumber(
      capturedSlots,
      statHeader.frequencyQty,
      statHeader.seriesMode,
    );
    return usedSlotsInSeries(capturedSlots, open).length < statHeader.frequencyQty;
  }, [panel.recordTypeApiName, viewMode, statHeader, capturedSlots]);
  /** J2/N2: for header_lines, the header record id that owns the lines array.
   *  Controlled from TabPanel so a header saved in the same session (FormPanel)
   *  is immediately visible here without a full page refresh. */
  const headerRecordId = headerRecordIdProp ?? null;
  const isHeaderLines = panel.structure === "header_lines";

  // 1.0.12 S-18 / 1.0.13: Statistics values. No Edit form: Table edits the
  // Value cell in place, adds rows with Add row and deletes them with the row
  // trash icon. Enhanced UI is the grid of every period, one box per step.
  /** The rows of this list are records of the type (not a record's lines, not a statistic's values). */
  const rowsAreRecords = isDynamic && !!panel.recordTypeApiName && (viewMode === "instances" || !isHeaderLines);
  // 1.0.49 (OI-56): for a type something can follow (a Schedule), the list shows each record's
  // Used by number, the one its Related box shows. Asked for again when the rows change.
  const [usedBy, setUsedBy] = useState<Record<string, number> | null>(null);
  const usedByType = rowsAreRecords ? panel.recordTypeApiName ?? "" : "";
  const rowCount = rows.length;
  useEffect(() => {
    let live = true;
    if (!usedByType) return;
    fetch(`/api/records/used-by?type=${encodeURIComponent(usedByType)}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: Record<string, number> | null } | null) => {
        if (live) setUsedBy(json?.data ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [usedByType, rowCount]);
  // 1.0.54: for a type whose records happen at times (an Event, a Schedule), the list shows each
  // record's next time. Worked out by the server when asked for; asked again when the rows change.
  const [nextTimes, setNextTimes] = useState<Record<string, { local: string }> | null>(null);
  useEffect(() => {
    let live = true;
    if (!usedByType) return;
    fetch(`/api/records/next-times?type=${encodeURIComponent(usedByType)}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: Record<string, { local: string }> | null } | null) => {
        if (live) setNextTimes(json?.data ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [usedByType, rowCount]);
  // 1.0.51: a kind of bridge may give the list of its source type a column of the names at the
  // other end (Locations: Organizations). The names come with each record (`relations`).
  const ownColumns = useMemo(() => {
    const columns: ListingField[] = bridgeColumnsOf(usedByType).map((c) => ({ key: c.key, label: c.label, kind: "text" as const, column: true, readOnly: true }));
    if (usedByType && nextTimes) columns.push({ key: "__next_time", label: "Next time", kind: "text" as const, column: true, readOnly: true });
    if (usedByType && usedBy) columns.push({ key: "__used_by", label: "Used by", kind: "number" as const, column: true, readOnly: true });
    return columns.length ? columns : undefined;
  }, [usedByType, usedBy, nextTimes]);
  const isStatLines =
    panel.recordTypeApiName === "statistics" && viewMode !== "instances" && isHeaderLines;
  const [statValuesMode, setStatValuesMode] = useStatValuesMode();
  // 1.0.14: a statistic fed from records shows its values but does not edit them.
  const statSourceType = isStatLines ? (statHeader?.sourceRecordType ?? null) : null;
  const [statSourceLabel, setStatSourceLabel] = useState<{ type: string; label: string } | null>(null);
  useEffect(() => {
    if (!statSourceType) return;
    const controller = new AbortController();
    void fetch("/api/catalog/record-types/" + encodeURIComponent(statSourceType), {
      credentials: "include",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { data?: { type?: { label?: string } } } | null) =>
        setStatSourceLabel({ type: statSourceType, label: json?.data?.type?.label || statSourceType }),
      )
      .catch(() => undefined);
    return () => controller.abort();
  }, [statSourceType]);
  const recordTypeLabel = useRecordTypeLabels();
  const statFedFrom = statSourceType
    ? statSourceLabel?.type === statSourceType
      ? statSourceLabel.label
      : recordTypeLabel(statSourceType)
    : null;
  const statLines: StatValueLine[] = useMemo(
    () =>
      isStatLines
        ? rows
            .map((r) => ({
              id: r.id,
              series: Number(r.cells.series || 1) || 1,
              slot: Number(r.cells.line_slot),
              value: String(r.cells.line_value ?? ""),
            }))
            .filter((ln) => Number.isInteger(ln.slot))
        : [],
    [isStatLines, rows],
  );
  const saveStatValue: StatValueSave = useCallback(
    async (target, raw) => {
      if (!headerRecordId) return "Save the header first.";
      const text = raw.trim();
      const value = text === "" ? null : Number(text);
      if (value === null && !target.lineId) return null;
      try {
        const res = await fetch("/api/statistics/" + headerRecordId + "/lines", {
          method: target.lineId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(
            target.lineId
              ? { lineId: target.lineId, value, source: "ui" }
              : { series: target.series, slot: target.slot, value, source: "ui" },
          ),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) return json?.error?.message ?? "Could not save the value.";
        const line = json.data as {
          id: string;
          slot: number;
          value: string | null;
          series?: number;
          stamp?: string | null;
        };
        const cells = {
          line_slot: String(line.slot),
          line_value: formatStatLineValue(line.value),
          line_stamp: line.stamp ?? "",
          series: String(line.series ?? 1),
        };
        setRows((prev) =>
          prev.some((r) => r.id === line.id)
            ? prev.map((r) => (r.id === line.id ? { id: line.id, cells } : r))
            : [...prev, { id: line.id, cells }],
        );
        bumpLines();
        return null;
      } catch (e: unknown) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    [headerRecordId, bumpLines],
  );
  // Enhanced UI: the twin redraws from the typing while this header is on it.
  const twinPreviewRef = useRef(preview);
  useEffect(() => {
    twinPreviewRef.current = preview;
  }, [preview]);
  const statLiveRef = useRef(false);
  const onStatLiveLines = useCallback(
    (live: StatGraphLine[] | null) => {
      const cur = twinPreviewRef.current;
      if (!cur || cur.kind !== "stat-graph" || !headerRecordId || cur.headerId !== headerRecordId) return;
      if (live) {
        statLiveRef.current = true;
        setPreview({ ...cur, lines: live });
        return;
      }
      if (!statLiveRef.current) return;
      statLiveRef.current = false;
      setPreview({ ...cur, lines: undefined });
    },
    [headerRecordId, setPreview],
  );

  const onStatFocusPeriod = useCallback(
    (series: number) => {
      const cur = twinPreviewRef.current;
      if (!cur || cur.kind !== "stat-graph" || !headerRecordId || cur.headerId !== headerRecordId) return;
      if (cur.focusSeries === series) return;
      setPreview({ ...cur, focusSeries: series });
    },
    [headerRecordId, setPreview],
  );

  // 1.0.15: live preview of Formula fields and calculated defaults while typing.
  const calcPlacement: "header" | "list" = viewMode !== "instances" && isHeaderLines ? "list" : "header";
  const deriveDraft = useMemo(() => {
    const defs = catalogFields as unknown as CalcFieldLike[];
    if (!hasCalculatedFields(defs)) return undefined;
    return (next: Record<string, string>, _key: string, prev: Record<string, string>) =>
      previewCalculations(defs, calcPlacement, next, prev);
  }, [catalogFields, calcPlacement]);

  // New Record on a list-to-detail type uses the same Edit layout sections as
  // Edit (Records Editor -> Layout), not one flat list of fields.
  const newFormSections = useMemo(() => {
    if (viewMode !== "instances" || !isHeaderLines) return null;
    const sections = runtime.edit
      .map((sec) => ({
        ...sec,
        fields: filterByZoneRole(sec.fields, "header").filter((f) =>
          objectApiName === "statistics" ? f.blank === true || isLiveStatField(f.key) : true,
        ),
      }))
      .filter((sec) => sec.fields.length > 0);
    return sections.length ? sections : null;
  }, [viewMode, isHeaderLines, runtime.edit, objectApiName]);
  // #185 Slice A (rev E section 4.2): the lines group this tab edits. First
  // list-zone field's api_name prefix (milestone_/subtask_/variant_/rate_)
  // names the group; policy keeps its legacy default group.
  const linesGroupApiName = useMemo(() => {
    if (lineGroup) return lineGroup;
    if (groupMain !== null) return groupMain || undefined;
    const firstList = catalogFields.find((f) => f.zone_role === "list" && f.active !== false);
    if (!firstList) return undefined;
    const prefix = firstList.api_name.split("_")[0];
    return prefix === "line" ? undefined : prefix + "s";
  }, [catalogFields, lineGroup, groupMain]);

  const showProjectTasks =
    panel.recordTypeApiName === "executive_project" && viewMode !== "instances" && !!headerRecordId;
  // Inside an expanded Projects row the list radio owns the Twin.
  const publishProjectGantt = showProjectTasks && !suppressTwinPreview;

  type ProjectHeader = { name?: string; status?: string; data?: Record<string, string> };
  const [projectHeader, setProjectHeader] = useState<{ id: string; inst: ProjectHeader } | null>(null);

  useEffect(() => {
    if (!publishProjectGantt || !headerRecordId) return;
    const controller = new AbortController();
    void fetch("/api/records/" + headerRecordId, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const inst = json?.data as ProjectHeader | undefined;
        if (inst) setProjectHeader({ id: headerRecordId, inst });
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      setPreview(null);
    };
  }, [publishProjectGantt, headerRecordId, setPreview]);

  useEffect(() => {
    if (!publishProjectGantt || !projectHeader || projectHeader.id !== headerRecordId) return;
    setPreview(
      projectGanttPreview(
        { ...projectHeader.inst, id: projectHeader.id },
        rows
          .filter((row) => (row.cells.task_title || "") !== "" || row.cells.task_status)
          .map((row) => ({ id: row.id, data: row.cells })),
      ),
    );
  }, [publishProjectGantt, projectHeader, headerRecordId, rows, setPreview]);

  const toCells = useCallback(
    (inst: { id: string; name?: string; status?: string; data?: Record<string, string> }) => {
      const data = (inst.data ?? {}) as Record<string, string>;
      const cells: Record<string, string> = { ...data };
      cells.Name = inst.name ?? data.Name ?? data.name ?? "";
      cells.name = cells.Name;
      cells.Status = inst.status ?? data.Status ?? data.status ?? "";
      cells.status = cells.Status;
      for (const f of catalogFields) {
        if (f.api_name === "name") cells[f.api_name] = cells.Name;
        else if (f.api_name === "status") cells[f.api_name] = cells.Status;
        else if (cells[f.api_name] == null) {
          cells[f.api_name] = data[f.api_name] ?? data[f.label] ?? "";
        }
      }
      if (cells.line_value) cells.line_value = formatStatLineValue(cells.line_value);
      return cells;
    },
    [catalogFields],
  );

  useEffect(() => {
    if (
      viewMode !== "instances" ||
      panel.recordTypeApiName !== "statistics" ||
      !selectedRowId
    ) {
      return;
    }
    const controller = new AbortController();
    void fetch("/api/records/" + selectedRowId, {
      credentials: "include",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((json) => {
        const inst = json.data as
          | { id: string; name?: string; status?: string; data?: Record<string, string> }
          | null;
        if (!inst) return;
        setPreview({
          kind: "stat-graph",
          values: toCells(inst),
          headerId: selectedRowId,
        });
      })
      .catch(() => {
        /* keep the last preview */
      });
    return () => controller.abort();
  }, [viewMode, panel.recordTypeApiName, selectedRowId, toCells, setPreview]);

  useEffect(() => {
    if (
      viewMode !== "instances" ||
      panel.recordTypeApiName !== "executive_project" ||
      !selectedRowId ||
      suppressTwinPreview
    ) {
      return;
    }
    const controller = new AbortController();
    void fetch("/api/records/" + selectedRowId, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((json) => {
        const inst = json.data as RecordInstance | null;
        if (inst) setPreview(projectGanttPreview(inst, projectTaskLines(inst)));
      })
      .catch(() => {
        /* keep the last preview */
      });
    return () => controller.abort();
  }, [viewMode, panel.recordTypeApiName, selectedRowId, suppressTwinPreview, setPreview, linesEpoch]);

  useEffect(() => {
    if (
      viewMode !== "instances" ||
      panel.recordTypeApiName !== "executive_hat" ||
      !selectedRowId ||
      suppressTwinPreview
    ) {
      return;
    }
    const controller = new AbortController();
    void fetch("/api/records/" + selectedRowId, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then(async (json) => {
        const inst = json.data as RecordInstance | null;
        if (!inst) return;
        const preview = await loadHatWriteup(inst);
        if (!controller.signal.aborted) setPreview(preview);
      })
      .catch(() => {
        /* keep the last preview */
      });
    return () => controller.abort();
  }, [viewMode, panel.recordTypeApiName, selectedRowId, suppressTwinPreview, setPreview, linesEpoch]);

  useEffect(() => {
    if (
      viewMode !== "instances" ||
      panel.recordTypeApiName !== "driver_pairing" ||
      !selectedRowId ||
      suppressTwinPreview
    ) {
      return;
    }
    const controller = new AbortController();
    void loadPairingTwinPreview({
      pairingId: selectedRowId,
      renderOutput: elementOutput?.id === selectedRowId ? elementOutput.output : undefined,
      onRenderOutput: (output) => setElementOutput({ id: selectedRowId, output }),
      signal: controller.signal,
    })
      .then(setPreview)
      .catch(() => undefined);
    return () => controller.abort();
  }, [viewMode, panel.recordTypeApiName, selectedRowId, suppressTwinPreview, setPreview, elementOutput]);

  useEffect(() => {
    if (!isDynamic) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kick loading flag before async records fetch
    setLoading(true);
    // #185 Slice A: when the header record is already bound (list-to-detail
    // detail view), fetch it directly - the bound record is not necessarily
    // the first instance of the type.
    if (isHeaderLines && headerRecordId) {
      fetch("/api/records/" + headerRecordId, { credentials: "include" })
        .then((r) => {
          if (!r.ok) throw new Error("Failed to fetch record");
          return r.json();
        })
        .then((json) => {
          const inst = json.data as { id: string; lines?: Array<{ id: string; data?: Record<string, string> }> } | null;
          const lineRows: ZoneListRow[] = splitLines(inst?.lines ?? []).map((ln) => ({
            id: ln.id,
            cells: toCells({ id: ln.id, data: ln.data ?? {} }),
          }));
          setRows(lineRows);
          setLoading(false);
        })
        .catch((e) => {
          setError(e.message);
          setLoading(false);
        });
      return;
    }
    const params = new URLSearchParams();
    params.set("type", panel.recordTypeApiName!);
    params.set("parent_kind", panel.parentKind!);
    params.set("parent", panel.parentApiName!);
    fetch("/api/records?" + params.toString(), { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch records");
        return r.json();
      })
      .then((json) => {
        const all = (json.data ?? []) as Array<{ id: string; name?: string; status?: string; type_api_name?: string; relations?: Array<{ relation_kind: string; target_name?: string }>; data?: Record<string, string>; lines?: Array<{ id: string; data?: Record<string, string> }> }>;
        if (viewMode === "instances") {
          // #185 Slice A (rev E section 7.3): list view of list-to-detail —
          // every instance is a row; row click opens the detail view.
          onHeaderRecord?.(null);
          setRows(all.map((inst) => ({ id: inst.id, cells: toCells(inst), own: bridgeCells(inst) })));
        } else if (isHeaderLines) {
          // J2: header_lines — the header record owns the lines array; never
          // surface the header itself as a line row.
          const header = all[0];
          onHeaderRecord?.(header?.id ?? null);
          const lineRows: ZoneListRow[] = splitLines(header?.lines ?? []).map((ln) => ({
            id: ln.id,
            cells: toCells({ id: ln.id, data: ln.data ?? {} }),
          }));
          setRows(lineRows);
        } else {
          onHeaderRecord?.(null);
          setRows(all.map((inst) => ({ id: inst.id, cells: toCells(inst), own: bridgeCells(inst) })));
        }
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, [isDynamic, panel.recordTypeApiName, panel.parentKind, panel.parentApiName, seedRows, catalogFields, isHeaderLines, toCells, onHeaderRecord, viewMode, headerRecordId, splitLines]);

  // New statistic: the Spatial Twin draws the graph live while the header is
  // filled in. Closing the new-record form gives the twin back to the selected
  // statistic. Refs keep the callback stable, so the listing does not re-run it.
  const publishesStatDraft =
    panel.recordTypeApiName === "statistics" && viewMode === "instances" && !suppressTwinPreview;
  const statDraftActiveRef = useRef(false);
  const statSelectionRef = useRef<{ id: string | null | undefined; rows: ZoneListRow[] }>({
    id: selectedRowId,
    rows,
  });
  useEffect(() => {
    statSelectionRef.current = { id: selectedRowId, rows };
  }, [selectedRowId, rows]);
  const onStatDraftChange = useCallback(
    (draft: Record<string, string> | null) => {
      if (draft) {
        statDraftActiveRef.current = true;
        setPreview({ kind: "stat-graph", values: { ...draft }, headerId: null });
        return;
      }
      if (!statDraftActiveRef.current) return;
      statDraftActiveRef.current = false;
      const { id, rows: current } = statSelectionRef.current;
      const row = id ? current.find((r) => r.id === id) : undefined;
      setPreview(row ? { kind: "stat-graph", values: { ...row.cells }, headerId: row.id } : null);
    },
    [setPreview],
  );

  const validateRequired = (draft: Record<string, string>): string => {
    if (!isDynamic) return "";
    for (const f of catalogFields) {
      if (!f.is_required) continue;
      if (f.api_name === "frequency_start") continue;
      if (
        panel.recordTypeApiName === "driver_pairing" &&
        !pairingFieldRequired(f.api_name, draft)
      ) {
        continue;
      }
      const role = (f as { zone_role?: "header" | "list" | null }).zone_role;
      // Header create (instances): list-zone fields are not on this form.
      if (isHeaderLines && viewMode === "instances" && role === "list") continue;
      // Lines editor: header-placed required fields must not block capture.
      if (isHeaderLines && viewMode !== "instances" && role === "header") continue;
      const v = (draft[f.api_name] ?? "").trim();
      if (!v) return f.label + " is required.";
    }
    return "";
  };

  const onDelete = async (id: string) => {
    if (!isDynamic || id.startsWith(panel.id)) {
      setRows((prev) => prev.filter((r) => r.id !== id));
      return;
    }
    if (viewMode === "instances") {
      // #185 Slice A (rev E section 7.3): instances view deletes the header
      // record (its lines cascade with it).
      try {
        const res = await fetch("/api/records/" + id, {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Failed to delete record");
        setRows((prev) => prev.filter((r) => r.id !== id));
      } catch (e: unknown) {
        alert(e instanceof Error ? e.message : String(e));
      }
      return;
    }
    try {
      if (isHeaderLines && panel.recordTypeApiName === "statistics") {
        // I5.6.35 S-4: statistic lines delete through the capture API.
        if (!headerRecordId) return false;
        const res = await fetch(
          "/api/statistics/" + headerRecordId + "/lines?lineId=" + encodeURIComponent(id),
          { method: "DELETE", credentials: "include" },
        );
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          alert(json?.error?.message ?? "Failed to delete line");
          return false;
        }
        setRows((prev) => prev.filter((r) => r.id !== id));
        bumpLines();
        return true;
      }
      if (isHeaderLines) {
        // J2: remove a line from the header record's lines array.
        if (!headerRecordId) return false;
        // #185 Slice A (rev E section 4.2): lines carry their group api_name.
        const nextLines = rows
          .filter((r) => r.id !== id)
          .map((r): { id: string; line_group?: string; data: Record<string, string> } => ({ id: r.id, line_group: linesGroupApiName, data: r.cells }))
          .concat(await freshOtherLines(headerRecordId));
        const res = await fetch("/api/records/" + headerRecordId, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ lines: nextLines }),
        });
        if (!res.ok) throw new Error("Failed to delete line");
        const json = await res.json();
        const inst = json.data;
        const lineRows: ZoneListRow[] = splitLines((inst.lines ?? []) as Array<{ id: string; line_group?: string; data?: Record<string, string> }>).map((ln) => ({
          id: ln.id,
          cells: toCells({ id: ln.id, data: ln.data ?? {} }),
        }));
        setRows(lineRows);
        bumpLines();
        return true;
      }
      const res = await fetch("/api/records/" + id, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete record");
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  const onAdd = async (draft: Record<string, string>): Promise<boolean> => {
    if (!isDynamic) {
      const id = panel.id + "-row-" + (rows.length + 1);
      setRows((prev) => [...prev, { id, cells: draft }]);
      return true;
    }
    const requiredError = validateRequired(draft);
    if (requiredError) {
      alert(requiredError);
      return false;
    }
    if (viewMode === "instances") {
      // #185 Slice A (rev E section 7.3): instances view creates a new header
      // record (list-to-detail), not a line on a shared header.
      if (panel.recordTypeApiName === "statistics") {
        const statParse = parseStatHeaderConfig(applyStatHeaderChange(draft), installZone);
        if (!statParse.ok) {
          alert(statParse.errors.join(" "));
          return false;
        }
      }
      try {
        const name = draft.name || draft.Name || "New Record";
        const status = draft.status || draft.Status || "active";
        const data: Record<string, string> = applyStatHeaderChange({ ...draft });
        delete data.Name;
        delete data.Status;
        const res = await fetch("/api/records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            type_api_name: panel.recordTypeApiName,
            parent_kind: panel.parentKind,
            parent_api_name: panel.parentApiName,
            name,
            status,
            data,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            (json as { error?: { message?: string } })?.error?.message ?? "Failed to create record",
          );
        }
        const inst = json.data;
        setRows((prev) => [...prev, { id: inst.id, cells: toCells(inst), own: bridgeCells(inst) }]);
      } catch (e: unknown) {
        alert(e instanceof Error ? e.message : String(e));
        return false;
      }
      return true;
    }
    try {
      const name = draft.name || draft.Name || "New Record";
      const status = draft.status || draft.Status || "active";
      const data: Record<string, string> = { ...draft };
      delete data.Name;
      delete data.Status;
      if (isHeaderLines && panel.recordTypeApiName === "statistics") {
        // I5.6.35 S-4: statistic lines are CAPTURED through the capture API
        // (same validation as monitoring scripts - scale bounds, frequency
        // window, series capacity). The generic record-lines PATCH path would
        // bypass the shared rules.
        if (!statCanAdd) {
          alert("Single Series is full — one series of points only.");
          return false;
        }
        if (!headerRecordId) {
          alert("Save the header first, then add lines.");
          return false;
        }
        const slot = Number(data.line_slot);
        const value = Number(data.line_value);
        if (!Number.isInteger(slot) || !Number.isFinite(value)) {
          alert(
            frequencyTypeLabel(statHeader?.frequencyType) +
              " and Value are required.",
          );
          return false;
        }
        const open = statHeader
          ? openSeriesNumber(
              capturedSlots,
              statHeader.frequencyQty,
              statHeader.seriesMode,
            )
          : 1;
        if (usedSlotsInSeries(capturedSlots, open).includes(slot)) {
          const labels = statHeader
            ? frequencySlotLabels(statHeader, statHeader.frequencyQty)
            : [];
          alert(
            (labels[slot] ?? String(slot)) +
              " is already captured. Choose a frequency value that is still open.",
          );
          return false;
        }
        const res = await fetch("/api/statistics/" + headerRecordId + "/lines", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ series: open, slot, value, source: "ui" }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(json?.error?.message ?? "Failed to capture line");
          return false;
        }
        const line = json.data as {
          id: string;
          slot: number;
          value: string;
          series?: number;
          stamp?: string | null;
        };
        const nextCells = {
          line_slot: String(line.slot),
          line_value: formatStatLineValue(line.value),
          line_stamp: line.stamp ?? "",
          series: String(line.series ?? 1),
        };
        setRows((prev) => {
          const idx = prev.findIndex((r) => r.id === line.id);
          if (idx >= 0) {
            return prev.map((r) =>
              r.id === line.id ? { id: line.id, cells: nextCells } : r,
            );
          }
          return [...prev, { id: line.id, cells: nextCells }];
        });
        bumpLines();
        return true;
      }
      if (isHeaderLines) {
        // J2: add a line to the header record's lines array (never a new record).
        if (!headerRecordId) {
          alert("Save the header first, then add lines.");
          return false;
        }
        const res = await fetch("/api/records/" + headerRecordId, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          // #185 Slice A (rev E section 4.2): lines carry their group api_name.
          body: JSON.stringify({
            lines: [
              ...rows.map((r) => ({ id: r.id, line_group: linesGroupApiName, data: r.cells })),
              { line_group: linesGroupApiName, data },
              ...(await freshOtherLines(headerRecordId)),
            ],
          }),
        });
        if (!res.ok) throw new Error("Failed to add line");
        const json = await res.json();
        const inst = json.data;
        const lineRows: ZoneListRow[] = splitLines((inst.lines ?? []) as Array<{ id: string; line_group?: string; data?: Record<string, string> }>).map((ln) => ({
          id: ln.id,
          cells: toCells({ id: ln.id, data: ln.data ?? {} }),
        }));
        setRows(lineRows);
        bumpLines();
        return true;
      }
      const res = await fetch("/api/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          type_api_name: panel.recordTypeApiName,
          parent_kind: panel.parentKind,
          parent_api_name: panel.parentApiName,
          name,
          status,
          data,
        }),
      });
      if (!res.ok) throw new Error("Failed to create record");
      const json = await res.json();
      const inst = json.data;
      const cells: Record<string, string> = {
        ...(inst.data ?? {}),
        Name: inst.name,
        name: inst.name,
        Status: inst.status,
        status: inst.status,
      };
      for (const f of catalogFields) {
        if (cells[f.api_name] == null) cells[f.api_name] = "";
      }
      setRows((prev) => [...prev, { id: inst.id, cells }]);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
      return false;
    }
    return true;
  };

  const onUpdate = async (
    id: string,
    draft: Record<string, string>,
    confirmDriverBreak = false,
  ): Promise<boolean> => {
    if (!isDynamic || id.startsWith(panel.id)) {
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, cells: draft } : r)));
      return true;
    }
    const requiredError = validateRequired(draft);
    if (requiredError) {
      alert(requiredError);
      return false;
    }
    if (viewMode === "instances") {
      // #185 Slice A (rev E section 7.3): instances view edits the header record.
      try {
        const name = draft.name || draft.Name;
        const status = draft.status || draft.Status;
        const data: Record<string, string> = { ...draft };
        delete data.Name;
        delete data.Status;
        if (panel.recordTypeApiName === "render_driver" && !confirmDriverBreak) {
          const row = rows.find((r) => r.id === id);
          if (driverLeavesActive(row?.cells.status || row?.cells.Status || "active", status || "active")) {
            const count = await countDriverPairings(id);
            if (count > 0) {
              setDriverBreakPending({ id, draft, count });
              return false;
            }
          }
        }
        const res = await fetch("/api/records/" + id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name,
            status,
            data,
            confirm_driver_break: confirmDriverBreak === true,
          }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(
            (json as { error?: { message?: string } })?.error?.message ?? "Failed to update record",
          );
        }
        const json = await res.json();
        const inst = json.data;
        setRows((prev) => prev.map((r) => (r.id === id ? { id: inst.id, cells: toCells(inst) } : r)));
      } catch (e: unknown) {
        alert(e instanceof Error ? e.message : String(e));
        return false;
      }
      return true;
    }
    try {
      const name = draft.name || draft.Name;
      const status = draft.status || draft.Status;
      const data: Record<string, string> = { ...draft };
      delete data.Name;
      delete data.Status;
      if (isHeaderLines && panel.recordTypeApiName === "statistics") {
        if (!headerRecordId) return false;
        const slot = Number(data.line_slot);
        const rawValue = String(data.line_value ?? "").trim();
        const value = rawValue === "" ? null : Number(rawValue);
        if (!Number.isInteger(slot) || (value !== null && !Number.isFinite(value))) {
          alert(
            frequencyTypeLabel(statHeader?.frequencyType) +
              " and Value are required.",
          );
          return false;
        }
        const res = await fetch("/api/statistics/" + headerRecordId + "/lines", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ lineId: id, slot, value, source: "ui" }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(json?.error?.message ?? "Failed to update line");
          return false;
        }
        const line = json.data as {
          id: string;
          slot: number;
          value: string;
          series?: number;
          stamp?: string | null;
        };
        setRows((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  id: line.id,
                  cells: {
                    line_slot: String(line.slot),
                    line_value: formatStatLineValue(line.value),
                    line_stamp: line.stamp ?? "",
                    series: String(line.series ?? 1),
                  },
                }
              : r,
          ),
        );
        bumpLines();
        return true;
      }
      if (isHeaderLines) {
        // J2: update a line within the header record's lines array.
        if (!headerRecordId) return false;
        // #185 Slice A (rev E section 4.2): lines carry their group api_name.
        const nextLines = rows.map((r): { id: string; line_group?: string; data: Record<string, string> } =>
          r.id === id
            ? { id, line_group: linesGroupApiName, data }
            : { id: r.id, line_group: linesGroupApiName, data: r.cells },
        ).concat(await freshOtherLines(headerRecordId));
        const res = await fetch("/api/records/" + headerRecordId, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ lines: nextLines }),
        });
        if (!res.ok) throw new Error("Failed to update line");
        const json = await res.json();
        const inst = json.data;
        const lineRows: ZoneListRow[] = splitLines((inst.lines ?? []) as Array<{ id: string; line_group?: string; data?: Record<string, string> }>).map((ln) => ({
          id: ln.id,
          cells: toCells({ id: ln.id, data: ln.data ?? {} }),
        }));
        setRows(lineRows);
        bumpLines();
        return true;
      }
      const res = await fetch("/api/records/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name, status, data }),
      });
      if (!res.ok) throw new Error("Failed to update record");
      const json = await res.json();
      const inst = json.data;
      const cells: Record<string, string> = {
        ...(inst.data ?? {}),
        Name: inst.name,
        name: inst.name,
        Status: inst.status,
        status: inst.status,
      };
      for (const f of catalogFields) {
        if (cells[f.api_name] == null) cells[f.api_name] = draft[f.api_name] ?? "";
      }
      setRows((prev) => prev.map((r) => (r.id === id ? { id: inst.id, cells } : r)));
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
      return false;
    }
    return true;
  };

  return (
    <div className="space-y-4">
      {(loading || fieldsLoading) && (
        <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
          Loading records...
        </div>
      )}
      {error && (
        <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}
      {!loading && !fieldsLoading && isStatLines && statHeader && statValuesMode === "enhanced" ? (
        <StatValuesGrid
          config={statHeader}
          lines={statLines}
          accent={accent}
          onSave={saveStatValue}
          onLiveLines={onStatLiveLines}
          onFocusPeriod={onStatFocusPeriod}
          fedFrom={statFedFrom}
          headerControls={
            <StatValuesModeSwitch mode={statValuesMode} onChange={setStatValuesMode} accent={accent} />
          }
        />
      ) : null}
      {!loading && !fieldsLoading && !(isStatLines && statHeader && statValuesMode === "enhanced") && (
        <EntityListing
          summary={panel.summary}
          accent={accent}
          fields={listingFields}
          rows={rows}
          getRowId={(r) => r.id}
          getCell={(r, k) => (k === "__used_by" ? String(usedBy?.[r.id] ?? 0) : k === "__next_time" ? nextTimes?.[r.id]?.local ?? "" : r.own?.[k] ?? r.cells[k] ?? "")}
          extraColumns={ownColumns}
          formatCell={
            panel.recordTypeApiName === "statistics" &&
            viewMode !== "instances" &&
            statHeader
              ? (_row, key, raw) => {
                  if (key === "line_slot") {
                    const labels = frequencySlotLabels(
                      statHeader,
                      statHeader.frequencyQty,
                    );
                    const i = Number(raw);
                    return Number.isInteger(i) && labels[i] != null ? labels[i] : raw;
                  }
                  if (key === "line_value") return formatStatLineValue(raw);
                  if (key === "line_stamp") {
                    const slot = Number(_row.cells.line_slot);
                    const series = Number(_row.cells.series || 1) || 1;
                    const zone = statHeader.timeZone;
                    const start = parseStartDatetime(statHeader.startDatetime, zone);
                    if (start && Number.isInteger(slot)) {
                      return formatStamp(
                        stampForSlot(
                          start,
                          statHeader.frequencyType,
                          series,
                          slot,
                          statHeader.frequencyQty,
                          zone,
                        ),
                        zone,
                      );
                    }
                    const parsed = parseStartDatetime(raw, zone);
                    return parsed ? formatStamp(parsed, zone) : raw;
                  }
                  return raw;
                }
              : undefined
          }
          defaultSort={
            panel.recordTypeApiName === "driver_pairing"
              ? { key: "target_record_type", dir: "asc" }
              : panel.recordTypeApiName === "statistics" && viewMode !== "instances"
                ? { key: "line_stamp", dir: "asc" }
                : undefined
          }
          tieBreakKey={panel.recordTypeApiName === "driver_pairing" ? "name" : undefined}
          sortCell={
            panel.recordTypeApiName === "statistics" &&
            viewMode !== "instances" &&
            statHeader
              ? (row, key, raw) => {
                  if (key === "line_stamp") {
                    const slot = Number(row.cells.line_slot);
                    const series = Number(row.cells.series || 1) || 1;
                    const start = parseStartDatetime(statHeader.startDatetime, statHeader.timeZone);
                    if (start && Number.isInteger(slot)) {
                      return stampForSlot(
                        start,
                        statHeader.frequencyType,
                        series,
                        slot,
                        statHeader.frequencyQty,
                        statHeader.timeZone,
                      ).toISOString();
                    }
                    const parsed = parseStartDatetime(raw, statHeader.timeZone);
                    return parsed ? parsed.toISOString() : raw;
                  }
                  return raw;
                }
              : undefined
          }
          onAdd={onAdd}
          onUpdate={onUpdate}
          onDelete={statFedFrom ? undefined : onDelete}
          deleteIcon={isStatLines}
          addLabel={isStatLines ? "Add row" : undefined}
          deleteTitle={isStatLines ? "Delete this row?" : undefined}
          deleteDescription={
            isStatLines
              ? "The step and its value are removed from the statistic and the graph. To keep the step but leave it empty, clear its Value instead."
              : undefined
          }
          inlineEdit={isStatLines}
          deriveDraft={deriveDraft}
          renderInlineCell={
            isStatLines && statHeader
              ? (row, key) => {
                  if (key !== "line_value") return null;
                  const line = statLines.find((ln) => ln.id === row.id);
                  if (!line) return null;
                  const labels = frequencySlotLabels(statHeader, statHeader.frequencyQty);
                  return (
                    <StatValueCell
                      key={row.id}
                      line={line}
                      config={statHeader}
                      onSave={saveStatValue}
                      label={labels[line.slot] ?? frequencyTypeLabel(statHeader.frequencyType)}
                      readOnly={!!statFedFrom}
                    />
                  );
                }
              : undefined
          }
          headerFilters={
            isStatLines && statHeader ? (
              <StatValuesModeSwitch mode={statValuesMode} onChange={setStatValuesMode} accent={accent} />
            ) : rowsAreRecords && panel.recordTypeApiName ? (
              // 1.0.47: totals of the type's records, where the rows of this list are records.
              <ListTotals recordType={panel.recordTypeApiName} accent={accent} />
            ) : undefined
          }
          renderNewFormBody={
            newFormSections
              ? (draft, setDraft) => (
                  <LayoutDrivenForm
                    sections={newFormSections}
                    values={draft}
                    onChange={(key, value) =>
                      setDraft((d) => {
                        const next = applyStatHeaderChange({ ...d, [key]: value }, key, d);
                        return deriveDraft ? deriveDraft(next, key, d) : next;
                      })
                    }
                    accent={accent}
                  />
                )
              : undefined
          }
          canAdd={allowCreate && statCanAdd && !statFedFrom}
          addBlockedHint={
            !allowCreate
              ? "Rendering Drivers come with a release. One driver per record type."
              : statFedFrom
                ? `Values come from the lines of ${statFedFrom}.`
                : !statCanAdd
                  ? "Single Series is full — one series of points only."
                  : undefined
          }
          columnStorageKey={
            panel.recordTypeApiName === "driver_pairing"
              ? `mc.listing.zone.${panel.id}.rt2`
              : `mc.listing.zone.${panel.id}`
          }
          onRowOpen={
            viewMode === "instances" && onRowOpen
              ? (row) => onRowOpen(row.id)
              : undefined
          }
          expandedRowId={viewMode === "instances" ? expandedRowId : undefined}
          onExpandedRowChange={
            viewMode === "instances" ? onExpandedRowChange : undefined
          }
          renderExpandedRow={
            viewMode === "instances" && renderExpandedRow
              ? (row) => renderExpandedRow(row.id)
              : undefined
          }
          // 1.0.35: a flat record (Schedule, Location, Event, Knowledge) opens as the Edit Record
          // form in its list; its bridges show under that form.
          renderEditExtra={
            panel.recordTypeApiName && !isHeaderLines && !isStatLines
              ? (row) => <RelatedBox key={"related-" + row.id} recordId={row.id} accent={accent} />
              : undefined
          }
          expandedEditing={viewMode === "instances" ? expandedEditing : undefined}
          onRowEdit={
            viewMode === "instances" && onRowEdit
              ? (row) => onRowEdit(row.id)
              : undefined
          }
          onRowCancelEdit={viewMode === "instances" ? onRowCancelEdit : undefined}
          showRowSelect={
            viewMode === "instances" && publishesTwin
          }
          selectedRowId={
            viewMode === "instances" && publishesTwin
              ? selectedRowId
              : undefined
          }
          onRowSelect={
            viewMode === "instances" && publishesTwin
              ? (id) => {
                  if (panel.recordTypeApiName === "statistics" && !suppressTwinPreview) {
                    const row = rows.find((r) => r.id === id);
                    setPreview({
                      kind: "stat-graph",
                      values: row ? { ...row.cells } : {},
                      headerId: id,
                    });
                  }
                  onRowSelect?.(id);
                }
              : undefined
          }
          rowSelectLabel={
            panel.recordTypeApiName === "driver_pairing"
              ? "Twin"
              : panel.recordTypeApiName === "executive_project"
                ? "Gantt"
                : panel.recordTypeApiName === "executive_hat"
                  ? "Hat"
                  : "Graph"
          }
          badgeLabel={isDynamic ? "Dynamic Record" : "Listing"}
          onDraftChange={publishesStatDraft ? onStatDraftChange : undefined}
        />
      )}
      {!loading && !fieldsLoading && showProjectTasks && (
        <ProjectTaskLines
          rows={rows}
          onCommit={async (next) => {
            if (!headerRecordId) return false;
            const res = await fetch("/api/records/" + headerRecordId, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                lines: next.map((row) => ({
                  id: row.id,
                  line_group: linesGroupApiName,
                  data: row.cells,
                })),
              }),
            });
            if (!res.ok) return false;
            const json = await res.json();
            const inst = json.data;
            const lineRows: ZoneListRow[] = (inst.lines ?? []).map(
              (ln: { id: string; data?: Record<string, string> }) => ({
                id: ln.id,
                cells: toCells({ id: ln.id, data: ln.data ?? {} }),
              }),
            );
            setRows(lineRows);
            bumpLines();
            return true;
          }}
        />
      )}
      <ConfirmDialog
        open={driverBreakPending != null}
        title={
          driverBreakPending
            ? driverBreakConfirmBody({ pairingCount: driverBreakPending.count }).title
            : ""
        }
        description={
          driverBreakPending
            ? driverBreakConfirmBody({ pairingCount: driverBreakPending.count }).description
            : ""
        }
        confirmLabel="Change anyway"
        tone="warning"
        onCancel={() => setDriverBreakPending(null)}
        onConfirm={() => {
          const pending = driverBreakPending;
          setDriverBreakPending(null);
          if (pending) void onUpdate(pending.id, pending.draft, true);
        }}
      />
    </div>
  );
}


function FormPanel({
  panel,
  accent,
  onHeaderSaved,
  detailRecordId,
  startEditing = false,
  onEditingChange,
  publishTwin = true,
  onRecordCreated,
  flashMessage = "",
}: {
  panel: ZoneTab;
  accent: string;
  onHeaderSaved?: (id: string) => void;
  /** #185 Slice A (rev E section 7.3): when set, the form edits THIS record
   *  (list-to-detail detail view) instead of the parent-shared header. */
  detailRecordId?: string | null;
  /** Open the expanded record already in edit mode (listing Edit). */
  startEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** When false, do not overwrite Spatial Twin (another header is the graph target). */
  publishTwin?: boolean;
  /** 1.0.15: Clone / Convert made a new record - reload the list and open it. */
  onRecordCreated?: (id: string, message?: string) => void;
  /** 1.0.30: what the action that reopened this record said (the list reloads, so the form is new). */
  flashMessage?: string;
}) {
  const installZone = useInstallTimeZone();
  type CatalogField = { api_name: string; label: string; data_type: string; value_set_api_name?: string | null; active?: boolean; is_required?: boolean; is_secret?: boolean; zone_role?: "header" | "list" | null; lookup_object_api_name?: string | null };
  const isDynamic = !!panel.recordTypeApiName;
  const objectApiName = panel.objectApiName || panel.recordTypeApiName || "";
  const [catalogFields, setCatalogFields] = useState<CatalogField[]>([]);
  const [valueSets, setValueSets] = useState<ValueSetOptionSource[]>([]);
  const runtime = useSavedRuntimeLayouts(
    isDynamic ? objectApiName : "",
    isDynamic ? catalogFields : undefined,
  );
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveStatus, setSaveStatus] = useState(flashMessage);
  // N3: view/edit/save-cancel for field-bearing surfaces.
  const [editing, setEditing] = useState(!!startEditing);
  useEffect(() => {
    setEditing(!!startEditing);
  }, [detailRecordId, startEditing]);
  const [savedValues, setSavedValues] = useState<Record<string, string>>({});
  const [elementOutput, setElementOutput] = useState<{ id: string; output: string } | null>(null);
  const [driverBreakOpen, setDriverBreakOpen] = useState(false);
  const [driverBreakCopy, setDriverBreakCopy] = useState({ pairingCount: 0 });
  const confirmDriverBreakRef = useRef(false);
  // #249 Slice E2 (rev E section 2.5): owning organization per record -
  // auto-preset at creation from the Primary Org; shown read-only here.
  const [orgOptions, setOrgOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [orgId, setOrgId] = useState<string>("");
  const session = useSession();
  const { setPreview, bumpLines } = useTwinSlot();

  useEffect(() => {
    if (!session?.userId) return;
    setValues((prev) => {
      const next = { ...prev };
      if (!next.created_by) next.created_by = session.userId;
      if (editing || !instanceId) next.last_modified_by = session.userId;
      return next;
    });
  }, [session, editing, instanceId]);

  useEffect(() => {
    if (panel.recordTypeApiName !== "statistics") return;
    if (!publishTwin) return;
    setPreview({
      kind: "stat-graph",
      values,
      headerId: instanceId ?? detailRecordId ?? null,
    });
  }, [panel.recordTypeApiName, values, instanceId, detailRecordId, setPreview, publishTwin]);

  useEffect(() => {
    if (panel.recordTypeApiName !== "executive_hat" || !publishTwin) return;
    let live = true;
    void loadHatWriteup({
      id: instanceId ?? detailRecordId ?? null,
      name: values.name,
      status: values.status,
      data: values,
    }).then((preview) => {
      if (live) setPreview(preview);
    });
    return () => {
      live = false;
    };
  }, [panel.recordTypeApiName, values, instanceId, detailRecordId, setPreview, publishTwin]);

  useEffect(() => {
    if (panel.recordTypeApiName !== "driver_pairing") return;
    if (!publishTwin) return;
    const pairingId = instanceId ?? detailRecordId;
    if (!pairingId) return;
    const controller = new AbortController();
    void loadPairingTwinPreview({
      pairingId,
      pairingName: values.name,
      pairingData: values,
      renderOutput: elementOutput?.id === pairingId ? elementOutput.output : undefined,
      onRenderOutput: (output) => setElementOutput({ id: pairingId, output }),
      signal: controller.signal,
    })
      .then(setPreview)
      .catch(() => undefined);
    return () => controller.abort();
  }, [panel.recordTypeApiName, values, instanceId, detailRecordId, setPreview, publishTwin, elementOutput]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/organizations", { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json: { data?: Array<{ id: string; name?: string; is_primary?: boolean; data?: Record<string, unknown> }> }) => {
        const rows = json.data ?? [];
        const primary = rows.find((o) => o.is_primary || o.data?.is_primary === true) ?? rows[0];
        setOrgOptions(rows.map((o) => ({ id: o.id, name: o.name ?? o.id })));
        if (primary) setOrgId(primary.id);
      })
      .catch(() => setOrgOptions([]));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isDynamic || !panel.recordTypeApiName) {
      return;
    }
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kick loading flag before async catalog fetch
    setFieldsLoading(true);
    const url = "/api/catalog/record-types/" + encodeURIComponent(panel.recordTypeApiName);
    void fetch(url, { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Failed to load field definitions");
        return response.json();
      })
      .then((payload: { data?: { fields?: CatalogField[]; schema?: { value_sets?: ValueSetOptionSource[] } | null } }) => {
        const next = filterLiveCatalogFields(
          objectApiName,
          (payload.data?.fields ?? []).filter((f) => f.active !== false),
        );
        setCatalogFields(next);
        setValueSets(payload.data?.schema?.value_sets ?? []);
        setValues((prev) => {
          const draft = { ...prev };
          for (const f of next) {
            if (draft[f.api_name] == null) draft[f.api_name] = "";
          }
          return draft;
        });
        setFieldsLoading(false);
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name !== "AbortError") {
          setCatalogFields([]);
          setValueSets([]);
          setFieldsLoading(false);
        }
      });
    return () => controller.abort();
  }, [isDynamic, panel.recordTypeApiName]);

  // O2: built-in config tabs persist edits to localStorage (view/edit/save-cancel).
  const configStorageKey = `mc.config.${panel.id}`;
  useEffect(() => {
    if (isDynamic) return;
    try {
      const raw = localStorage.getItem(configStorageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, string>;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate built-in config from localStorage once
        setValues(saved);
        setSavedValues(saved);
      } else {
        const seed: Record<string, string> = {};
        for (const f of panel.fields) seed[f.label] = "";
        setValues(seed);
        setSavedValues(seed);
      }
    } catch {
      const seed: Record<string, string> = {};
      for (const f of panel.fields) seed[f.label] = "";
      setValues(seed);
      setSavedValues(seed);
    }
  }, [isDynamic, configStorageKey, panel.fields]);

  // I2: load existing header instance (single record per parent+type) if present.
  // #185 Slice A: in list-to-detail detail view, load the selected record
  // directly by id instead of the parent-shared first record.
  useEffect(() => {
    if (!isDynamic || !panel.recordTypeApiName) {
      return;
    }
    if (detailRecordId) {
      const controller = new AbortController();
      void fetch("/api/records/" + detailRecordId, { credentials: "include", signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { data: null }))
        .then((json) => {
          const inst = json.data as { id: string; name?: string; status?: string; data?: Record<string, string>; org_id?: string } | null;
          if (inst) {
            setInstanceId(inst.id);
            const data = (inst.data ?? {}) as Record<string, string>;
            const draft: Record<string, string> = { ...data };
            draft.name = inst.name ?? data.name ?? "";
            draft.status = inst.status ?? data.status ?? "";
            const zone = isTimeZone(draft.time_zone) ? draft.time_zone : installZone;
            const start = parseStartDatetime(draft.start_datetime, zone);
            if (start) draft.start_datetime = toDatetimeLocalValue(start, zone);
            setValues(draft);
            setSavedValues(draft);
            setOrgId(inst.org_id ?? "");
          }
        })
        .catch(() => {
          /* detail load failure is non-fatal; user can still save */
        });
      return () => controller.abort();
    }
    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set("type", panel.recordTypeApiName);
    params.set("parent_kind", panel.parentKind!);
    params.set("parent", panel.parentApiName!);
    void fetch("/api/records?" + params.toString(), { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        const rows = (json.data ?? []) as Array<{ id: string; name?: string; status?: string; data?: Record<string, string> }>;
        if (rows.length > 0) {
          const inst = rows[0];
          setInstanceId(inst.id);
          const data = (inst.data ?? {}) as Record<string, string>;
          const draft: Record<string, string> = { ...data };
          draft.name = inst.name ?? data.name ?? "";
          draft.status = inst.status ?? data.status ?? "";
          const zone = isTimeZone(draft.time_zone) ? draft.time_zone : installZone;
          const start = parseStartDatetime(draft.start_datetime, zone);
          if (start) draft.start_datetime = toDatetimeLocalValue(start, zone);
          setValues(draft);
          setSavedValues(draft);
        }
      })
      .catch(() => {
        /* header load failure is non-fatal; user can still save a new record */
      });
    return () => controller.abort();
  }, [isDynamic, panel.recordTypeApiName, panel.parentKind, panel.parentApiName, detailRecordId, installZone]);

  const fallbackSections = useMemo(() => {
    const fields = (isDynamic && catalogFields.length > 0
      ? catalogFields.map((f) => {
          const { options, optionLabels, hiddenLabels } = optionsFromValueSets(f, valueSets);
          return {
            key: f.api_name,
            object: objectApiName,
            label: f.label,
            kind: dataTypeToUiKind(f.data_type as CatalogDataType),
            options,
            optionLabels,
            hiddenLabels,
            required: f.is_required,
            zoneRole: (f as { zone_role?: "header" | "list" | null }).zone_role ?? null,
            lookupObjectApiName: f.lookup_object_api_name ?? null,
            readOnly:
              isDriverCodeOwnedField(objectApiName, f.api_name) ||
              (f as { read_only?: boolean }).read_only === true ||
              !!(f as { auto_number?: unknown }).auto_number,
            lookupFilter: (f as { lookup_filter?: LookupFilter | null }).lookup_filter ?? null,
            organizationList: (f as { organization_list?: OrganizationListUse | null }).organization_list ?? null,
            unitOf: (f as { unit_of?: { product_field: string } | null }).unit_of ?? null,
            help: helpForField(f.api_name, objectApiName) ?? ((f as { auto_number?: unknown }).auto_number ? "Given by VBA when the record is first saved; it can't be typed or changed" : undefined),
            summaryPercent: !!(f as { summary?: { percent_of?: string | null } | null }).summary?.percent_of,
          };
        })
      : panel.fields.map((f) => ({
          key: f.label,
          object: objectApiName,
          label: f.label,
          kind: (f.kind ?? "text") as "text" | "textarea" | "select",
          options: f.options,
          optionLabels: undefined,
          hiddenLabels: undefined,
          required: undefined,
          zoneRole: null,
          lookupObjectApiName: null,
          readOnly: false,
          lookupFilter: null,
          organizationList: null,
          unitOf: null,
          help: undefined,
          summaryPercent: false,
        })));
    return [
      {
        id: "zone-default",
        label: panel.label || "General",
        columns: 2 as const,
        fields: filterByZoneRole(fields, "header"),
      },
    ];
  }, [isDynamic, catalogFields, valueSets, panel.fields, panel.label, objectApiName]);

  const layoutForMode = editing ? runtime.edit : runtime.detail;
  const sections =
    isDynamic &&
    objectApiName &&
    layoutForMode.length &&
    layoutForMode.some((sec) => sec.fields.length > 0)
      ? layoutForMode
          .map((sec) => ({
            ...sec,
            fields: filterByZoneRole(sec.fields, "header").filter((f) =>
              objectApiName === "statistics"
                ? f.blank === true || isLiveStatField(f.key)
                : true,
            ),
          }))
          .filter((sec) => sec.fields.length > 0)
      : fallbackSections;

  const loading = fieldsLoading || (isDynamic && runtime.loading);

  const validateRequired = (): string => {
    if (!isDynamic) return "";
    const isHeaderLines = panel.structure === "header_lines";
    for (const f of catalogFields) {
      if (!f.is_required) continue;
      if (f.api_name === "frequency_start") continue;
      if (
        panel.recordTypeApiName === "driver_pairing" &&
        !pairingFieldRequired(f.api_name, values)
      ) {
        continue;
      }
      // J4 hygiene: on header_lines, list-only fields are not part of the header form.
      if (isHeaderLines && (f as { zone_role?: "header" | "list" | null }).zone_role === "list") continue;
      const v = (values[f.api_name] ?? "").trim();
      if (!v) return f.label + " is required.";
    }
    return "";
  };

  const onSave = async () => {
    if (!isDynamic) {
      // O2: built-in config tabs persist to localStorage.
      try {
        localStorage.setItem(configStorageKey, JSON.stringify(values));
      } catch {
        /* ignore quota/security errors */
      }
      setSavedValues(values);
      setEditing(false);
      onEditingChange?.(false);
      setSaveStatus("Saved");
      return;
    }
    const requiredError = validateRequired();
    if (requiredError) {
      setSaveError(requiredError);
      setSaveStatus("");
      return;
    }
    // I5.6.35 S-4: statistic headers validate through the shared model (the
    // ONE layer the capture API also uses) so a malformed header can never be
    // saved from the UI.
    if (panel.recordTypeApiName === "statistics") {
      const statParse = parseStatHeaderConfig(applyStatHeaderChange(values), installZone);
      if (!statParse.ok) {
        setSaveError(statParse.errors.join(" "));
        setSaveStatus("");
        return;
      }
    }
    const persist = async (confirmDriverBreak = false) => {
    setSaving(true);
    setSaveError("");
    setSaveStatus("");
    try {
      const data: Record<string, string> = applyStatHeaderChange({ ...values });
      const name = data.name || data.Name || panel.label;
      const status = data.status || data.Status || "active";
      delete data.Name;
      delete data.Status;
      let res: Response;
      if (instanceId || detailRecordId) {
        const targetId = instanceId ?? detailRecordId;
        res = await fetch("/api/records/" + targetId, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name,
            status,
            data,
            confirm_driver_break: confirmDriverBreak === true,
            // #249 Slice E2 (rev E section 2.5): org move per record.
            org_id: orgId || undefined,
          }),
        });
      } else {
        res = await fetch("/api/records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            type_api_name: panel.recordTypeApiName,
            parent_kind: panel.parentKind,
            parent_api_name: panel.parentApiName,
            name,
            status,
            data,
          }),
        });
      }
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(
          (json as { error?: { message?: string } })?.error?.message ?? "Failed to save record",
        );
      }
      const json = await res.json();
      const inst = json.data;
      setInstanceId(inst.id);
      setSaveStatus("Saved");
      setSavedValues(values);
      setEditing(false);
      onEditingChange?.(false);
      onHeaderSaved?.(inst.id);
      if (
        panel.recordTypeApiName === "statistics" ||
        panel.recordTypeApiName === "executive_project" ||
        panel.recordTypeApiName === "executive_hat"
      ) {
        bumpLines();
      }
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
    };
    const confirmed = confirmDriverBreakRef.current;
    confirmDriverBreakRef.current = false;
    if (
      !confirmed &&
      panel.recordTypeApiName === "render_driver" &&
      (instanceId || detailRecordId)
    ) {
      const targetId = instanceId ?? detailRecordId;
      if (driverLeavesActive(savedValues.status || "active", values.status || values.Status || "active")) {
        const count = await countDriverPairings(String(targetId));
        if (count > 0) {
          setDriverBreakCopy({ pairingCount: count });
          setDriverBreakOpen(true);
          return;
        }
      }
    }
    await persist(confirmed);
  };

  return (
    <>
    <Card className="min-h-[640px] overflow-hidden">
      <CardHeader className="border-b bg-muted/30">
        <div className="flex items-start justify-between gap-3">
          <div>
            {/* Inside an expanded row the tab summary already sits at the top of the listing. */}
            {panel.summary ? <p className="text-sm text-muted-foreground">{panel.summary}</p> : null}
          </div>
          <ListingBadge label={isDynamic ? "Dynamic Record" : "Configure"} accent={accent} />
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading fields...</p>
        ) : (
          <>
            {isDynamic && (instanceId ?? detailRecordId) ? (
              <RecordNoticesBox recordId={(instanceId ?? detailRecordId) as string} refreshKey={`${savedValues.status ?? ""}|${saveStatus}`} />
            ) : null}
            <LayoutDrivenForm
              sections={sections}
              values={values}
              onChange={(key, value) =>
                setValues((d) => {
                  const next = applyStatHeaderChange({ ...d, [key]: value }, key, d);
                  return previewCalculations(catalogFields as unknown as CalcFieldLike[], "header", next, d);
                })
              }
              readOnly={!editing}
              accent={accent}
            />
            {isDynamic &&
            panel.recordTypeApiName !== "render_driver" &&
            panel.recordTypeApiName !== "driver_pairing" &&
            panel.recordTypeApiName !== "statistics" &&
            (orgOptions.find((o) => o.id === orgId)?.name || orgOptions[0]?.name) ? (
              <div className="mt-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Primary Org
                  </span>
                  <input
                    className="w-full rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
                    value={orgOptions.find((o) => o.id === orgId)?.name ?? orgOptions[0]?.name ?? ""}
                    readOnly
                  />
                </label>
              </div>
            ) : null}
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
              {!editing ? (
                <button
                  type="button"
                  onClick={() => {
                    setSavedValues(values);
                    setEditing(true);
                    onEditingChange?.(true);
                  }}
                  className="rounded-md px-4 py-2 text-sm font-medium text-white"
                  style={{ backgroundColor: accent }}
                >
                  {isDynamic ? (instanceId ? "Edit" : "Create") : "Edit"}
                </button>
              ) : null}
              {!editing && isDynamic && (instanceId ?? detailRecordId) ? (
                <RecordActions
                  recordId={(instanceId ?? detailRecordId) as string}
                  values={values}
                  typeApiName={panel.recordTypeApiName ?? ""}
                  onCreated={(id, message) => {
                    setSaveStatus(message);
                    onRecordCreated?.(id, message);
                  }}
                  onShipment={setSaveStatus}
                  onError={setSaveError}
                />
              ) : null}
              {!editing ? null : (
                <>
                  <button
                    type="button"
                    onClick={() => void onSave()}
                    disabled={saving}
                    className="rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                    style={{ backgroundColor: accent }}
                  >
                    {saving ? "Saving..." : isDynamic ? (instanceId ? "Save changes" : "Save") : "Save changes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValues(savedValues);
                      setSaveError("");
                      setSaveStatus("");
                      setEditing(false);
                      onEditingChange?.(false);
                    }}
                    disabled={saving}
                    className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>
                </>
              )}
              {saveStatus && (
                <span className="text-sm text-emerald-600">{saveStatus}</span>
              )}
              {saveError && (
                <span className="text-sm text-destructive">{saveError}</span>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
    <ConfirmDialog
      open={driverBreakOpen}
      title={driverBreakConfirmBody(driverBreakCopy).title}
      description={driverBreakConfirmBody(driverBreakCopy).description}
      confirmLabel="Change anyway"
      tone="warning"
      onCancel={() => setDriverBreakOpen(false)}
      onConfirm={() => {
        setDriverBreakOpen(false);
        confirmDriverBreakRef.current = true;
        void onSave();
      }}
    />
    </>
  );
}


function TabPanel({
  tab,
  accent,
  childId,
  setChildId,
  hideSubTabs = false,
  openRecordId,
}: {
  tab: ZoneTab;
  accent: string;
  childId: string;
  setChildId: (id: string) => void;
  hideSubTabs?: boolean;
  /** 1.0.26: open this record when the tab mounts (OpenRecordContext). */
  openRecordId?: string;
}) {
  const subTabs = useMemo(() => zoneSubTabs(tab), [tab]);

  const activeChild = useMemo(() => {
    if (!subTabs?.length) return null;
    return subTabs.find((c) => c.id === childId) ?? subTabs[0];
  }, [subTabs, childId]);

  const panel = activeChild ?? tab;
  const isOrganizationsSelf = tab.id === "org-configuration" && panel.id === "org-organizations";
  const isOrgConfiguration = tab.id === "org-configuration" && panel.id === "org-configuration";
  const presentation = panel.presentation ?? "form";
  const structure = panel.structure;

  // I2: header_lines = saveable header FormPanel ABOVE a lines ListingPanel.
  const isHeaderLines = structure === "header_lines";
  // N2: header record id lifted here so a header saved in FormPanel (same
  // session) is immediately visible to ListingPanel without a full refresh.
  const [headerRecordId, setHeaderRecordId] = useState<string | null>(null);
  // #185 Slice A (rev E section 7.3): list-to-detail for header_lines types.
  // #247 Slice B (Gate 3 amendment, 2026-08-31): the shape rule is UNIVERSAL -
  // no header/config forms anywhere; policy renders list-to-detail exactly
  // like projects/tasks (COA ruling D3 superseded). null = list view
  // (instance list); set = detail view.
  // Rendering Drivers stay on the list path (row expands with the editor).
  const isListToDetail = panel.recordTypeApiName != null && isHeaderLines;
  const [detailRecordId, setDetailRecordId] = useState<string | null>(openRecordId ?? null);
  const [detailEditing, setDetailEditing] = useState(false);
  const [graphRecordId, setGraphRecordId] = useState<string | null>(openRecordId ?? null);
  // 1.0.15: Clone / Convert made a new record - remount the list (refetch) and open it.
  const [listReloadKey, setListReloadKey] = useState(0);
  // 1.0.30: the message of the action that reopened a record survives the list reload.
  const [flash, setFlash] = useState<{ id: string; message: string } | null>(null);
  useEffect(() => {
    if (!flash) return;
    // Only for the reload that follows: a record opened again later starts without it.
    const timer = setTimeout(() => setFlash(null), 8000);
    return () => clearTimeout(timer);
  }, [flash]);
  const openCreatedRecord = (id: string, message?: string) => {
    setFlash(message ? { id, message } : null);
    setListReloadKey((k) => k + 1);
    setDetailRecordId(id);
    setDetailEditing(false);
    setGraphRecordId(id);
  };

  // I5.6.34 — sub-tab strip + description in stable position; body only changes
  return (
    <div className="space-y-3">
      {!hideSubTabs ? (
      <SubTabBar
        items={subTabs}
        activeId={panel.id}
        accent={accent}
        onSelect={setChildId}
        ariaLabel={`${tab.label} sub-elements`}
      />
      ) : null}
      {isOrgConfiguration ? (
        <PrimaryOrgPanel accent={accent}>
          {/* #298: Head/Deputy folded inside the Configuration card (Stephen 2026-09-13). */}
          <DivisionConfigPanel
            divisionId="executive"
            divisionLabel="Organization"
            accent={accent}
            embedded
          />
        </PrimaryOrgPanel>
      ) : panel.customPanel === "stock" ? (
        <StockListPanel />
      ) : panel.orgListPanel ? (
        <OrgListPanel list={panel.orgListPanel} accent={accent} summary={panel.summary} />
      ) : isOrganizationsSelf ? (
        <OrganizationsPanel accent={accent} />
      ) : isListToDetail ? (
        <ListingPanel
          key={"list-" + listReloadKey}
          panel={panel}
          accent={accent}
          viewMode="instances"
          expandedRowId={detailRecordId}
          onExpandedRowChange={(id) => {
            setDetailRecordId(id);
            setDetailEditing(false);
            if (id) setGraphRecordId(id);
          }}
          expandedEditing={detailEditing}
          onRowEdit={(id) => {
            setDetailRecordId(id);
            setDetailEditing(true);
            setGraphRecordId(id);
          }}
          onRowCancelEdit={() => setDetailEditing(false)}
          selectedRowId={graphRecordId}
          onRowSelect={setGraphRecordId}
          suppressTwinPreview={false}
          renderExpandedRow={(recordId) => (
            <div
              className="space-y-4 border-t border-border bg-muted/20 px-4 py-4 sm:px-6"
              style={{ boxShadow: `inset 3px 0 0 ${accent}` }}
            >
              <FormPanel
                key={recordId}
                panel={{ ...panel, id: panel.id + "-detail", summary: "" }}
                accent={accent}
                detailRecordId={recordId}
                startEditing={detailEditing}
                onEditingChange={setDetailEditing}
                publishTwin={graphRecordId === recordId}
                onRecordCreated={openCreatedRecord}
                flashMessage={flash?.id === recordId ? flash.message : ""}
              />
              <RelatedBox key={"relations-" + recordId} recordId={recordId} accent={accent} />
              <MoneyPanel key={"money-" + recordId} recordId={recordId} accent={accent} />
              <LinkedFromPanel key={"linked-" + recordId} recordId={recordId} accent={accent} />
              <ListingPanel
                panel={{ ...panel, id: panel.id + "-detail", summary: "" }}
                accent={accent}
                headerRecordId={recordId}
                suppressTwinPreview
              />
              <ExtraLineGroups panel={{ ...panel, id: panel.id + "-detail" }} accent={accent} headerRecordId={recordId} />
              {panel.recordTypeApiName === "production_product" ? <ProductStockPanel productId={recordId} /> : null}
            </div>
          )}
        />
      ) : isHeaderLines ? (
        <div className="space-y-4">
          <FormPanel
            panel={panel}
            accent={accent}
            onHeaderSaved={(id) => setHeaderRecordId(id)}
          />
          {panel.recordTypeApiName === "statistics" ? (
            <StatGraphPanel headerId={headerRecordId} />
          ) : null}
          <ListingPanel
            panel={panel}
            accent={accent}
            headerRecordId={headerRecordId}
            onHeaderRecord={setHeaderRecordId}
          />
          <ExtraLineGroups panel={panel} accent={accent} headerRecordId={headerRecordId} />
        </div>
      ) : panel.recordTypeApiName === "driver_pairing" || panel.recordTypeApiName === "executive_hat" ? (
        <ListingPanel
          key={"list-" + listReloadKey}
          panel={panel}
          accent={accent}
          viewMode="instances"
          expandedRowId={detailRecordId}
          onExpandedRowChange={(id) => {
            setDetailRecordId(id);
            setDetailEditing(false);
            if (id) setGraphRecordId(id);
          }}
          expandedEditing={detailEditing}
          onRowEdit={(id) => {
            setDetailRecordId(id);
            setDetailEditing(true);
            setGraphRecordId(id);
          }}
          onRowCancelEdit={() => setDetailEditing(false)}
          selectedRowId={graphRecordId}
          onRowSelect={setGraphRecordId}
          suppressTwinPreview={false}
          renderExpandedRow={(recordId) => (
            <div
              className="space-y-4 border-t border-border bg-muted/20 px-4 py-4 sm:px-6"
              style={{ boxShadow: `inset 3px 0 0 ${accent}` }}
            >
              <FormPanel
                key={recordId}
                panel={{ ...panel, id: panel.id + "-detail", summary: "" }}
                accent={accent}
                detailRecordId={recordId}
                startEditing={detailEditing}
                onEditingChange={setDetailEditing}
                publishTwin={graphRecordId === recordId}
                onRecordCreated={openCreatedRecord}
                flashMessage={flash?.id === recordId ? flash.message : ""}
              />
            </div>
          )}
        />
      ) : presentation === "listing" ? (
        <ListingPanel
          panel={panel}
          accent={accent}
          allowCreate={panel.recordTypeApiName !== "render_driver"}
        />
      ) : (
        <FormPanel panel={panel} accent={accent} />
      )}
    </div>
  );
}

/** Map 3D hub node id to tab + optional nested child (I5.6.19 / I5.6 board). */
function resolveNodeToTab(
  nodeId: string,
  config: ZoneConfig
): { tabId: string; childId: string } | null {
  for (const t of config.tabs) {
    if (t.id === nodeId) {
      return { tabId: t.id, childId: defaultChildIdForTab(t) };
    }
    if (t.children?.length) {
      for (const c of t.children) {
        if (c.id === nodeId) {
          return { tabId: t.id, childId: c.id };
        }
      }
    }
  }
  return null;
}

export function ZoneConfigView({
  config,
  chrome = "full",
  showTwin,
}: {
  config: ZoneConfig;
  chrome?: "full" | "embed";
  /** Override hub-twin visibility. Elements listings use the zone rail (Statistics pattern). */
  showTwin?: boolean;
}) {
  return (
    <TwinSlotProvider>
      <ZoneConfigViewBody config={config} chrome={chrome} showTwin={showTwin} />
    </TwinSlotProvider>
  );
}

function ZoneConfigViewBody({
  config,
  chrome = "full",
  showTwin,
}: {
  config: ZoneConfig;
  chrome?: "full" | "embed";
  showTwin?: boolean;
}) {
  const { preview } = useTwinSlot();
  const tabs = useMemo(() => organizationTabs(config), [config]);
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const [childId, setChildId] = useState(() =>
    tabs[0] ? defaultChildIdForTab(tabs[0]) : "",
  );
  const skipChildResetRef = useRef(false);

  const tab = useMemo(
    () => tabs.find((t) => t.id === active) ?? tabs[0],
    [active, tabs]
  );

  useEffect(() => {
    if (skipChildResetRef.current) {
      skipChildResetRef.current = false;
      return;
    }
    const next = tabs.find((t) => t.id === active);
    setChildId(next ? defaultChildIdForTab(next) : active);
  }, [active, tabs]);

  const subTabs = useMemo(() => (tab ? zoneSubTabs(tab) : []), [tab]);

  const focusedNodeId = useMemo(
    () => twinFocusNodeId(config.id, active, childId),
    [config.id, active, childId],
  );

  const [openRecord, setOpenRecord] = useState<{ key: string; id: string } | null>(null);
  const selectTab = useCallback((tabId: string) => {
    skipChildResetRef.current = false;
    setOpenRecord(null);
    setActive(tabId);
  }, []);

  const openRecordOn = useCallback(
    (typeApiName: string, recordId: string) => {
      for (const t of tabs) {
        const child = zoneSubTabs(t).find((c) => c.recordTypeApiName === typeApiName);
        if (!child) continue;
        skipChildResetRef.current = t.id !== active;
        setActive(t.id);
        setChildId(child.id);
        setOpenRecord({ key: t.id + ":" + child.id, id: recordId });
        return true;
      }
      return false;
    },
    [tabs, active],
  );

  const handleNodeClick = useCallback(
    (node: { id: string }) => {
      const resolved = resolveNodeToTab(node.id, { ...config, tabs });
      if (!resolved) return;
      skipChildResetRef.current = true;
      setActive(resolved.tabId);
      setChildId(resolved.childId);
    },
    [config, tabs]
  );

  const hubZone = isHubZone(config.id) ? config.id : null;
  /** Custom Records has no 3D hub. Statistics still gets the stat-graph twin on its home listing. */
  const statsPreviewTwin = config.id === "custom-records" && active === "statistics";
  /**
   * Zone the twin pane mounts for. The Statistics preview borrows Environment:
   * the pane needs a hub zone, and it never draws the 3D scene on this tab.
   */
  const twinZone: ZoneId | null = hubZone ?? (statsPreviewTwin ? "environment" : null);
  const showHubTwin = showTwin ?? Boolean(twinZone);

  const twinStorageKey = `mc.spatialTwinOpen.${config.id}`;
  const [twinOpen, setTwinOpen] = useState(true);
  const [twinHydrated, setTwinHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(twinStorageKey);
      if (raw === "0") setTwinOpen(false);
      else if (raw === "1") setTwinOpen(true);
    } catch {
      /* ignore */
    }
    setTwinHydrated(true);
  }, [twinStorageKey]);

  const setTwinOpenPersist = useCallback(
    (open: boolean) => {
      setTwinOpen(open);
      try {
        localStorage.setItem(twinStorageKey, open ? "1" : "0");
      } catch {
        /* ignore */
      }
    },
    [twinStorageKey]
  );

  return (
    <div className="space-y-3">
      {chrome === "full" ? (
      <PageHeader
        title={config.title}
        subtitle={config.subtitle}
        accent={config.accent}
        tabs={tabs.map((t) => ({
          id: t.id,
          label: t.label,
          count:
            t.children && t.children.length > 0
              ? NO_RECORDS_SELF_TAB.has(t.id)
                ? t.children.length
                : t.children.length + 1
              : undefined,
        }))}
        tabsValue={tab?.id ?? ""}
        onTabChange={selectTab}
        tabsAriaLabel={`${config.title} elements`}
      />
      ) : null}

      {chrome === "full" && tab && subTabs.length > 0 ? (
        <SubTabBar
          items={subTabs}
          activeId={subTabs.find((c) => c.id === childId)?.id ?? subTabs[0].id}
          accent={config.accent}
          onSelect={(id) => {
            setOpenRecord(null);
            setChildId(id);
          }}
          ariaLabel={`${tab.label} sub-elements`}
        />
      ) : null}

      <div role="tabpanel" className="relative flex min-h-[max(640px,calc(100dvh-13rem))] flex-col gap-4 lg:flex-row lg:items-start">
        <div className="flex min-h-[640px] min-w-0 flex-1 flex-col">
          {tab && (
            <OpenRecordContext.Provider value={openRecordOn}>
              <TabPanel
                key={active + ":" + childId + ":" + (openRecord?.key === active + ":" + childId ? openRecord.id : "")}
                tab={tab}
                accent={config.accent}
                childId={childId}
                setChildId={setChildId}
                hideSubTabs
                openRecordId={openRecord?.key === active + ":" + childId ? openRecord.id : undefined}
              />
            </OpenRecordContext.Provider>
          )}
        </div>

        {showHubTwin && twinZone ? (
          <div className="sticky top-3 z-20 hidden lg:flex shrink-0 items-start self-start" style={{ paddingLeft: 10 }}>
            <button
              type="button"
              onClick={() => setTwinOpenPersist(!twinOpen)}
              className="hidden lg:flex z-10 mt-2 h-20 w-5 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
              aria-pressed={twinOpen}
              aria-controls={`spatial-twin-drawer-${config.id}`}
              title={twinOpen ? "Collapse spatial twin" : "Expand spatial twin"}
            >
              {twinOpen ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
              <span className="sr-only">{twinOpen ? "Collapse twin" : "Expand twin"}</span>
            </button>
            {twinOpen ? (
              <div data-hydrated={twinHydrated ? "1" : "0"}>
                <SpatialTwinPane
                  zoneId={config.id}
                  hubZone={twinZone}
                  focusedNodeId={focusedNodeId}
                  onNodeClick={handleNodeClick}
                  preview={preview}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Mobile (Stephen 23:22): the twin floats in from the bottom edge —
            right-side handle pill, drag/tap to pull up or push away, remembered. */}
        {showHubTwin && twinZone ? (
          <FloatTwinDock
            zoneId={config.id}
            hubZone={twinZone}
            focusedNodeId={focusedNodeId}
            onNodeClick={handleNodeClick}
            preview={preview}
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * 1.0.29 (line-groups.ts): a record's extra tables of lines, such as a Product's Units and Reorder
 * Levels, each shown as its own lines table under the main one.
 */
function ExtraLineGroups({ panel, accent, headerRecordId }: { panel: ZoneTab; accent: string; headerRecordId: string | null }) {
  const [groups, setGroups] = useState<Array<{ key: string; label: string }>>([]);
  useEffect(() => {
    if (!panel.recordTypeApiName || panel.structure !== "header_lines") return;
    const controller = new AbortController();
    void fetch("/api/catalog/record-types/" + encodeURIComponent(panel.recordTypeApiName), { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setGroups((json?.data?.type?.line_groups as Array<{ key: string; label: string }> | undefined) ?? []))
      .catch(() => undefined);
    return () => controller.abort();
  }, [panel.recordTypeApiName, panel.structure]);
  if (!groups.length || !headerRecordId) return null;
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} className="space-y-2" aria-label={g.label}>
          <h3 className="text-sm font-semibold">{g.label}</h3>
          <ListingPanel
            panel={{ ...panel, id: panel.id + "-group-" + g.key, summary: "" }}
            accent={accent}
            headerRecordId={headerRecordId}
            suppressTwinPreview
            lineGroup={g.key}
          />
        </section>
      ))}
    </>
  );
}

/**
 * 1.0.15 record actions beside Edit: Clone (any record) and Convert to invoice
 * (a quote or estimate made in VBA; integrated records convert in their own
 * system). Both go through the save pipeline on the server.
 */
type TypeAction = {
  key: string;
  label: string;
  busy_label?: string;
  hint?: string;
  when?: Array<{ field: string; value: string; not?: boolean }>;
  then: "open" | "open_here" | "reload";
  set?: { field: string; value: string };
  disabled_when?: Array<{ field: string; value: string; not?: boolean }>;
  disabled_hint?: string;
  confirm?: string;
  message?: string;
  message_none?: string;
};

/**
 * 1.0.30 (notices.ts): what to know about the open record that its fields don't say, with the
 * steps to put it right (a shipment whose invoice changed after it was made).
 */
function RecordNoticesBox({ recordId, refreshKey }: { recordId: string; refreshKey: string }) {
  const [notices, setNotices] = useState<Array<{ code: string; level: string; message: string; steps?: string[] }>>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/records/${recordId}/notices`, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setNotices(Array.isArray(json?.data) ? json.data : []))
      .catch(() => undefined);
    return () => controller.abort();
  }, [recordId, refreshKey]);
  if (!notices.length) return null;
  return (
    <div className="mb-5 space-y-2" data-record-notices>
      {notices.map((n) => (
        <div
          key={n.code}
          role={n.level === "warning" ? "alert" : "note"}
          className={
            n.level === "warning"
              ? "rounded-md border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm"
              : "rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
          }
        >
          <p className={n.level === "warning" ? "font-medium" : undefined}>{n.message}</p>
          {n.steps?.length ? (
            <>
              <p className="mt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">To put it right</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                {n.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function RecordActions({
  recordId,
  values,
  typeApiName,
  onCreated,
  onShipment,
  onError,
}: {
  recordId: string;
  values: Record<string, string>;
  typeApiName: string;
  onCreated: (id: string, message: string) => void;
  onShipment?: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState("");
  const openRecord = useContext(OpenRecordContext);
  // 1.0.30 (state_stock.md §10.4): the record type's own buttons (Create shipment, Receive stock,
  // Fill with this Location's products, Take the lines from the invoice again …). Each calls
  // POST /api/records/<id>/<key>.
  const [typeActions, setTypeActions] = useState<TypeAction[]>([]);
  useEffect(() => {
    if (!typeApiName) return;
    const controller = new AbortController();
    void fetch("/api/catalog/record-types/" + encodeURIComponent(typeApiName), { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setTypeActions(((json?.data?.type?.all_actions ?? json?.data?.type?.actions) as TypeAction[] | undefined) ?? []))
      .catch(() => undefined);
    return () => controller.abort();
  }, [typeApiName]);
  const holds = (c: { field: string; value: string; not?: boolean }) => {
    const have = String(values[c.field] ?? "").trim();
    const want = String(c.value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
    const hit = want.length ? want.includes(have) : have === "";
    return c.not ? !hit : hit;
  };
  const runTypeAction = async (action: TypeAction) => {
    if (action.confirm && !window.confirm(action.confirm)) return;
    setBusy(action.key);
    onError("");
    try {
      // 1.0.32: a `set` button (sets one field) goes through the one action route; others have their own.
      const res = action.set
        ? await fetch(`/api/records/${recordId}/action`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: action.key }) })
        : await fetch(`/api/records/${recordId}/${action.key}`, { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        onError(json?.error?.message ?? "That did not work.");
        return;
      }
      const made = (json?.data ?? {}) as { id?: string; type_api_name?: string; data?: Record<string, unknown> };
      const number = String(Object.entries(made.data ?? {}).find(([k, v]) => /_number$/.test(k) && String(v ?? "").trim())?.[1] ?? "");
      const hasAdded = json?.meta && "added" in json.meta;
      const added = Number(json?.meta?.added ?? 0);
      const say = (hasAdded && added === 0 && action.message_none ? action.message_none : action.message ?? "Done.")
        .replace("{number}", number)
        .replace("{added}", `${added} line${added === 1 ? "" : "s"}`)
        .replace(/  +/g, " ");
      if (action.then === "open_here" && made.id) {
        // A copy lands in this same list: reload it and open the new record.
        onCreated(made.id, say);
        return;
      }
      if (action.then === "open" && made.id && made.type_api_name) {
        // The new record lives on its own tab (Production → Shipments, say); this record lists it under Linked from.
        if (!openRecord?.(made.type_api_name, made.id)) onShipment?.(say);
        return;
      }
      onCreated(recordId, say);
    } finally {
      setBusy("");
    }
  };
  // 1.0.20: Issue token on an Access-token Credential (state_integrations.md §3.2).
  const tokenCredential =
    typeApiName === "vendor_credential" && (values.auth_type === "token" || !values.auth_type);
  // 1.0.20: Integration buttons and the received-copy notice (state_integrations.md §3.6, §3.9).
  const runIntegration = async (action: "run" | "resend" | "repull") => {
    if (action !== "run" && !window.confirm(action === "resend" ? "Queue every matching record again? The partner updates its copies; nothing is duplicated." : "Ask the partner for everything that matches on the next pull?")) return;
    setBusy(action);
    onError("");
    try {
      const res = await fetch("/api/exchange/actions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ integration_id: recordId, action }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) onError(json?.error?.message ?? "That did not work.");
      else window.alert(json?.data?.message ?? "Done.");
    } finally {
      setBusy("");
    }
  };
  const isIntegration = typeApiName === "vendor_integration";
  const pushSender = isIntegration && values.direction === "send" && (values.mode || "push") === "push";
  const puller = isIntegration && values.direction === "receive" && values.mode === "pull";
  const copyOf = /^[0-9a-f-]{36}:/.test(String(values.external_id ?? ""));
  const cls = "rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50";
  const renderAction = (action: TypeAction) => {
    const off = (action.disabled_when ?? []).length > 0 && (action.disabled_when ?? []).some(holds);
    return (
      <button key={action.key} type="button" className={cls} disabled={!!busy || off} title={off ? action.disabled_hint ?? action.hint : action.hint} onClick={() => void runTypeAction(action)}>
        {busy === action.key ? action.busy_label ?? "Working…" : action.label}
      </button>
    );
  };
  return (
    <>
      {typeActions
        .filter((action) => (action.when ?? []).every(holds))
        .filter((action) => action.key !== "clone")
        .map((action) => renderAction(action))}
      {copyOf ? (
        <span className="text-xs text-muted-foreground" title="This record was received from an integration.">
          {values.source_deleted_at
            ? `Deleted at the source on ${String(values.source_deleted_at).slice(0, 10)}; kept here.`
            : "Kept in step by an integration: changes here are replaced on the next sync."}
        </span>
      ) : null}
      {pushSender || puller ? (
        <button type="button" className={cls} disabled={!!busy} title="Run this integration now" onClick={() => void runIntegration("run")}>
          {busy === "run" ? "Running…" : "Run now"}
        </button>
      ) : null}
      {pushSender ? (
        <button type="button" className={cls} disabled={!!busy} title="Queue every matching record again" onClick={() => void runIntegration("resend")}>
          {busy === "resend" ? "Queuing…" : "Resend all"}
        </button>
      ) : null}
      {puller ? (
        <button type="button" className={cls} disabled={!!busy} title="Ask for everything that matches on the next pull" onClick={() => void runIntegration("repull")}>
          {busy === "repull" ? "…" : "Pull everything again"}
        </button>
      ) : null}
      {tokenCredential ? (
        <IssueTokenButton credentialId={recordId} hasToken={(values.configuration ?? "").includes("token_hash")} className={cls} onError={onError} />
      ) : null}
      {/* 1.0.27: Print templates (Custom Records → Print Templates). Hidden when the type has none. */}
      {typeApiName !== "print_template" ? (
        <PrintMenu recordId={recordId} className={cls} onSaved={(message) => onCreated(recordId, message)} onError={onError} />
      ) : null}
      {/* Clone (and any other button every record has) stays last. */}
      {typeActions.filter((action) => action.key === "clone" && (action.when ?? []).every(holds)).map((action) => renderAction(action))}
    </>
  );
}
