/**
 * ERD-C helpers: turn catalog field_definition + layout_definition into UI field lists.
 */
import type { OrganizationListUse } from "@/lib/organizations/lists";
import { sortOptionPairs } from "@/lib/ui/sort-options";
import type { LookupFilter } from "@/lib/catalog/lookup-filter";
import {
  getDefaultLayout,
  getValueSetByApiName,
  listFieldDefinitions,
  listValueSetItems,
  type CatalogDataType,
  type FieldDefinition,
  type LayoutDefinition,
} from "@/lib/fixtures/catalog";
import { isDriverCodeOwnedField } from "@/lib/public/render-driver-locks";

export type UiFieldKind =
  | "text"
  | "textarea"
  | "select"
  | "boolean"
  | "number"
  | "date"
  | "datetime"
  | "email"
  | "url"
  | "phone"
  | "lookup"
  | "image_gallery"
  | "attachments"
  | "summary"
  | "formula"
  | "text_list"
  | "multi_lookup";

export type UiListingField = {
  key: string;
  /**
   * The object whose field this is (1.0.49, OI-40). A rule a form applies for one record type
   * (an Element's Selection, a Schedule's times) reads it, so a field of the same name on another
   * type is left alone.
   */
  object?: string;
  label: string;
  kind?: UiFieldKind;
  options?: string[];
  optionLabels?: string[];
  column?: boolean;
  required?: boolean;
  dataType?: CatalogDataType;
  isSystem?: boolean;
  /** Runtime saved-layout preference; defaults to one grid column. */
  span?: number;
  /** J4: header_lines placement — "header" | "list" (undefined = default). */
  zoneRole?: "header" | "list" | null;
  /** Mask on screen; Show / Hide in the form. */
  secret?: boolean;
  /** 1.0.14: a Summary field shown as a percentage. */
  summaryPercent?: boolean;
  /** 1.0.15: lookup filter (only target records whose field equals the value). */
  lookupFilter?: LookupFilter | null;
  /** 1.0.53: the Collaboration list this lookup uses the organization in (the picker offers that list first). */
  organizationList?: OrganizationListUse | null;
  /** 1.0.32: labels of picklist values no longer offered, so records that still hold one read right. */
  hiddenLabels?: Record<string, string>;
  /** 1.0.31: a Unit tied to a product (a field of the same form): offers only that product's units. */
  unitOf?: { product_field: string } | null;
  lookupObjectApiName?: string | null;
  /** Empty grid cell from the Layout Editor (`__blank__*`). */
  blank?: boolean;
  help?: string;
  /** Staff cannot change this value (code-owned or stamp). */
  readOnly?: boolean;
};

export function dataTypeToUiKind(dt: CatalogDataType): UiFieldKind {
  switch (dt) {
    case "long_text":
      return "textarea";
    case "picklist":
    case "multipicklist":
      return "select";
    case "boolean":
      return "boolean";
    case "number":
      return "number";
    case "date":
      return "date";
    case "datetime":
      return "datetime";
    case "email":
      return "email";
    case "url":
      return "url";
    case "phone":
      return "phone";
    case "file":
      return "url";
    case "image_gallery":
      return "image_gallery";
    case "attachments":
      return "attachments";
    case "summary":
      return "summary";
    case "formula":
      return "formula";
    case "currency":
      return "number";
    case "text_list":
      return "text_list";
    case "multi_lookup":
      return "multi_lookup";
    case "lookup":
      return "lookup";
    default:
      return "text";
  }
}

export type OptionsFieldSource = {
  data_type: string;
  api_name?: string;
  object_api_name?: string;
  value_set_api_name?: string | null;
};

export function optionsForField(fd: OptionsFieldSource): {
  options?: string[];
  optionLabels?: string[];
} {
  if (fd.data_type === "boolean") {
    return { options: ["true", "false"], optionLabels: ["Yes", "No"] };
  }
  if (fd.api_name === "type" && fd.object_api_name === "user") {
    return { options: ["human", "agent"], optionLabels: ["Human", "Agent"] };
  }
  if (fd.value_set_api_name) {
    const vs = getValueSetByApiName(fd.value_set_api_name);
    if (!vs) return {};
    const items = listValueSetItems(vs.id);
    const listed = { options: items.map((i) => i.api_value), optionLabels: items.map((i) => i.label) };
    return vs.keeps_order ? listed : sortOptionPairs(listed.options, listed.optionLabels);
  }
  return {};
}

