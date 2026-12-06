"use client";
import type { OrganizationListUse } from "@/lib/organizations/lists";
import { sortByLabel } from "@/lib/ui/sort-options";
import { fieldWithSameLabel } from "@/lib/catalog/field-labels";
import type { LookupFilter } from "@/lib/catalog/lookup-filter";
import type { AutoNumber } from "@/lib/records/auto-number";
import { LayoutEditorWrapper } from "@/components/settings/layout-editor-wrapper";
import { PrintTemplatesEditor } from "@/components/print/template-maker";
import { RetiredPanel } from "@/components/settings/retired-panel";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KindBadge } from "@/components/ui/kind-badge";
import { PageHeader } from "@/components/ui/page-header";
import { SubTabBar } from "@/components/ui/sub-tab-bar";
import { theme } from "@/lib/theme";
import { BooleanSwitch } from "@/components/ui/boolean-switch";
import { cn } from "@/lib/utils";
import { SummaryConfigEditor, summaryFieldOptions } from "@/components/settings/summary-config-editor";
import { FieldCalcEditor, type UnitOfRule } from "@/components/settings/field-calc-editor";
import type { TakenFrom } from "@/lib/records/taken-from";
import { TypeEngineEditor, type EngineDraft } from "@/components/settings/type-engine-editor";
import { PicklistEditor } from "@/components/settings/picklist-editor";
import { SUMMARY_AGGREGATES, type SummaryConfig } from "@/lib/records/summary-fields";
import { CUSTOM_API_PREFIX, customApiBody, normalizeCustomApiName } from "@/lib/catalog/custom-namespace";
import {
  ColumnHeaders,
  rowClickIsToggle,
  sortByText,
  toggleSort,
  usePersistedColumnOrder,
  type TableSort,
} from "@/components/settings/records-table";

type Parent = { parent_kind: string; parent_api_name: string; label: string; group?: string; baked_in_tabs: string[] };
type SelectOption = string | { value: string; label: string; group?: string };
type RT = { id?: string; api_name: string; label: string; description?: string; parent_kind: string; parent_api_name: string; structure: string; object_api_name: string; is_system?: boolean; active?: boolean; show_as_tab?: boolean; sort_order?: number } & EngineDraft;
type FD = { id?: string; api_name: string; label: string; data_type: string; value_set_api_name: string | null; lookup_object_api_name?: string | null; lookup_delete_rule?: string | null; object_api_name?: string; is_system?: boolean; active?: boolean; is_required?: boolean; zone_role?: "header" | "list" | null; show_in_column?: boolean; summary?: SummaryConfig | null; formula?: string | null; default_formula?: string | null; organization_list?: OrganizationListUse | null; lookup_filter?: LookupFilter | null; auto_number?: AutoNumber | null; line_group?: string | null; unit_of?: UnitOfRule | null; taken_from?: TakenFrom | null; is_money?: boolean };
type VS = { id?: string; api_name: string; label: string; description?: string; is_system?: boolean; keeps_order?: boolean };
type VSI = { id: string; api_value: string; label: string; sort_order: number; active: boolean };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, credentials: "include" });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || res.statusText);
  return json as T;
}

// I5.6.33 round-2 item 6 - labeled data types, grouped (CreateForm renders optgroups
// when every option carries a group). Plain values stay the wire format.
const DATA_TYPES: SelectOption[] = [
  { value: "text", label: "Text", group: "Text" },
  { value: "long_text", label: "Long text", group: "Text" },
  { value: "text_list", label: "Text list (numbered entries)", group: "Text" },
  { value: "email", label: "Email", group: "Text" },
  { value: "url", label: "URL", group: "Text" },
  { value: "phone", label: "Phone", group: "Text" },
  { value: "number", label: "Number", group: "Numeric" },
  { value: "boolean", label: "Checkbox (true/false)", group: "Numeric" },
  { value: "date", label: "Date", group: "Date & time" },
  { value: "datetime", label: "Date & time", group: "Date & time" },
  { value: "picklist", label: "Picklist (single choice)", group: "Choice" },
  { value: "multipicklist", label: "Multi-picklist (multiple choices)", group: "Choice" },
  { value: "lookup", label: "Lookup (link to another record type)", group: "Relation" },
  { value: "multi_lookup", label: "Multi-lookup (link to several records)", group: "Relation" },
  { value: "image_gallery", label: "Image gallery (up to 10)", group: "Media" },
  { value: "attachments", label: "Attachments (any allowed file, up to 10)", group: "Media" },
  { value: "summary", label: "Summary (total of a lines field)", group: "Calculated" },
  { value: "formula", label: "Formula (calculated from other fields)", group: "Calculated" },
];

/** J3: UI label for a structure value (API value stays header_lines). */
function labeledSorted(
  items: { value: string; label: string; group?: string }[],
): { value: string; label: string; group?: string }[] {
  return [...items].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
  );
}

function typeOptionsByParent(
  types: RT[],
  parents: Parent[],
  valueKey: "api_name" | "object_api_name" = "api_name",
): SelectOption[] {
  const grouped: SelectOption[] = [];
  const seen = new Set<string>();
  for (const p of parents) {
    const group = (p.group ? p.group + " · " : "") + p.label;
    const items = labeledSorted(
      types
        .filter((t) => t.parent_kind === p.parent_kind && t.parent_api_name === p.parent_api_name)
        .map((t) => ({
          value: valueKey === "object_api_name" ? t.object_api_name : t.api_name,
          label: t.label || t.api_name,
          group,
        })),
    );
    for (const item of items) {
      if (seen.has(item.value)) continue;
      seen.add(item.value);
      grouped.push(item);
    }
  }
  const orphans = labeledSorted(
    types
      .filter((t) => !seen.has(valueKey === "object_api_name" ? t.object_api_name : t.api_name))
      .map((t) => ({
        value: valueKey === "object_api_name" ? t.object_api_name : t.api_name,
        label: t.label || t.api_name,
        group: "Other",
      })),
  );
  return [...grouped, ...orphans];
}

function structureLabel(value: string): string {
  if (value === "header_lines") return "Header and lines";
  if (value === "header") return "Header";
  return "Lines";
}

/** L1: placement cell for the Fields table (Header and lines types only). */
function placementCell(f: FD): ReactNode {
  if (f.zone_role === "header") return <Badge variant="outline" className="text-[10px]">Header</Badge>;
  if (f.zone_role === "list") return <Badge variant="outline" className="text-[10px]">Lines</Badge>;
  return <span className="text-xs text-muted-foreground">—</span>;
}
/* ── Sample data label prefix helper (I5.6.42 #207 C) ── */
function formatSampleLabel(label: string, _isSystem: boolean): string {
  return label;
}

/* ── Standard / DB Core badge ── */
function StandardBadge({ isSystem }: { isSystem: boolean }) {
  return <KindBadge isSystem={isSystem} className="ml-2" />;
}

/* ── Record ID display ── */
function RecordIdDisplay({ id }: { id?: string }) {
  if (!id) return null;
  return <span className="ml-2 font-mono text-[10px] text-muted-foreground">#{id}</span>;
}




/* ── Inline create form ── */
function CreateForm({ fields, accent, onSubmit, onCancel, busy, submitLabel, initialValues }: {
  fields: { key: string; label: string; type?: "text" | "select" | "textarea" | "custom-parent" | "checkbox"; options?: SelectOption[]; placeholder?: string; showWhen?: (vals: Record<string, string>) => boolean; customApi?: boolean }[];
  accent: string;
  onSubmit: (vals: Record<string, string>) => void;
  onCancel: () => void;
  busy: boolean;
  submitLabel: string;
  initialValues?: Record<string, string>;
}) {
  const [vals, setVals] = useState<Record<string, string>>(initialValues ?? {});
  return (
    <div className="border-t border-border bg-muted/20 px-4 py-4 sm:px-6" style={{ boxShadow: `inset 3px 0 0 ${accent}` }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {fields.map((f) => {
          if (f.showWhen && !f.showWhen(vals)) return null;
          const v = vals[f.key] ?? "";
          if (f.type === "checkbox") {
            const checked = v === "true" || v === "on";
            return (
              <div key={f.key} className="self-end pb-2">
                <BooleanSwitch
                  checked={checked}
                  label={f.label}
                  onChange={(next) => setVals((s) => ({ ...s, [f.key]: next ? "true" : "" }))}
                />
              </div>
            );
          }
          if (f.type === "select") {
            return (
              <label key={f.key} className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">{f.label}</span>
                <select
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  value={v}
                  onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value }))}
                >
                  <option value="">Select…</option>
                  {(() => {
                    const options = f.options ?? [];
                    const grouped = options.every((option) => typeof option !== "string" && Boolean(option.group));
                    if (grouped) {
                      const groups = new Map<string, Exclude<SelectOption, string>[]>();
                      for (const option of options as Exclude<SelectOption, string>[]) {
                        const group = option.group!;
                        groups.set(group, [...(groups.get(group) ?? []), option]);
                      }
                      return [...groups].map(([group, groupOptions]) => (
                        <optgroup key={group} label={group}>
                          {groupOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </optgroup>
                      ));
                    }
                    return options.map((option) => {
                      const value = typeof option === "string" ? option : option.value;
                      const label = typeof option === "string" ? option : option.label;
                      return <option key={value} value={value}>{label}</option>;
                    });
                  })()}
                </select>
              </label>
            );
          }
          if (f.type === "custom-parent") {
            return (
              <label key={f.key} className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">{f.label}</span>
                <select aria-label="Parent" className="w-full rounded-md border-2 border-primary/50 bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" value={v} onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value }))}>
                  <option value="">Select…</option>
                  {(f.options ?? []).every((option) => typeof option !== "string" && Boolean(option.group)) ? [...new Set((f.options ?? []).map((option) => typeof option === "string" ? "Other" : option.group!))].map((group) => <optgroup key={group} label={group}>{(f.options ?? []).filter((option) => typeof option !== "string" && option.group === group).map((option) => typeof option === "string" ? null : <option key={option.value} value={option.value}>{option.label}</option>)}</optgroup>) : null}
                </select>
              </label>
            );
          }
          if (f.type === "textarea") {
            return (
              <label key={f.key} className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-4">
                <span className="text-xs font-medium text-muted-foreground">{f.label}</span>
                <textarea
                  className="min-h-[72px] w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder={f.placeholder}
                  value={v}
                  onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              </label>
            );
          }
          return (
            <label key={f.key} className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{f.label}</span>
              {f.customApi ? (
                <div className="flex overflow-hidden rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
                  <span className="flex items-center border-r border-input bg-muted px-2.5 font-mono text-sm text-muted-foreground">
                    {CUSTOM_API_PREFIX}
                  </span>
                  <input
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm outline-none"
                    placeholder={f.placeholder ?? "priority"}
                    value={customApiBody(v)}
                    onChange={(e) =>
                      setVals((s) => ({ ...s, [f.key]: normalizeCustomApiName(e.target.value) }))
                    }
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </div>
              ) : (
                <input
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder={f.placeholder ?? f.label}
                  value={v}
                  onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              )}
            </label>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => onSubmit(vals)} style={{ backgroundColor: accent }} className="text-white">
          {submitLabel}
        </Button>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
      </div>

    </div>
  );
}
/* ── Expandable row wrapper ── */
function ExpandRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr className="border-b border-border">
      <td colSpan={colSpan} className="p-0">{children}</td>
    </tr>
  );
}