export type ValueSetOptionSource = {
  api_name: string;
  /** 1.0.31: the values follow a process or sequence; otherwise they are listed alphabetically. */
  keeps_order?: boolean;
  items?: { api_value: string; label: string; active?: boolean }[];
};

/** Picklist choices from the live catalog response. Falls back to the bundled seed. */
export function optionsFromValueSets(
  fd: OptionsFieldSource,
  valueSets?: ValueSetOptionSource[],
): { options?: string[]; optionLabels?: string[]; hiddenLabels?: Record<string, string> } {
  const name = fd.value_set_api_name;
  const vs = name ? valueSets?.find((set) => set.api_name === name) : undefined;
  if (vs?.items) {
    const items = vs.items.filter((item) => item.active !== false);
    const listed = { options: items.map((item) => item.api_value), optionLabels: items.map((item) => item.label) };
    // 1.0.32: values no longer offered keep their labels for the records that still hold them.
    const hidden = vs.items.filter((item) => item.active === false);
    const hiddenLabels = hidden.length ? Object.fromEntries(hidden.map((item) => [item.api_value, item.label])) : undefined;
    return { ...(vs.keeps_order ? listed : sortOptionPairs(listed.options, listed.optionLabels)), ...(hiddenLabels ? { hiddenLabels } : {}) };
  }
  return optionsForField(fd);
}

const FIELD_HELP: Record<string, string> = {
  scale_name: "Shown rotated on the graph next to the scale numbers",
  scale_start: "Lowest expected for period",
  scale_end: "Highest expected for period",
  frequency_start: "From Start datetime and Frequency type",
  period_target: "Quota for one period. Drawn as the target line on the graph",
  slot_target: "Period target divided by Frequency quantity",
  source_record_type: "Optional. Fill the values from the lines of this record type instead of entering them",
  source_read_from: "Lines totals the lines of the records; Records reads the records' own fields (e.g. invoice Date and Amount)",
  source_record_id: "Lines only. Leave empty to use every record of the type",
  source_date_field: "Each line counts in the step its date falls in",
  source_value_field: "Total this field per step. Empty counts the lines",
  source_filter_field: "Optional. Only lines where this field equals the value below",
  source_filter_value: "true for a ticked checkbox",
  source_filter_field_2: "Optional. A second condition: a line counts only when both hold",
  source_filter_value_2: "Commas match any of the values (shipped, delivered)",
  code_key:
    "Which product code paints (page-header, statistics-header). Owned by the code: not editable. Staff rename the driver; they do not invent a key.",
  compatible_record_type:
    "The record type this driver paints. Owned by the code: not editable.",
  driver_id:
    "The Rendering Driver that paints this Element's records. The record type comes from the driver; how it is displayed is set on each Cell.",
  target_record_type:
    "The record type this Element selects from. Set by its driver.",
  target_record_id:
    "Which record this Element shows, for Selection One.",
  filter_json:
    "Which records to include when Selection Type is Filter. Conditions are combined with AND.",
};

/** Help that only applies to one record type (1.0.14: Status help was showing on every type). */
const OBJECT_FIELD_HELP: Record<string, Record<string, string>> = {
  render_driver: {
    status:
      "Active is required for new Elements and for visitor paint. Leaving Active while Elements use the driver needs a confirm.",
  },
};

export function helpForField(apiName: string, objectApiName?: string): string | undefined {
  return (objectApiName ? OBJECT_FIELD_HELP[objectApiName]?.[apiName] : undefined) ?? FIELD_HELP[apiName];
}

export function fieldDefinitionToUi(fd: FieldDefinition): UiListingField {
  const { options, optionLabels } = optionsForField(fd);
  return {
    key: fd.api_name,
    object: fd.object_api_name,
    label: fd.label,
    help: helpForField(fd.api_name, fd.object_api_name) ?? (fd.auto_number ? "Given by VBA when the record is first saved; it can't be typed or changed" : undefined),
    kind: dataTypeToUiKind(fd.data_type),
    options,
    optionLabels,
    required: fd.is_required,
    dataType: fd.data_type,
    isSystem: fd.is_system,
    zoneRole: fd.zone_role ?? null,
    lookupObjectApiName: fd.lookup_object_api_name ?? null,
    readOnly:
      fd.read_only === true ||
      !!fd.auto_number ||
      isDriverCodeOwnedField(fd.object_api_name, fd.api_name),
    lookupFilter: fd.lookup_filter ?? null,
    organizationList: fd.organization_list ?? null,
    secret:
      fd.is_secret === true ||
      (fd.object_api_name === "vendor_credential" && fd.api_name === "configuration"),
    summaryPercent: !!fd.summary?.percent_of,
  };
}