const TYPE_COL_DEFAULTS = ["system", "kind", "api_name", "label", "parent", "structure", "actions"] as const;
const FIELD_COL_DEFAULTS = ["object", "kind", "api_name", "label", "data_type", "placement", "lookup", "actions"] as const;
const PICKLIST_COL_DEFAULTS = ["system", "kind", "api_name", "label", "options", "actions"] as const;
type TypeColKey = (typeof TYPE_COL_DEFAULTS)[number];
type FieldColKey = (typeof FIELD_COL_DEFAULTS)[number];
type PicklistColKey = (typeof PICKLIST_COL_DEFAULTS)[number];

const TYPE_COL_META: Record<TypeColKey, { label: string; sortKey?: string }> = {
  system: { label: "System", sortKey: "system" },
  kind: { label: "Kind", sortKey: "kind" },
  api_name: { label: "API name", sortKey: "api_name" },
  label: { label: "Label", sortKey: "label" },
  parent: { label: "Parent", sortKey: "parent" },
  structure: { label: "Structure", sortKey: "structure" },
  actions: { label: "Actions" },
};

const FIELD_COL_META: Record<FieldColKey, { label: string; sortKey?: string }> = {
  object: { label: "Object", sortKey: "object" },
  kind: { label: "Kind", sortKey: "kind" },
  api_name: { label: "API name", sortKey: "api_name" },
  label: { label: "Label", sortKey: "label" },
  data_type: { label: "Type", sortKey: "data_type" },
  placement: { label: "Placement", sortKey: "placement" },
  lookup: { label: "Value set / Lookup", sortKey: "lookup" },
  actions: { label: "Actions" },
};

const PICKLIST_COL_META: Record<PicklistColKey, { label: string; sortKey?: string }> = {
  system: { label: "System", sortKey: "system" },
  kind: { label: "Kind", sortKey: "kind" },
  api_name: { label: "API name", sortKey: "api_name" },
  label: { label: "Label", sortKey: "label" },
  options: { label: "Options", sortKey: "options" },
  actions: { label: "Actions" },
};

const TYPE_COLS_KEY = "mc.records-editor.type-columns";
const FIELD_COLS_KEY = "mc.records-editor.field-columns";
const PICKLIST_COLS_KEY = "mc.records-editor.picklist-columns";

const EDITOR_TABS = ["types", "fields", "picklists", "layouts", "print", "retired"] as const;
type EditorTab = (typeof EDITOR_TABS)[number];

function isEditorTab(value: string | null): value is EditorTab {
  return !!value && (EDITOR_TABS as readonly string[]).includes(value);
}

function recordsEditorHref(opts: { tab?: EditorTab; type?: string; parent?: string }): string {
  const params = new URLSearchParams();
  if (opts.parent) params.set("parent", opts.parent);
  if (opts.tab && opts.tab !== "types") params.set("tab", opts.tab);
  if (opts.type) params.set("type", opts.type);
  const q = params.toString();
  return q ? "/records-editor?" + q : "/records-editor";
}

export function RecordsEditor() {
  const [parents, setParents] = useState<Parent[]>([]);
  const [types, setTypes] = useState<RT[]>([]);
  const [valueSets, setValueSets] = useState<VS[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = searchParams.get("tab");
  const section: EditorTab = isEditorTab(urlTab) ? urlTab : "types";
  const layoutFocusType = searchParams.get("type") || "";
  const [subTab, setSubTab] = useState<string>("configuration");

  // Types state
  const [showTypeForm, setShowTypeForm] = useState(false);
  const [expandedType, setExpandedType] = useState<string | null>(null);
  const [parentFilter, setParentFilter] = useState(() => searchParams.get("parent") || "");
  const [typeSort, setTypeSort] = useState<TableSort>({ key: "api_name", dir: "asc" });
  const [fieldSort, setFieldSort] = useState<TableSort>({ key: "api_name", dir: "asc" });
  const [typeCols, reorderTypeCols] = usePersistedColumnOrder(TYPE_COLS_KEY, TYPE_COL_DEFAULTS);
  const [fieldCols, reorderFieldCols] = usePersistedColumnOrder(FIELD_COLS_KEY, FIELD_COL_DEFAULTS);
  const [picklistCols, reorderPicklistCols] = usePersistedColumnOrder(PICKLIST_COLS_KEY, PICKLIST_COL_DEFAULTS);
  const [typeDragOver, setTypeDragOver] = useState<string | null>(null);
  const [fieldDragOver, setFieldDragOver] = useState<string | null>(null);
  const [picklistDragOver, setPicklistDragOver] = useState<string | null>(null);
  const [vsSort, setVsSort] = useState<TableSort>({ key: "api_name", dir: "asc" });
  const [vsKindFilter, setVsKindFilter] = useState<"" | "standard" | "custom">("");
  const [vsFilter, setVsFilter] = useState("");
  const [layoutParentFilter, setLayoutParentFilter] = useState("");
  const [layoutKindFilter, setLayoutKindFilter] = useState<"" | "standard" | "custom">("");
  const [layoutStructureFilter, setLayoutStructureFilter] = useState("");
  const [layoutSearch, setLayoutSearch] = useState("");
  const [editingType, setEditingType] = useState<Record<string, Partial<RT>>>({});

  const [typeFields, setTypeFields] = useState<Record<string, FD[]>>({});

  // Fields state
  const [allFields, setAllFields] = useState<FD[]>([]);
  const [showFieldForm, setShowFieldForm] = useState(false);
  const [expandedField, setExpandedField] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<Record<string, Partial<FD>>>({});
  const [fieldDeletePending, setFieldDeletePending] = useState<null | {
    objectApiName: string;
    apiName: string;
    label: string;
    isSystem: boolean;
    mode: "retire" | "delete";
    references?: number;
  }>(null);
  const [typeDeletePending, setTypeDeletePending] = useState<null | {
    apiName: string;
    label: string;
    isSystem: boolean;
    mode: "retire" | "delete";
  }>(null);
  const [fieldFilter, setFieldFilter] = useState("");
  const [fieldTypeFilter, setFieldTypeFilter] = useState("");
  const [fieldKindFilter, setFieldKindFilter] = useState<"" | "standard" | "custom">("");
  const [selectedTypeForFields, setSelectedTypeForFields] = useState<string>("");

  // Picklists state
  const [showVsForm, setShowVsForm] = useState(false);
  const [expandedVs, setExpandedVs] = useState<string | null>(null);
  const [vsItems, setVsItems] = useState<Record<string, VSI[]>>({});
  const [optText, setOptText] = useState<Record<string, string>>({});
  /** Pending picklist option delete — prompts for replacement when refs exist */
  const [deletePending, setDeletePending] = useState<null | {
    vsApiName: string;
    apiValue: string;
    label: string;
    referenceCount: number;
    remaining: { api_value: string; label: string }[];
    replacement: string;
  }>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const rt = await api<{ data: RT[]; parents: Parent[] }>("/api/catalog/record-types?include_inactive=1");
      setTypes(rt.data);
      setParents(rt.parents || []);
      const vs = await api<{ data: VS[] }>("/api/catalog/value-sets");
      setValueSets(vs.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Load all fields for the Fields tab
  const loadAllFields = useCallback(async () => {
    setError(null);
    try {
      const allTypes = types;
      const all: FD[] = [];
      for (const t of allTypes) {
        try {
          const detail = await api<{ data: { fields: FD[] } }>("/api/catalog/record-types/" + t.api_name);
          const fields = (detail.data.fields || []).map((f) => ({ ...f, object_api_name: t.object_api_name }));
          all.push(...fields);
        } catch { /* skip types that error */ }
      }
      setAllFields(all);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load fields");
    }
  }, [types]);

  useEffect(() => {
    if (section === "fields" && types.length > 0 && allFields.length === 0) {
      void loadAllFields();
    }
  }, [section, types, allFields.length, loadAllFields]);

  // Load picklist items for a value set
  const loadVsItems = async (apiName: string) => {
    try {
      const detail = await api<{ data: VS & { items: VSI[] } }>("/api/catalog/value-sets/" + apiName);
      setVsItems((prev) => ({ ...prev, [apiName]: detail.data.items || [] }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load options");
    }
  };
  const loadTypeFields = async (apiName: string) => {
    try {
      const detail = await api<{ data: { fields: FD[] } }>("/api/catalog/record-types/" + apiName);
      setTypeFields((prev) => ({ ...prev, [apiName]: detail.data.fields || [] }));
    } catch { /* skip */ }
  };

  // ── Types handlers ──
  const createType = async (vals: Record<string, string>) => {
    setBusy(true); setError(null); setStatus(null);
    const [pKind, pApi] = (vals.parent || parentFilter || "faculty:public").split(":");
    try {
      await api("/api/catalog/record-types", {
        method: "POST",
        body: JSON.stringify({
          api_name: normalizeCustomApiName(vals.api_name),
          label: vals.label,
          description: vals.description || "",
          parent_kind: pKind,
          parent_api_name: pApi,
          structure: vals.structure || "list",
          show_as_tab: true,
        }),
      });
      setStatus("Created " + vals.api_name);
      setShowTypeForm(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Create failed");
    } finally {
      setBusy(false);
    }
  };

  const updateType = async (apiName: string, patch: Partial<RT>) => {
    setBusy(true); setError(null); setStatus(null);
    try {
      await api("/api/catalog/record-types/" + apiName, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setStatus("Updated " + apiName);
      setExpandedType(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  // ── Fields handlers ──
  const createField = async (vals: Record<string, string>) => {
    setBusy(true); setError(null); setStatus(null);
    try {
      const object_api_name = vals.object_api_name || selectedTypeForFields || types.find((t) => t.api_name === vals.type)?.object_api_name || vals.type;
      if (!object_api_name) { setError("Select a type first"); setBusy(false); return; }
      await api("/api/catalog/fields", {
        method: "POST",
        body: JSON.stringify({
          object_api_name,
          api_name: normalizeCustomApiName(vals.api_name),
          label: vals.label,
          data_type: vals.data_type || "text",
          value_set_api_name: vals.data_type === "picklist" || vals.data_type === "multipicklist" ? (vals.value_set_api_name || null) : null,
          lookup_object_api_name: vals.data_type === "lookup" || vals.data_type === "multi_lookup" ? (vals.lookup_object_api_name || null) : null,
          lookup_delete_rule: vals.lookup_delete_rule || null,
          zone_role: vals.data_type === "summary" ? "header" : vals.zone_role || null,
          show_in_column: vals.show_in_column === "true" || vals.show_in_column === "on",
          // 1.0.15: Formula fields, calculated defaults and lookup filters.
          ...(vals.data_type === "formula" ? { formula: vals.formula || "" } : {}),
          ...((vals.data_type === "number" || vals.data_type === "currency") && vals.default_formula?.trim()
            ? { default_formula: vals.default_formula.trim() }
            : {}),
          // 1.0.26: Number automatically (header Text fields).
          ...(vals.data_type === "text" && vals.zone_role !== "list" && (vals.auto_number === "true" || vals.auto_number === "on")
            ? { auto_number: { prefix: vals.auto_number_prefix ?? "", digits: Number(vals.auto_number_digits) || 4 } }
            : {}),
          ...(vals.data_type === "lookup" && vals.lookup_filter_field?.trim()
            ? {
                lookup_filter: vals.lookup_filter_from_field?.trim()
                  ? { field: vals.lookup_filter_field.trim(), value: "", from_field: vals.lookup_filter_from_field.trim() }
                  : { field: vals.lookup_filter_field.trim(), value: vals.lookup_filter_value ?? "" },
              }
            : {}),
          // 1.0.14: Summary fields - how to total the lines.
          ...(vals.data_type === "summary"
            ? {
                summary: {
                  aggregate: vals.summary_aggregate || "sum",
                  source_field: vals.summary_source_field || null,
                  filter_field: vals.summary_filter_field || null,
                  filter_value: vals.summary_filter_field ? vals.summary_filter_value || "true" : null,
                  percent_of: vals.summary_percent_of || null,
                },
              }
            : {}),
        }),
      });
      setStatus("Added field " + vals.api_name);
      setShowFieldForm(false);
      setAllFields([]);
      void loadAllFields();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Field failed");
    } finally {
      setBusy(false);
    }
  };

  const updateField = async (objectApiName: string, apiName: string, patch: Partial<FD>) => {
    setBusy(true); setError(null); setStatus(null);
    try {
      await api("/api/catalog/fields/" + encodeURIComponent(objectApiName) + "/" + encodeURIComponent(apiName), {
        method: "PATCH",
        body: JSON.stringify({
          label: patch.label,
          is_required: patch.is_required,
          value_set_api_name: patch.value_set_api_name ?? null,
          lookup_object_api_name: patch.lookup_object_api_name ?? null,
          lookup_delete_rule: patch.lookup_delete_rule ?? null,
          active: patch.active,
          zone_role: patch.zone_role ?? null,
          show_in_column: patch.show_in_column,
          // 1.0.30: these were shown in the form but never sent, so editing them changed nothing.
          summary: patch.summary,
          formula: patch.formula,
          default_formula: patch.default_formula,
          lookup_filter: patch.lookup_filter,
          organization_list: patch.organization_list,
          auto_number: patch.auto_number,
          line_group: patch.line_group,
          unit_of: patch.unit_of,
          is_money: patch.is_money,
          taken_from: patch.taken_from,
        }),
      });
      setStatus("Updated field " + apiName);
      setExpandedField(null);
      setEditingField((s) => {
        const n = { ...s };
        delete n[objectApiName + ":" + apiName];
        return n;
      });
      setAllFields([]);
      void loadAllFields();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Field update failed");
    } finally {
      setBusy(false);
    }
  };

  const requestFieldLifecycle = async (
    objectApiName: string,
    apiName: string,
    label: string,
    isSystem: boolean,
    mode: "retire" | "delete",
  ) => {
    setFieldDeletePending({ objectApiName, apiName, label, isSystem, mode });
  };

  const confirmFieldLifecycle = async () => {
    if (!fieldDeletePending) return;
    const { objectApiName, apiName, mode, isSystem } = fieldDeletePending;
    if (mode === "delete" && isSystem) {
      setError("System/reference fields cannot be hard-deleted. Retire them instead.");
      setFieldDeletePending(null);
      return;
    }
    setBusy(true); setError(null); setStatus(null);
    try {
      const res = await fetch(
        "/api/catalog/fields/" + encodeURIComponent(objectApiName) + "/" + encodeURIComponent(apiName),
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ hard_delete: mode === "delete" }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || res.statusText);
      setStatus(mode === "delete" ? ("Deleted field " + apiName) : ("Retired field " + apiName));
      setFieldDeletePending(null);
      setExpandedField(null);
      setAllFields([]);
      void loadAllFields();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Field lifecycle failed");
    } finally {
      setBusy(false);
    }
  };

  const requestTypeLifecycle = (t: RT, mode: "retire" | "delete") => {
    if (t.is_system) {
      setError(
        mode === "delete"
          ? "System record types cannot be deleted."
          : "System record types cannot be retired from this control. Deactivate via Active checkbox if allowed.",
      );
      return;
    }
    setTypeDeletePending({ apiName: t.api_name, label: t.label, isSystem: !!t.is_system, mode });
  };

  const confirmTypeLifecycle = async () => {
    if (!typeDeletePending) return;
    const { apiName, mode } = typeDeletePending;
    setBusy(true); setError(null); setStatus(null);
    try {
      if (mode === "delete") {
        const res = await fetch("/api/catalog/record-types/" + encodeURIComponent(apiName), {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ hard_delete: true }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || res.statusText);
        const c = json?.meta?.cascade;
        const detail = c
          ? " (fields " + (c.fields_removed ?? 0) + ", layouts " + (c.layouts_removed ?? 0) + ", instances " + (c.instances_removed ?? 0) + ")"
          : "";
        setStatus("Deleted record type " + apiName + detail);
      } else {
        await api("/api/catalog/record-types/" + encodeURIComponent(apiName), {
          method: "PATCH",
          body: JSON.stringify({ active: false, show_as_tab: false }),
        });
        setStatus("Retired record type " + apiName);
      }
      setTypeDeletePending(null);
      setExpandedType(null);
      setAllFields([]);
      void loadAllFields();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Type lifecycle failed");
    } finally {
      setBusy(false);
    }
  };

  // ── Picklists handlers ──
  const createValueSet = async (vals: Record<string, string>) => {
    setBusy(true); setError(null); setStatus(null);
    try {
      const items = (vals.options || "").split("\n").map((l) => l.trim()).filter(Boolean).map((line) => ({ api_value: line, label: line }));
      await api("/api/catalog/value-sets", {
        method: "POST",
        body: JSON.stringify({ api_name: vals.api_name, label: vals.label, items }),
      });
      setStatus("Created picklist " + vals.api_name);
      setShowVsForm(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "VS failed");
    } finally {
      setBusy(false);
    }
  };

  const addOptions = async (vsApiName: string) => {
    const text = optText[vsApiName] || "";
    if (!text.trim()) return;
    setBusy(true); setError(null); setStatus(null);
    try {
      const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        await api("/api/catalog/value-sets/" + vsApiName, {
          method: "POST",
          body: JSON.stringify({ api_value: line, label: line }),
        });
      }
      setStatus("Added " + lines.length + " option(s) to " + vsApiName);
      setOptText((s) => ({ ...s, [vsApiName]: "" }));
      await loadVsItems(vsApiName);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opt failed");
    } finally {
      setBusy(false);
    }
  };

  const requestDeleteOption = async (vsApiName: string, item: VSI) => {
    setBusy(true); setError(null); setStatus(null);
    try {
      const res = await fetch("/api/catalog/value-sets/" + vsApiName, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ api_value: item.api_value }),
      });
      const json = await res.json();
      if (res.status === 409 || json?.error?.code === "REPLACEMENT_REQUIRED") {
        const remaining = (json?.error?.remaining_options || []).filter(
          (o: { api_value: string }) => o.api_value !== item.api_value,
        );
        setDeletePending({
          vsApiName,
          apiValue: item.api_value,
          label: item.label,
          referenceCount: json?.error?.reference_count || 0,
          remaining,
          replacement: remaining[0]?.api_value || "",
        });
        return;
      }
      if (!res.ok) throw new Error(json?.error?.message || res.statusText);
      setStatus("Deleted option " + item.api_value);
      setDeletePending(null);
      await loadVsItems(vsApiName);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteOption = async () => {
    if (!deletePending) return;
    const { vsApiName, apiValue, replacement } = deletePending;
    if (!replacement) {
      setError("Select a replacement value for existing references.");
      return;
    }
    setBusy(true); setError(null); setStatus(null);
    try {
      const res = await fetch("/api/catalog/value-sets/" + vsApiName, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ api_value: apiValue, replacement_api_value: replacement }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || res.statusText);
      const n = json?.meta?.remapped ?? 0;
      setStatus("Deleted " + apiValue + (n ? " (remapped " + n + " reference" + (n === 1 ? "" : "s") + ")" : ""));
      setDeletePending(null);
      await loadVsItems(vsApiName);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };


  // ── Derived data ──
  const filteredTypes = useMemo(() => {
    let rows = [...types];
    if (parentFilter) {
      const [pk, pa] = parentFilter.split(":");
      rows = rows.filter((t) => t.parent_kind === pk && t.parent_api_name === pa);
    }
    const parentLabel = (t: RT) =>
      parents.find((p) => p.parent_kind === t.parent_kind && p.parent_api_name === t.parent_api_name)?.label ||
      t.parent_kind + ":" + t.parent_api_name;
    const get = (t: RT) => {
      switch (typeSort.key) {
        case "label":
          return t.label || "";
        case "kind":
          return t.is_system ? "standard" : "custom";
        case "parent":
          return parentLabel(t);
        case "structure":
          return structureLabel(t.structure);
        case "system":
          return t.is_system ? "system" : "";
        default:
          return t.api_name || "";
      }
    };
    return sortByText(rows, typeSort.dir, get);
  }, [types, parentFilter, parents, typeSort]);

  // 1.0.44 (OI-60): fields that share a label with another field of the same list. A new one is
  // refused; one made before the rule stays until it is renamed, and is marked here.
  const sharedLabel = useMemo(() => {
    const byType = new Map<string, FD[]>();
    for (const f of allFields) {
      const type = f.object_api_name || "";
      const rows = byType.get(type);
      if (rows) rows.push(f);
      else byType.set(type, [f]);
    }
    const out = new Map<string, string>();
    for (const [type, rows] of byType) {
      for (const f of rows) {
        if (f.active === false) continue;
        const other = fieldWithSameLabel(f, rows);
        if (other) out.set(type + ":" + f.api_name, other.api_name);
      }
    }
    return out;
  }, [allFields]);

  const filteredFields = useMemo(() => {
    let rows = [...allFields];
    if (selectedTypeForFields) {
      const targetObj = types.find((t) => t.api_name === selectedTypeForFields)?.object_api_name || selectedTypeForFields;
      rows = rows.filter((f) => f.object_api_name === targetObj);
    }
    if (fieldTypeFilter) rows = rows.filter((f) => f.data_type === fieldTypeFilter);
    if (fieldKindFilter === "standard") rows = rows.filter((f) => !!f.is_system);
    if (fieldKindFilter === "custom") rows = rows.filter((f) => !f.is_system);
    if (fieldFilter) {
      const ff = fieldFilter.toLowerCase();
      rows = rows.filter((f) => f.api_name.toLowerCase().includes(ff) || f.label.toLowerCase().includes(ff) || (f.object_api_name || "").toLowerCase().includes(ff));
    }
    const get = (f: FD) => {
      switch (fieldSort.key) {
        case "label":
          return f.label || "";
        case "kind":
          return f.is_system ? "standard" : "custom";
        case "data_type":
          return f.data_type || "";
        case "object":
          return f.object_api_name || "";
        case "placement":
          return f.zone_role || "";
        case "lookup":
          return f.value_set_api_name || f.lookup_object_api_name || "";
        default:
          return f.api_name || "";
      }
    };
    return sortByText(rows, fieldSort.dir, get);
  }, [allFields, selectedTypeForFields, types, fieldTypeFilter, fieldKindFilter, fieldFilter, fieldSort]);

  const parentOptions = useMemo<SelectOption[]>(() => parents.map((p) => ({
    value: p.parent_kind + ":" + p.parent_api_name,
    label: p.label,
    group: p.group,
  })), [parents]);

  const toggleTypeRow = (t: RT) => {
    if (expandedType === t.api_name) {
      setExpandedType(null);
      return;
    }
    setExpandedType(t.api_name);
    setEditingType((s) => ({
      ...s,
      [t.api_name]: {
        label: t.label,
        description: t.description,
        structure: t.structure,
        sort_order: t.sort_order ?? 0,
        show_as_tab: t.show_as_tab ?? true,
        active: t.active ?? true,
      },
    }));
    void loadTypeFields(t.api_name);
  };

  const toggleFieldRow = (f: FD) => {
    const fid = (f.object_api_name || "") + ":" + f.api_name;
    if (expandedField === fid) {
      setExpandedField(null);
      return;
    }
    setExpandedField(fid);
    setEditingField((s) => ({
      ...s,
      [fid]: {
        label: f.label,
        value_set_api_name: f.value_set_api_name,
        lookup_object_api_name: f.lookup_object_api_name ?? null,
        is_required: f.is_required,
        active: f.active !== false,
        zone_role: f.zone_role ?? null,
        show_in_column: f.show_in_column,
      },
    }));
  };

  const filteredValueSets = useMemo(() => {
    let rows = [...valueSets];
    if (vsKindFilter === "standard") rows = rows.filter((vs) => !!vs.is_system);
    if (vsKindFilter === "custom") rows = rows.filter((vs) => !vs.is_system);
    if (vsFilter) {
      const q = vsFilter.toLowerCase();
      rows = rows.filter(
        (vs) =>
          vs.api_name.toLowerCase().includes(q) ||
          vs.label.toLowerCase().includes(q),
      );
    }
    const get = (vs: VS) => {
      switch (vsSort.key) {
        case "label":
          return vs.label || "";
        case "kind":
          return vs.is_system ? "standard" : "custom";
        case "system":
          return vs.is_system ? "system" : "";
        case "options":
          return String((vsItems[vs.api_name] || []).length).padStart(4, "0");
        default:
          return vs.api_name || "";
      }
    };
    return sortByText(rows, vsSort.dir, get);
  }, [valueSets, vsSort, vsItems, vsKindFilter, vsFilter]);

  const toggleVsRow = (vs: VS) => {
    if (expandedVs === vs.api_name) {
      setExpandedVs(null);
      return;
    }
    setExpandedVs(vs.api_name);
    void loadVsItems(vs.api_name);
  };

  return (
    <div className="space-y-3">
      <PageHeader
        title="Records Editor"
        subtitle="Manage record types, fields, picklists, layouts and print templates. Retired lists what is hidden and why."
        accent={theme.colors.brand}
        tabs={[
          { id: "types", label: "Type" },
          { id: "fields", label: "Field" },
          { id: "picklists", label: "Picklist" },
          { id: "layouts", label: "Layout" },
          { id: "print", label: "Print Templates" },
          { id: "retired", label: "Retired" },
        ]}
        tabsValue={section}
        onTabChange={(id) => {
          const next = isEditorTab(id) ? id : "types";
          setSubTab("configuration");
          router.replace(
            recordsEditorHref({
              tab: next,
              type: next === "layouts" || next === "print" ? layoutFocusType || undefined : undefined,
              parent: parentFilter || undefined,
            }),
          );
        }}
        tabsAriaLabel="Records Editor sections"
      />
      {error && <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {status && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm">{status}</div>}

      {/* ── TYPES ── */}
      {section === "types" && (
        <div role="tabpanel" className="space-y-3">
          <SubTabBar
            items={[{ id: "configuration", label: "Types" }]}
            activeId={subTab}
            accent={theme.colors.brand}
            onSelect={setSubTab}
            ariaLabel="Types sub-sections"
          />
          <Card className="min-h-[640px] overflow-hidden">
            <CardHeader className="border-b bg-muted/30">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="mt-1 text-sm text-muted-foreground">Named tabs under parent entities. System types are relabelable.</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="flex flex-nowrap items-center justify-end gap-2">
                    <select
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                      value={parentFilter}
                      onChange={(e) => setParentFilter(e.target.value)}
                    >
                      <option value="">All parents</option>
                      {parents.map((p) => (
                        <option key={p.parent_kind + ":" + p.parent_api_name} value={p.parent_kind + ":" + p.parent_api_name}>{p.group ? p.group + " — " : ""}{p.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowTypeForm((s) => !s)}
                      className="rounded-md px-3 py-1.5 text-sm font-medium text-white"
                      style={{ backgroundColor: theme.colors.brand }}
                    >
                      {showTypeForm ? "Close" : "New Record Type"}
                    </button>
                  </div>
                  <Badge className="shrink-0 border-0 text-white" style={{ backgroundColor: theme.colors.brand }}>Types</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-0 p-0">
              {showTypeForm && (
                <CreateForm
                  fields={[
                    { key: "api_name", label: "API name", placeholder: "due_date", customApi: true },
                    { key: "label", label: "Label", placeholder: "Name" },
                    { key: "description", label: "Description", placeholder: "Description" },
                    { key: "parent", label: "Parent", type: "custom-parent", options: parentOptions },
                    { key: "structure", label: "Structure", type: "select", options: [{ value: "list", label: "Lines" }, { value: "header", label: "Header" }, { value: "header_lines", label: "Header and lines" }] },
                  ]}
                  accent={theme.colors.brand}
                  onSubmit={createType}
                  onCancel={() => setShowTypeForm(false)}
                  busy={busy}
                  submitLabel="Create type"
                  initialValues={parentFilter ? { parent: parentFilter } : undefined}
                />
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <ColumnHeaders
                      cols={typeCols}
                      meta={TYPE_COL_META}
                      sort={typeSort}
                      onSort={(k) => setTypeSort((s) => toggleSort(s, k))}
                      onReorder={reorderTypeCols}
                      dragOver={typeDragOver}
                      onDragOverKey={setTypeDragOver}
                    />
                  </thead>
                  <tbody>
                    {filteredTypes.map((t) => {
                      const isExpanded = expandedType === t.api_name;
                      const parentLabel = parents.find((p) => p.parent_kind === t.parent_kind && p.parent_api_name === t.parent_api_name)?.label || t.parent_kind + ":" + t.parent_api_name;
                      const draft = editingType[t.api_name] ?? {};
                      return (
                        <Fragment key={t.api_name}>
                          <tr
                            className={cn(
                              "cursor-pointer border-b border-border/70 transition-colors hover:bg-muted/30",
                              isExpanded && "bg-muted/40",
                            )}
                            onClick={(e) => {
                              if (rowClickIsToggle(e.target)) toggleTypeRow(t);
                            }}
                          >
                            {typeCols.map((key) => {
                              if (key === "system") {
                                return (
                                  <td key={key} className="px-4 py-3 align-top">
                                    {t.is_system ? <span className="text-xs font-medium text-amber-600">System</span> : <span className="text-xs text-muted-foreground">—</span>}
                                  </td>
                                );
                              }
                              if (key === "kind") {
                                return <td key={key} className="px-4 py-3 align-top"><StandardBadge isSystem={!!t.is_system} /></td>;
                              }
                              if (key === "api_name") {
                                return <td key={key} className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">{t.api_name}</td>;
                              }
                              if (key === "label") {
                                return (
                                  <td key={key} className="px-4 py-3 align-top font-medium">
                                    {formatSampleLabel(t.label, !!t.is_system)}
                                    <RecordIdDisplay id={t.id} />
                                  </td>
                                );
                              }
                              if (key === "parent") {
                                return <td key={key} className="px-4 py-3 align-top text-muted-foreground">{parentLabel}</td>;
                              }
                              if (key === "structure") {
                                return <td key={key} className="px-4 py-3 align-top"><Badge variant="outline" className="text-[10px]">{structureLabel(t.structure)}</Badge></td>;
                              }
                              return (
                                <td key={key} className="px-4 py-3 text-right align-top" onClick={(e) => e.stopPropagation()}>
                                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                                    <Link
                                      href={recordsEditorHref({
                                        tab: "layouts",
                                        type: t.api_name,
                                        parent: parentFilter || undefined,
                                      })}
                                      className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                                    >
                                      Layout
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => toggleTypeRow(t)}
                                      className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                                      style={isExpanded ? { borderColor: theme.colors.brand, color: theme.colors.brand } : undefined}
                                    >
                                      {isExpanded ? "Close" : "Edit"}
                                    </button>
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                          {isExpanded && (
                            <ExpandRow colSpan={typeCols.length}>
                              <div className="border-t border-border bg-muted/20 px-4 py-4 sm:px-6" style={{ boxShadow: `inset 3px 0 0 ${theme.colors.brand}` }}>
                                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Label</label>
                                    <input
                                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                      value={draft.label ?? t.label}
                                      onChange={(e) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], label: e.target.value } }))}
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Structure</label>
                                    <select
                                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                      value={draft.structure ?? t.structure}
                                      onChange={(e) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], structure: e.target.value } }))}
                                    >
                                      <option value="list">Lines</option>
                                      <option value="header">Header</option>
                                      <option value="header_lines">Header and lines</option>
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Sort Order</label>
                                    <input
                                      type="number"
                                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                      value={draft.sort_order ?? t.sort_order ?? 0}
                                      onChange={(e) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], sort_order: parseInt(e.target.value || "0", 10) } }))}
                                    />
                                  </div>
                                  <div className="sm:col-span-2 lg:col-span-3 space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Description</label>
                                    <textarea
                                      className="min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                      value={draft.description ?? t.description ?? ""}
                                      onChange={(e) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], description: e.target.value } }))}
                                    />
                                  </div>
                                  <div className="flex flex-wrap items-center gap-6 sm:col-span-2 lg:col-span-3">
                                    <BooleanSwitch
                                      checked={draft.show_as_tab ?? t.show_as_tab ?? true}
                                      label="Show as tab"
                                      onChange={(next) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], show_as_tab: next } }))}
                                    />
                                    <BooleanSwitch
                                      checked={draft.active ?? t.active ?? true}
                                      label="Active"
                                      onChange={(next) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], active: next } }))}
                                    />
                                  </div>
                                  <TypeEngineEditor
                                    isSystem={!!t.is_system}
                                    structure={draft.structure ?? t.structure}
                                    // The type's own fields, read when its row opens. (Until 1.0.46 this took the
                                    // list the Field tab loads, so every field pick here was empty until that tab
                                    // had been opened once.)
                                    fields={(typeFields[t.api_name] ?? []).filter((x) => x.active !== false)}
                                    value={{
                                      line_groups: draft.line_groups !== undefined ? draft.line_groups : t.line_groups ?? null,
                                      stock_posting: draft.stock_posting !== undefined ? draft.stock_posting : t.stock_posting ?? null,
                                      statistic_feed: draft.statistic_feed !== undefined ? draft.statistic_feed : t.statistic_feed ?? null,
                                      actions: draft.actions !== undefined ? draft.actions : t.actions ?? null,
                                      money: draft.money !== undefined ? draft.money : t.money ?? null,
                                      shows_money: draft.shows_money !== undefined ? draft.shows_money : t.shows_money ?? null,
                                    }}
                                    onChange={(patch) => setEditingType((s) => ({ ...s, [t.api_name]: { ...s[t.api_name], ...patch } }))}
                                  />
                                  <div className="space-y-1 text-sm sm:col-span-2 lg:col-span-3">
                                    <p><span className="text-muted-foreground">API name:</span> <span className="font-mono text-xs">{t.api_name}</span></p>
                                    <p><span className="text-muted-foreground">Object:</span> <span className="font-mono text-xs">{t.object_api_name}</span></p>
                                    <p><span className="text-muted-foreground">Parent:</span> {parentLabel}</p>
                                    <p>
                                      <span className="text-muted-foreground">Layout:</span>{" "}
                                      <Link
                                        href={recordsEditorHref({
                                          tab: "layouts",
                                          type: t.api_name,
                                          parent: parentFilter || undefined,
                                        })}
                                        className="font-medium text-foreground underline-offset-4 hover:underline"
                                      >
                                        Open {t.label || t.api_name} layout
                                      </Link>
                                    </p>
                                  </div>
                                </div>
                                <div className="mt-4 flex gap-2">
                                  <Button
                                    disabled={busy}
                                    onClick={() => void updateType(t.api_name, {
                                      label: draft.label ?? t.label,
                                      description: draft.description ?? t.description,
                                      structure: draft.structure ?? t.structure,
                                      sort_order: draft.sort_order ?? t.sort_order ?? 0,
                                      show_as_tab: draft.show_as_tab ?? t.show_as_tab ?? true,
                                      active: draft.active ?? t.active ?? true,
                                      // 1.0.30: sent only when changed here (built-in types never send them).
                                      ...(draft.line_groups !== undefined ? { line_groups: (draft.line_groups ?? []).filter((g) => g.key || g.label) } : {}),
                                      ...(draft.stock_posting !== undefined ? { stock_posting: draft.stock_posting } : {}),
                                      ...(draft.statistic_feed !== undefined ? { statistic_feed: draft.statistic_feed } : {}),
                                      ...(draft.actions !== undefined ? { actions: (draft.actions ?? []).filter((b) => b.label || b.set?.field) } : {}),
                                      ...(draft.money !== undefined ? { money: draft.money } : {}),
                                      ...(draft.shows_money !== undefined ? { shows_money: !!draft.shows_money } : {}),
                                    })}
                                    style={{ backgroundColor: theme.colors.brand }}
                                    className="text-white"
                                  >
                                    Save changes
                                  </Button>
                                  <Button
                                    variant="outline"
                                    onClick={() => {
                                      setExpandedType(null);
                                      setEditingType((s) => {
                                        const n = { ...s };
                                        delete n[t.api_name];
                                        return n;
                                      });
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                  {!t.is_system && (t.active !== false) && (
                                    <Button
                                      variant="outline"
                                      disabled={busy}
                                      title="Hide this type and its zone tab. History stays; you can reactivate later."
                                      className="border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-400"
                                      onClick={() => requestTypeLifecycle(t, "retire")}
                                    >
                                      Retire type
                                    </Button>
                                  )}
                                  {!t.is_system && (
                                    <Button
                                      variant="outline"
                                      disabled={busy}
                                      title="Permanently remove this type and cascade its custom fields, layouts, and instance rows."
                                      className="border-destructive/40 text-destructive hover:bg-destructive/10"
                                      onClick={() => requestTypeLifecycle(t, "delete")}
                                    >
                                      Delete type
                                    </Button>
                                  )}
                                  <Link
                                    href={recordsEditorHref({
                                      tab: "layouts",
                                      type: t.api_name,
                                      parent: parentFilter || undefined,
                                    })}
                                    className={buttonVariants({ variant: "outline" })}
                                  >
                                    Open layout
                                  </Link>
                                  <Button
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => {
                                      setSelectedTypeForFields(t.api_name);
                                      router.replace(
                                        recordsEditorHref({
                                          tab: "fields",
                                          parent: parentFilter || undefined,
                                        }),
                                      );
                                    }}
                                  >
                                    Manage Fields
                                  </Button>
                                </div>
                                {typeDeletePending && typeDeletePending.apiName === t.api_name && (
                                  <div className={"mt-4 rounded-md border p-3 text-sm " + (typeDeletePending.mode === "delete" ? "border-destructive/40 bg-destructive/10" : "border-amber-500/40 bg-amber-500/10")}>
                                    <p className="font-medium">
                                      {typeDeletePending.mode === "delete" ? "Delete" : "Retire"} record type “{typeDeletePending.label}”?
                                    </p>
                                    <p className="mt-1 text-muted-foreground">
                                      {typeDeletePending.mode === "delete"
                                        ? "Delete permanently removes this type and also deletes its custom fields, saved layouts, catalog object registration, and any instance rows for this type. This cannot be undone. System types stay protected."
                                        : "Retire hides this type and its zone tab but keeps the definition and history. You can reactivate it later. Use Delete type only when you want a permanent removal."}
                                    </p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      <Button
                                        disabled={busy}
                                        className="bg-destructive text-white hover:bg-destructive/90"
                                        onClick={() => void confirmTypeLifecycle()}
                                      >
                                        {typeDeletePending.mode === "delete" ? "Confirm delete" : "Confirm retire"}
                                      </Button>
                                      <Button variant="outline" onClick={() => setTypeDeletePending(null)}>Cancel</Button>
                                    </div>
                                  </div>
                                )}
                                <div className="mt-6 border-t border-border pt-4">
                                  <div className="mb-2">
                                    <p className="text-sm font-medium">Fields Preview</p>
                                  </div>
                                  {typeFields[t.api_name]?.length ? (
                                    <div className="flex flex-wrap gap-2">
                                      {typeFields[t.api_name]?.map((f) => (
                                        <Badge key={f.api_name} variant="secondary" className="text-[10px] font-normal">
                                          {f.label} <span className="ml-1 font-mono text-muted-foreground">{f.data_type}</span>
                                        </Badge>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-xs italic text-muted-foreground">No fields defined for this type yet.</p>
                                  )}
                                </div>
                                {t.is_system && (
                                  <p className="mt-2 text-xs italic text-muted-foreground">System type — API name and parent are read-only.</p>
                                )}
                              </div>
                            </ExpandRow>
                          )}
                        </Fragment>
                      );
                    })}
                    {filteredTypes.length === 0 && (
                      <tr><td colSpan={typeCols.length} className="px-4 py-8 text-center text-muted-foreground">No record types yet. Use New Record Type to add the first one.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── FIELDS ── */}
      {section === "fields" && (
        <div role="tabpanel" className="space-y-3">
          <SubTabBar
            items={[{ id: "configuration", label: "Fields" }]}
            activeId={subTab}
            accent={theme.colors.brand}
            onSelect={setSubTab}
            ariaLabel="Fields sub-sections"
          />
          <Card className="min-h-[640px] overflow-hidden">
            <CardHeader className="border-b bg-muted/30">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="mt-1 text-sm text-muted-foreground">Field definitions across all record types, including Organization and zone types (Policy, Contacts, Locations, and the rest). Filter by type, kind, or search.</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="flex flex-nowrap items-center justify-end gap-2">
                    <select
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                      value={selectedTypeForFields}
                      onChange={(e) => setSelectedTypeForFields(e.target.value)}
                    >
                    <option value="">All record types</option>
                    {parents.map((p) => {
                      const groupTypes = labeledSorted(
                        types
                          .filter((t) => t.parent_kind === p.parent_kind && t.parent_api_name === p.parent_api_name)
                          .map((t) => ({ value: t.api_name, label: t.label || t.api_name })),
                      );
                      if (!groupTypes.length) return null;
                      return (
                        <optgroup key={p.parent_kind + ":" + p.parent_api_name} label={p.label}>
                          {groupTypes.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                  <select
                    className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                    value={fieldKindFilter}
                    onChange={(e) => setFieldKindFilter((e.target.value || "") as "" | "standard" | "custom")}
                  >
                    <option value="">All kinds</option>
                    <option value="standard">Standard / DB Core</option>
                    <option value="custom">Custom</option>
                  </select>
                  <select
                    className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                    value={fieldTypeFilter}
                    onChange={(e) => setFieldTypeFilter(e.target.value)}
                  >
                    <option value="">All data types</option>
                    {DATA_TYPES.map((dt) => typeof dt === "string" ? <option key={dt} value={dt}>{dt}</option> : <option key={dt.value} value={dt.value}>{dt.label}</option>)}
                  </select>
                  <input
                    className="w-32 rounded-md border border-input bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    placeholder="Search…"
                    value={fieldFilter}
                    onChange={(e) => setFieldFilter(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowFieldForm((s) => !s)}
                    className="rounded-md px-3 py-1.5 text-sm font-medium text-white"
                    style={{ backgroundColor: theme.colors.brand }}
                  >
                    {showFieldForm ? "Close" : "New Field"}
                  </button>
                  </div>
                  <Badge className="shrink-0 border-0 text-white" style={{ backgroundColor: theme.colors.brand }}>Fields</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-0 p-0">
              {showFieldForm && (
                <CreateForm
                  fields={[
                    { key: "api_name", label: "API name", placeholder: "due_date", customApi: true },
                    { key: "label", label: "Label", placeholder: "Label" },
                    { key: "type", label: "Record type", type: "select", options: typeOptionsByParent(types, parents) },
                    { key: "data_type", label: "Data type", type: "select", options: DATA_TYPES },
                    ...(selectedTypeForFields && types.find((t) => t.api_name === selectedTypeForFields)?.structure === "header_lines"
                      ? [
                          { key: "zone_role", label: "Placement", type: "select" as const, options: [{ value: "header", label: "Header" }, { value: "list", label: "Lines" }], showWhen: (vals: Record<string, string>) => vals.data_type !== "summary" },
                          { key: "show_in_column", label: "Show as column in lines table", type: "checkbox" as const, showWhen: (vals: Record<string, string>) => vals.zone_role === "list" },
                        ]
                      : selectedTypeForFields && types.find((t) => t.api_name === selectedTypeForFields)?.structure === "list"
                        ? [{ key: "show_in_column", label: "Show as column in the records list", type: "checkbox" as const }]
                        : []),
                    // I5.6.33 round-2 item 6 - Value set only for picklist/multipicklist;
                    // Lookup object only for lookup (same showWhen pattern as delete rule).
                    { key: "value_set_api_name", label: "Value set", type: "select", options: labeledSorted(valueSets.map((v) => ({ value: v.api_name, label: v.label || v.api_name }))), showWhen: (vals: Record<string, string>) => vals.data_type === "picklist" || vals.data_type === "multipicklist" },
                    { key: "lookup_object_api_name", label: "Lookup object", type: "select", options: typeOptionsByParent(types, parents, "object_api_name"), showWhen: (vals: Record<string, string>) => vals.data_type === "lookup" || vals.data_type === "multi_lookup" },
                    { key: "lookup_delete_rule", label: "Lookup delete rule", type: "select", options: [{ value: "orphan", label: "Orphan (plain lookup)" }, { value: "cascade", label: "Cascade (master-detail)" }], showWhen: (vals: Record<string, string>) => vals.data_type === "lookup" },
                    // 1.0.14: Summary fields total a lines field of the selected type.
                    ...(() => {
                      const obj = types.find((t) => t.api_name === selectedTypeForFields)?.object_api_name ?? selectedTypeForFields;
                      const opts = summaryFieldOptions(allFields.filter((f) => f.object_api_name === obj && f.active !== false));
                      const isSummary = (vals: Record<string, string>) => vals.data_type === "summary";
                      return [
                        { key: "formula", label: "Formula", placeholder: "e.g. line_quantity * line_unit_cost", showWhen: (vals: Record<string, string>) => vals.data_type === "formula" },
                        { key: "default_formula", label: "Calculated default (optional)", placeholder: "follows until someone types a value", showWhen: (vals: Record<string, string>) => vals.data_type === "number" || vals.data_type === "currency" },
                        { key: "auto_number", label: "Number automatically", type: "checkbox" as const, showWhen: (vals: Record<string, string>) => vals.data_type === "text" && vals.zone_role !== "list" },
                        { key: "auto_number_prefix", label: "Prefix", placeholder: "e.g. SH-", showWhen: (vals: Record<string, string>) => vals.data_type === "text" && vals.zone_role !== "list" && (vals.auto_number === "true" || vals.auto_number === "on") },
                        { key: "auto_number_digits", label: "Digits", placeholder: "4", showWhen: (vals: Record<string, string>) => vals.data_type === "text" && vals.zone_role !== "list" && (vals.auto_number === "true" || vals.auto_number === "on") },
                        { key: "lookup_filter_field", label: "Only offer records where (optional)", placeholder: "field API name, e.g. kind", showWhen: (vals: Record<string, string>) => vals.data_type === "lookup" },
                        { key: "lookup_filter_value", label: "equals", placeholder: "e.g. vendor", showWhen: (vals: Record<string, string>) => vals.data_type === "lookup" && !!vals.lookup_filter_field && !vals.lookup_filter_from_field },
                        { key: "lookup_filter_from_field", label: "or equals this record's field", placeholder: "field API name, e.g. customer_org_id", showWhen: (vals: Record<string, string>) => vals.data_type === "lookup" && !!vals.lookup_filter_field && !vals.lookup_filter_value },
                        { key: "summary_aggregate", label: "Total", type: "select" as const, options: SUMMARY_AGGREGATES.map((a) => ({ value: a.value, label: a.label })), showWhen: isSummary },
                        { key: "summary_source_field", label: "Lines field to total", type: "select" as const, options: opts.numbers.map((f) => ({ value: f.api_name, label: f.label })), showWhen: (vals: Record<string, string>) => isSummary(vals) && vals.summary_aggregate !== "count" },
                        { key: "summary_filter_field", label: "Only lines where (optional)", type: "select" as const, options: opts.lines.map((f) => ({ value: f.api_name, label: f.label })), showWhen: isSummary },
                        { key: "summary_filter_value", label: "equals (true = ticked)", placeholder: "true", showWhen: (vals: Record<string, string>) => isSummary(vals) && !!vals.summary_filter_field },
                        { key: "summary_percent_of", label: "As a percentage of (optional)", type: "select" as const, options: opts.summaries.map((f) => ({ value: f.api_name, label: f.label })), showWhen: isSummary },
                      ];
                    })(),
                  ]}
                  accent={theme.colors.brand}
                  onSubmit={createField}
                  onCancel={() => setShowFieldForm(false)}
                  busy={busy}
                  submitLabel="Add field"
                  initialValues={selectedTypeForFields ? { type: selectedTypeForFields } : undefined}
                />
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <ColumnHeaders
                      cols={fieldCols}
                      meta={FIELD_COL_META}
                      sort={fieldSort}
                      onSort={(k) => setFieldSort((s) => toggleSort(s, k))}
                      onReorder={reorderFieldCols}
                      dragOver={fieldDragOver}
                      onDragOverKey={setFieldDragOver}
                    />
                  </thead>
                  <tbody>
                    {filteredFields.map((f) => {
                      const fid = (f.object_api_name || "") + ":" + f.api_name;
                      const isExpanded = expandedField === fid;
                      const draft = editingField[fid] ?? {};
                      const objectApi = f.object_api_name || "";
                      return (
                        <Fragment key={fid}>
                          <tr
                            className={cn(
                              "cursor-pointer border-b border-border/70 transition-colors hover:bg-muted/30",
                              isExpanded && "bg-muted/40",
                            )}
                            onClick={(e) => {
                              if (rowClickIsToggle(e.target)) toggleFieldRow(f);
                            }}
                          >
                            {fieldCols.map((key) => {
                              if (key === "object") {
                                return <td key={key} className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">{f.object_api_name || "—"}</td>;
                              }
                              if (key === "kind") {
                                return <td key={key} className="px-4 py-3 align-top"><StandardBadge isSystem={!!f.is_system} /></td>;
                              }
                              if (key === "api_name") {
                                return <td key={key} className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">{f.api_name}</td>;
                              }
                              if (key === "label") {
                                return (
                                  <td key={key} className="px-4 py-3 align-top font-medium">
                                    {formatSampleLabel(f.label, !!f.is_system)}
                                    <RecordIdDisplay id={f.id} />
                                    {f.active === false ? <Badge className="ml-2 border-0 bg-muted text-muted-foreground text-[10px]">Retired</Badge> : null}
                                    {sharedLabel.has(fid) ? (
                                      <Badge
                                        className="ml-2 border-0 bg-amber-500/15 text-amber-700 text-[10px] dark:text-amber-400"
                                        title={"The field " + sharedLabel.get(fid) + " has the same label in the same list, so a list cannot tell them apart. Give one of them another label."}
                                      >
                                        Same label as {sharedLabel.get(fid)}
                                      </Badge>
                                    ) : null}
                                  </td>
                                );
                              }
                              if (key === "data_type") {
                                return <td key={key} className="px-4 py-3 align-top"><Badge variant="outline" className="text-[10px]">{f.data_type}</Badge></td>;
                              }
                              if (key === "placement") {
                                return <td key={key} className="px-4 py-3 align-top">{placementCell(f)}</td>;
                              }
                              if (key === "lookup") {
                                return <td key={key} className="px-4 py-3 align-top text-muted-foreground">{f.value_set_api_name || f.lookup_object_api_name || "—"}</td>;
                              }
                              return (
                                <td key={key} className="px-4 py-3 text-right align-top" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={() => toggleFieldRow(f)}
                                    className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                                    style={isExpanded ? { borderColor: theme.colors.brand, color: theme.colors.brand } : undefined}
                                  >
                                    {isExpanded ? "Close" : "Edit"}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                          {isExpanded && (
                            <ExpandRow colSpan={fieldCols.length}>
                              <div className="border-t border-border bg-muted/20 px-4 py-4 sm:px-6" style={{ boxShadow: `inset 3px 0 0 ${theme.colors.brand}` }}>
                                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Label</label>
                                    <input
                                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                      value={draft.label ?? f.label}
                                      onChange={(e) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], label: e.target.value } }))}
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Value set</label>
                                    {f.data_type === "picklist" || f.data_type === "multipicklist" ? (
                                      <select
                                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                        value={draft.value_set_api_name ?? f.value_set_api_name ?? ""}
                                        onChange={(e) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], value_set_api_name: e.target.value || null } }))}
                                      >
                                        <option value="">—</option>
                                        {sortByLabel(valueSets, (vs) => vs.label).map((vs) => <option key={vs.api_name} value={vs.api_name}>{vs.label}</option>)}
                                      </select>
                                    ) : (
                                      <div className="flex w-full items-center justify-between gap-2 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                                        <span className="truncate">{f.value_set_api_name || "Not available"}</span>
                                        <span className="shrink-0 text-[10px] italic">Only for picklist/multipicklist</span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Lookup object</label>
                                    {f.data_type === "lookup" || f.data_type === "multi_lookup" ? (
                                      <select
                                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                        value={draft.lookup_object_api_name ?? f.lookup_object_api_name ?? ""}
                                        onChange={(e) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], lookup_object_api_name: e.target.value || null } }))}
                                      >
                                        <option value="">—</option>
                                        {labeledSorted([{ value: "organization", label: "Organization" }, ...types.map((t) => ({ value: t.object_api_name, label: t.label || t.object_api_name }))]).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                      </select>
                                    ) : (
                                      <div className="flex w-full items-center justify-between gap-2 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                                        <span className="truncate">{f.lookup_object_api_name || "Not available"}</span>
                                        <span className="shrink-0 text-[10px] italic">Only for lookup fields</span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Lookup delete rule</label>
                                    {f.data_type === "lookup" ? (
                                      <select
                                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                        value={draft.lookup_delete_rule ?? f.lookup_delete_rule ?? "orphan"}
                                        onChange={(e) => setEditingField((st) => ({ ...st, [fid]: { ...st[fid], lookup_delete_rule: e.target.value || null } }))}
                                      >
                                        <option value="orphan">Orphan (plain lookup)</option>
                                        <option value="cascade">Cascade (master-detail)</option>
                                      </select>
                                    ) : (
                                      <div className="flex w-full items-center justify-between gap-2 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                                        <span className="truncate">{f.lookup_delete_rule || "orphan (default)"}</span>
                                        <span className="shrink-0 text-[10px] italic">Only for lookup fields</span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="pt-6">
                                    <BooleanSwitch
                                      checked={draft.is_required ?? f.is_required ?? false}
                                      label="Required"
                                      onChange={(next) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], is_required: next } }))}
                                    />
                                  </div>
                                  {(() => {
                                    const rt = types.find((t) => t.object_api_name === objectApi);
                                    // 1.0.50 (OI-61): a list type has the same switch; before, only Header-and-lines types did.
                                    if (rt?.structure === "list") {
                                      return (
                                        <div className="space-y-1.5 pt-6">
                                          <BooleanSwitch
                                            checked={draft.show_in_column ?? f.show_in_column ?? false}
                                            label="Show as column in the records list"
                                            onChange={(next) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], show_in_column: next } }))}
                                          />
                                          <p className="text-[10px] italic text-muted-foreground">When any field has this on, the list opens with those fields, Name first. With none on it opens with the first four. Each person can still change their own view with Columns.</p>
                                        </div>
                                      );
                                    }
                                    if (!rt || rt.structure !== "header_lines") return null;
                                    const role = draft.zone_role ?? f.zone_role ?? "header";
                                    return (
                                      <div className="space-y-1.5">
                                        <label className="text-xs font-medium text-muted-foreground">Placement (Header and lines)</label>
                                        <select
                                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                                          value={role ?? ""}
                                          onChange={(e) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], zone_role: (e.target.value || null) as "header" | "list" | null } }))}
                                        >
                                          <option value="header">Header</option>
                                          <option value="list">Lines</option>
                                        </select>
                                        <p className="text-[10px] italic text-muted-foreground">Header fields show on the header form; Lines fields show on the lines table. When any header field is a column, the records list shows only those (1.0.26).</p>
                                        <div className="pt-1">
                                          <BooleanSwitch
                                            checked={draft.show_in_column ?? f.show_in_column ?? false}
                                            label={role === "list" ? "Show as column in lines table" : "Show as column in the records list"}
                                            onChange={(next) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], show_in_column: next } }))}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })()}
                                  <FieldCalcEditor
                                    dataType={f.data_type}
                                    value={{
                                      formula: draft.formula ?? f.formula ?? "",
                                      default_formula: draft.default_formula ?? f.default_formula ?? "",
                                      lookup_filter: draft.lookup_filter ?? f.lookup_filter ?? null,
                                      organization_list: draft.organization_list !== undefined ? draft.organization_list : f.organization_list ?? null,
                                      auto_number: draft.auto_number !== undefined ? draft.auto_number : f.auto_number ?? null,
                                      line_group: draft.line_group !== undefined ? draft.line_group : f.line_group ?? null,
                                      unit_of: draft.unit_of !== undefined ? draft.unit_of : f.unit_of ?? null,
                                      is_money: draft.is_money !== undefined ? draft.is_money : f.is_money ?? false,
                                      taken_from: draft.taken_from !== undefined ? draft.taken_from : f.taken_from ?? null,
                                    }}
                                    lineGroups={types.find((t) => t.object_api_name === objectApi)?.line_groups ?? []}
                                    typeFields={allFields.filter((x) => x.object_api_name === objectApi && x.active !== false)}
                                    placement={draft.zone_role ?? f.zone_role ?? null}
                                    lookupType={f.lookup_object_api_name ?? null}
                                    onChange={(patch) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], ...patch } }))}
                                  />
                                  {f.data_type === "summary" ? (
                                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                                      <span className="text-xs font-medium text-muted-foreground">Summary (how to total the lines)</span>
                                      <SummaryConfigEditor
                                        value={draft.summary ?? f.summary ?? { aggregate: "sum" }}
                                        onChange={(next) => setEditingField((s) => ({ ...s, [fid]: { ...s[fid], summary: next } }))}
                                        typeFields={allFields.filter((x) => x.object_api_name === objectApi && x.active !== false)}
                                        selfApiName={f.api_name}
                                      />
                                    </div>
                                  ) : null}
                                  <div className="space-y-1 text-sm sm:col-span-2 lg:col-span-3">
                                    <p><span className="text-muted-foreground">API name:</span> <span className="font-mono text-xs">{f.api_name}</span> (read-only)</p>
                                    <p><span className="text-muted-foreground">Data type:</span> {f.data_type} (read-only)</p>
                                    <p><span className="text-muted-foreground">Object:</span> <span className="font-mono text-xs">{objectApi || "—"}</span></p>
                                    {f.is_system && (
                                      <p className="text-xs italic text-muted-foreground">System field — hard delete is blocked; retire is allowed to hide from new layouts.</p>
                                    )}
                                  </div>
                                </div>
                                <div className="mt-4 flex flex-wrap gap-2">
                                  <Button
                                    disabled={busy || !objectApi}
                                    onClick={() => void updateField(objectApi, f.api_name, {
                                      label: draft.label ?? f.label,
                                      value_set_api_name: draft.value_set_api_name ?? f.value_set_api_name,
                                      lookup_object_api_name: draft.lookup_object_api_name ?? f.lookup_object_api_name,
                                      lookup_delete_rule: draft.lookup_delete_rule ?? f.lookup_delete_rule ?? null,
                                      is_required: draft.is_required ?? f.is_required,
                                      active: draft.active ?? f.active,
                                      zone_role: draft.zone_role ?? f.zone_role ?? null,
                                      show_in_column: draft.show_in_column ?? f.show_in_column ?? false,
                                      ...(draft.summary ? { summary: draft.summary } : {}),
                                      ...(draft.formula !== undefined ? { formula: draft.formula } : {}),
                                      ...(draft.default_formula !== undefined ? { default_formula: draft.default_formula } : {}),
                                      ...(draft.lookup_filter !== undefined
                                        ? { lookup_filter: draft.lookup_filter?.field?.trim() || draft.lookup_filter?.bridge ? draft.lookup_filter : null }
                                        : {}),
                                      ...(draft.organization_list !== undefined ? { organization_list: draft.organization_list } : {}),
                                      ...(draft.auto_number !== undefined ? { auto_number: draft.auto_number } : {}),
                                      ...(draft.line_group !== undefined ? { line_group: draft.line_group } : {}),
                                      ...(draft.unit_of !== undefined ? { unit_of: draft.unit_of } : {}),
                                      ...(draft.is_money !== undefined ? { is_money: draft.is_money } : {}),
                                      ...(draft.taken_from !== undefined ? { taken_from: draft.taken_from?.lookup_field && draft.taken_from.field.trim() ? draft.taken_from : null } : {}),
                                    })}
                                    style={{ backgroundColor: theme.colors.brand }}
                                    className="text-white"
                                  >
                                    Save changes
                                  </Button>
                                  <Button
                                    variant="outline"
                                    onClick={() => {
                                      setExpandedField(null);
                                      setEditingField((s) => {
                                        const n = { ...s };
                                        delete n[fid];
                                        return n;
                                      });
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                  <Button
                                    variant="outline"
                                    disabled={busy || !objectApi || f.active === false}
                                    title="Hide this field from new layouts. Existing records keep their stored values."
                                    onClick={() => void requestFieldLifecycle(objectApi, f.api_name, f.label, !!f.is_system, "retire")}
                                  >
                                    Retire
                                  </Button>
                                  {!f.is_system && (
                                    <Button
                                      variant="outline"
                                      disabled={busy || !objectApi}
                                      title="Permanently remove this custom field definition. Referenced fields must be retired instead."
                                      className="border-destructive/40 text-destructive hover:bg-destructive/10"
                                      onClick={() => void requestFieldLifecycle(objectApi, f.api_name, f.label, !!f.is_system, "delete")}
                                    >
                                      Delete
                                    </Button>
                                  )}
                                </div>
                                {fieldDeletePending && fieldDeletePending.objectApiName === objectApi && fieldDeletePending.apiName === f.api_name && (
                                  <div className="mt-4 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                                    <p className="font-medium">
                                      {fieldDeletePending.mode === "delete" ? "Hard-delete" : "Retire"} field “{fieldDeletePending.label}”?
                                    </p>
                                    <p className="mt-1 text-muted-foreground">
                                      {fieldDeletePending.mode === "delete"
                                        ? "Delete permanently removes this custom field definition when nothing references it. If records still use it, retire the field instead so history stays intact."
                                        : "Retire hides this field from new layouts and catalogs. Existing records keep their stored values. You can reactivate it later."}
                                      {fieldDeletePending.isSystem ? " System fields cannot be hard-deleted." : ""}
                                    </p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      <Button
                                        disabled={busy}
                                        className="bg-destructive text-white hover:bg-destructive/90"
                                        onClick={() => void confirmFieldLifecycle()}
                                      >
                                        Confirm {fieldDeletePending.mode === "delete" ? "delete" : "retire"}
                                      </Button>
                                      <Button variant="outline" onClick={() => setFieldDeletePending(null)}>Cancel</Button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </ExpandRow>
                          )}
                        </Fragment>
                      );
                    })}
                    {filteredFields.length === 0 && (
                      <tr><td colSpan={fieldCols.length} className="px-4 py-8 text-center text-muted-foreground">No fields found. Use New Field to add one.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── PICKLISTS ── */}
      {section === "picklists" && (
        <div role="tabpanel" className="space-y-3">
          <SubTabBar
            items={[{ id: "configuration", label: "Picklists" }]}
            activeId={subTab}
            accent={theme.colors.brand}
            onSelect={setSubTab}
            ariaLabel="Picklists sub-sections"
          />
          <Card className="min-h-[640px] overflow-hidden">
            <CardHeader className="border-b bg-muted/30">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="mt-1 text-sm text-muted-foreground">Value sets for picklist fields. Filter by kind or search. Expand a row to view, add, or delete options (delete prompts for replacement when referenced).</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="flex flex-nowrap items-center justify-end gap-2">
                    <select
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                      value={vsKindFilter}
                      onChange={(e) => setVsKindFilter((e.target.value || "") as "" | "standard" | "custom")}
                    >
                      <option value="">All kinds</option>
                      <option value="standard">Standard / DB Core</option>
                      <option value="custom">Custom</option>
                    </select>
                    <input
                      className="w-32 rounded-md border border-input bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Search…"
                      value={vsFilter}
                      onChange={(e) => setVsFilter(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowVsForm((s) => !s)}
                      className="rounded-md px-3 py-1.5 text-sm font-medium text-white"
                      style={{ backgroundColor: theme.colors.brand }}
                    >
                      {showVsForm ? "Close" : "New Picklist"}
                    </button>
                  </div>
                  <Badge className="shrink-0 border-0 text-white" style={{ backgroundColor: theme.colors.brand }}>Picklists</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-0 p-0">
              {showVsForm && (
                <CreateForm
                  fields={[
                    { key: "api_name", label: "API name", placeholder: "value_set api_name" },
                    { key: "label", label: "Label", placeholder: "Label" },
                    { key: "options", label: "Options (one per line)", type: "textarea", placeholder: "Option 1\nOption 2\nOption 3" },
                  ]}
                  accent={theme.colors.brand}
                  onSubmit={createValueSet}
                  onCancel={() => setShowVsForm(false)}
                  busy={busy}
                  submitLabel="Create picklist"
                />
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] border-collapse text-left text-sm">
                  <thead>
                    <ColumnHeaders
                      cols={picklistCols}
                      meta={PICKLIST_COL_META}
                      sort={vsSort}
                      onSort={(k) => setVsSort((s) => toggleSort(s, k))}
                      onReorder={reorderPicklistCols}
                      dragOver={picklistDragOver}
                      onDragOverKey={setPicklistDragOver}
                    />
                  </thead>
                  <tbody>
                    {filteredValueSets.map((vs) => {
                      const isExpanded = expandedVs === vs.api_name;
                      const items = vsItems[vs.api_name] || [];
                      return (
                        <Fragment key={vs.api_name}>
                          <tr
                            className={cn(
                              "cursor-pointer border-b border-border/70 transition-colors hover:bg-muted/30",
                              isExpanded && "bg-muted/40",
                            )}
                            onClick={(e) => {
                              if (rowClickIsToggle(e.target)) toggleVsRow(vs);
                            }}
                          >
                            {picklistCols.map((key) => {
                              if (key === "system") {
                                return (
                                  <td key={key} className="px-4 py-3 align-top">
                                    {vs.is_system ? <span className="text-xs font-medium text-amber-600">System</span> : <span className="text-xs text-muted-foreground">—</span>}
                                  </td>
                                );
                              }
                              if (key === "kind") {
                                return <td key={key} className="px-4 py-3 align-top"><StandardBadge isSystem={!!vs.is_system} /></td>;
                              }
                              if (key === "api_name") {
                                return <td key={key} className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">{vs.api_name}</td>;
                              }
                              if (key === "label") {
                                return (
                                  <td key={key} className="px-4 py-3 align-top font-medium">
                                    {formatSampleLabel(vs.label, !!vs.is_system)}
                                    <RecordIdDisplay id={vs.id} />
                                  </td>
                                );
                              }
                              if (key === "options") {
                                return (
                                  <td key={key} className="px-4 py-3 align-top text-muted-foreground">
                                    {items.length > 0 ? items.length + " option" + (items.length !== 1 ? "s" : "") : "—"}
                                  </td>
                                );
                              }
                              return (
                                <td key={key} className="px-4 py-3 text-right align-top" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={() => toggleVsRow(vs)}
                                    className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                                    style={isExpanded ? { borderColor: theme.colors.brand, color: theme.colors.brand } : undefined}
                                  >
                                    {isExpanded ? "Close" : "Expand"}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                          {isExpanded && (
                            <ExpandRow colSpan={picklistCols.length}>
                              <div className="border-t border-border bg-muted/20 px-4 py-4 sm:px-6" style={{ boxShadow: `inset 3px 0 0 ${theme.colors.brand}` }}>
                                <div className="mb-4 space-y-1" data-picklist-order>
                                  <BooleanSwitch
                                    checked={!!vs.keeps_order}
                                    label="Keep this order (the values follow a process or a sequence)"
                                    onChange={(next) => {
                                      if (vs.is_system) return;
                                      void (async () => {
                                        setBusy(true); setError(null); setStatus(null);
                                        try {
                                          await api("/api/catalog/value-sets/" + encodeURIComponent(vs.api_name), { method: "PATCH", body: JSON.stringify({ keeps_order: next }) });
                                          setStatus("Updated " + vs.label);
                                          await load();
                                        } catch (e) {
                                          setError(e instanceof Error ? e.message : "Update failed");
                                        } finally {
                                          setBusy(false);
                                        }
                                      })();
                                    }}
                                  />
                                  <p className="text-[11px] text-muted-foreground">
                                    {vs.keeps_order
                                      ? "Lists show these options in the order below (as for a Status: Draft, Packed, Shipped)."
                                      : "Lists show these options alphabetically, so one is found by its name."}
                                    {vs.is_system ? " This picklist comes with VBA; its order is set by the release." : ""}
                                  </p>
                                </div>
                                <PicklistEditor
                                  apiName={vs.api_name}
                                  reloadKey={items.map((i) => i.api_value).join("|")}
                                  onChanged={() => { void load(); void loadVsItems(vs.api_name); }}
                                  onDelete={(item) => void requestDeleteOption(vs.api_name, item)}
                                />
                                <div className="mb-3">
                                {deletePending && deletePending.vsApiName === vs.api_name && (
                                  <div className="mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-3 text-sm">
                                    <p className="font-medium">
                                      <>Replace references to &ldquo;{deletePending.label}&rdquo; ({deletePending.apiValue})</>
                                    </p>
                                    <p className="mt-1 text-muted-foreground">
                                      {deletePending.referenceCount > 0
                                        ? deletePending.referenceCount + " existing reference" + (deletePending.referenceCount === 1 ? "" : "s") + " must move to another option before delete."
                                        : "Choose a replacement option, then confirm delete."}
                                    </p>
                                    {deletePending.remaining.length === 0 ? (
                                      <p className="mt-2 text-destructive">No remaining options available for replacement. Add another option first.</p>
                                    ) : (
                                      <div className="mt-3 flex flex-wrap items-end gap-2">
                                        <label className="flex flex-col gap-1">
                                          <span className="text-xs font-medium text-muted-foreground">Replacement value</span>
                                          <select
                                            className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                                            value={deletePending.replacement}
                                            onChange={(e) =>
                                              setDeletePending((s) =>
                                                s ? { ...s, replacement: e.target.value } : s,
                                              )
                                            }
                                          >
                                            {deletePending.remaining.map((o) => (
                                              <option key={o.api_value} value={o.api_value}>
                                                {o.label} ({o.api_value})
                                              </option>
                                            ))}
                                          </select>
                                        </label>
                                        <Button
                                          disabled={busy || !deletePending.replacement}
                                          onClick={() => void confirmDeleteOption()}
                                          style={{ backgroundColor: theme.colors.brand }}
                                          className="text-white"
                                        >
                                          Delete & remap
                                        </Button>
                                        <Button variant="outline" onClick={() => setDeletePending(null)}>
                                          Cancel
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                )}
                                </div>
                                <div className="mt-4">
                                  <label className="mb-1 block text-sm font-medium">Add options (one per line)</label>
                                  <textarea
                                    className="min-h-[80px] w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    placeholder={"New option 1\nNew option 2"}
                                    value={optText[vs.api_name] || ""}
                                    onChange={(e) => setOptText((s) => ({ ...s, [vs.api_name]: e.target.value }))}
                                  />
                                  <Button
                                    disabled={busy || !(optText[vs.api_name] || "").trim()}
                                    onClick={() => void addOptions(vs.api_name)}
                                    style={{ backgroundColor: theme.colors.brand }}
                                    className="mt-2 text-white"
                                  >
                                    Add options
                                  </Button>
                                </div>
                              </div>
                            </ExpandRow>
                          )}
                        </Fragment>
                      );
                    })}
                    {filteredValueSets.length === 0 && (
                      <tr><td colSpan={picklistCols.length} className="px-4 py-8 text-center text-muted-foreground">{valueSets.length === 0 ? "No picklists yet. Use New Picklist to add the first one." : "No picklists match these filters."}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── LAYOUTS ── */}
      {section === "layouts" && (
        <div role="tabpanel" className="space-y-3">
          <SubTabBar
            items={[{ id: "configuration", label: "Layouts" }]}
            activeId={subTab}
            accent={theme.colors.brand}
            onSelect={setSubTab}
            ariaLabel="Layouts sub-sections"
          />
          <Card className="min-h-[640px] overflow-hidden">
            <CardHeader className="border-b bg-muted/30">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="mt-1 text-sm text-muted-foreground">Visual form layout builder. Filter by parent, kind, or structure. Configure sections, field order, visibility, and 1 / 2 / 4 / 6 / 8 column grids.</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="flex flex-nowrap items-center justify-end gap-2">
                    <select
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                      value={layoutParentFilter}
                      onChange={(e) => setLayoutParentFilter(e.target.value)}
                    >
                      <option value="">All parents</option>
                      {parents.map((p) => (
                        <option key={p.parent_kind + ":" + p.parent_api_name} value={p.parent_kind + ":" + p.parent_api_name}>{p.group ? p.group + " — " : ""}{p.label}</option>
                      ))}
                    </select>
                    <select
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                      value={layoutKindFilter}
                      onChange={(e) => setLayoutKindFilter((e.target.value || "") as "" | "standard" | "custom")}
                    >
                      <option value="">All kinds</option>
                      <option value="standard">Standard / DB Core</option>
                      <option value="custom">Custom</option>
                    </select>
                    <select
                      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                      value={layoutStructureFilter}
                      onChange={(e) => setLayoutStructureFilter(e.target.value)}
                    >
                      <option value="">All structures</option>
                      <option value="list">Lines</option>
                      <option value="header">Header</option>
                      <option value="header_lines">Header and lines</option>
                    </select>
                    <input
                      className="w-32 rounded-md border border-input bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Search…"
                      value={layoutSearch}
                      onChange={(e) => setLayoutSearch(e.target.value)}
                    />
                  </div>
                  <Badge className="shrink-0 border-0 text-white" style={{ backgroundColor: theme.colors.brand }}>Layouts</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <LayoutEditorWrapper
                key={layoutFocusType || "layout-none"}
                parentFilter={layoutParentFilter}
                kindFilter={layoutKindFilter}
                structureFilter={layoutStructureFilter}
                search={layoutSearch}
                initialTypeApiName={layoutFocusType}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── PRINT TEMPLATES (1.0.28) ── */}
      {section === "print" && <PrintTemplatesEditor types={types} initialType={layoutFocusType || undefined} />}

      {/* ── RETIRED (1.0.36) ── */}
      {section === "retired" && <RetiredPanel />}
    </div>
  );
}