export function listingFieldsFromCatalog(objectApiName: string): UiListingField[] {
  const layout = getDefaultLayout(objectApiName, "list");
  const all = listFieldDefinitions(objectApiName);
  const byApi = new Map(all.map((f) => [f.api_name, f]));

  if (!layout) {
    return all.map((fd) => {
      const ui = fieldDefinitionToUi(fd);
      return {
        ...ui,
        column:
          fd.data_type !== "long_text" &&
          fd.data_type !== "image_gallery" &&
          fd.data_type !== "attachments" &&
          fd.data_type !== "text_list" &&
          !ui.secret,
      };
    });
  }

  const orderedKeys = layout.body.sections.flatMap((s) => s.fields);
  const listKeys = new Set(orderedKeys);
  const result: UiListingField[] = [];

  for (const key of orderedKeys) {
    const fd = byApi.get(key);
    if (!fd) continue;
    const ui = fieldDefinitionToUi(fd);
    result.push({
      ...ui,
      column:
        !ui.secret &&
        fd.data_type !== "image_gallery" &&
        fd.data_type !== "attachments" &&
        fd.data_type !== "text_list",
    });
  }

  for (const fd of all) {
    if (listKeys.has(fd.api_name)) continue;
    result.push({
      ...fieldDefinitionToUi(fd),
      column: false,
    });
  }

  return result;
}

export function editFieldsFromCatalog(objectApiName: string): {
  layout: LayoutDefinition | undefined;
  fields: UiListingField[];
  sections: Array<{
    id: string;
    label: string;
    columns: 1 | 2 | 4 | 6 | 8;
    fields: UiListingField[];
  }>;
} {
  const layout = getDefaultLayout(objectApiName, "edit");
  const all = listFieldDefinitions(objectApiName);
  const byApi = new Map(all.map((f) => [f.api_name, f]));

  if (!layout) {
    const fields = all.map(fieldDefinitionToUi);
    return {
      layout: undefined,
      fields,
      sections: [{ id: "all", label: "Fields", columns: 2, fields }],
    };
  }

  const sections = layout.body.sections.map((sec) => ({
    id: sec.id,
    label: sec.label,
    columns: sec.columns,
    fields: sec.fields
      .map((k) => byApi.get(k))
      .filter((fd): fd is FieldDefinition => Boolean(fd))
      .map(fieldDefinitionToUi),
  }));

  const fields = sections.flatMap((s) => s.fields);
  return { layout, fields, sections };
}

export function detailSectionsFromCatalog(objectApiName: string) {
  const layout = getDefaultLayout(objectApiName, "detail");
  const all = listFieldDefinitions(objectApiName);
  const byApi = new Map(all.map((f) => [f.api_name, f]));
  if (!layout) {
    return {
      layout: undefined,
      sections: [
        {
          id: "all",
          label: "Details",
          columns: 2 as const,
          fields: all.map(fieldDefinitionToUi),
        },
      ],
    };
  }
  return {
    layout,
    sections: layout.body.sections.map((sec) => ({
      id: sec.id,
      label: sec.label,
      columns: sec.columns,
      fields: sec.fields
        .map((k) => byApi.get(k))
        .filter((fd): fd is FieldDefinition => Boolean(fd))
        .map(fieldDefinitionToUi),
    })),
  };
}

export function resolvePicklistLabel(
  field: UiListingField,
  apiValue: string,
): string {
  // 1.0.32: a value no longer offered still reads by its label.
  const hidden = (field as { hiddenLabels?: Record<string, string> }).hiddenLabels?.[apiValue];
  if (!field.options?.length) return hidden ?? apiValue;
  const idx = field.options.indexOf(apiValue);
  if (idx >= 0 && field.optionLabels?.[idx]) return field.optionLabels[idx];
  return hidden ?? apiValue;
}
