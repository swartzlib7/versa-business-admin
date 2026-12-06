/** Runtime adapter for the saved Layout Editor pilot. */
import type { OrganizationListUse } from "@/lib/organizations/lists";
import type { LookupFilter } from "@/lib/catalog/lookup-filter";
import { listFieldDefinitions, type CatalogDataType, type FieldDefinition } from "@/lib/fixtures/catalog";
import { dataTypeToUiKind, fieldDefinitionToUi, helpForField, optionsForField, type UiListingField } from "@/lib/catalog/layout-to-fields";
import { isDriverCodeOwnedField } from "@/lib/public/render-driver-locks";
import type { LayoutSection } from "@/components/catalog/layout-driven-form";
import { isBlankLayoutApiName, normalizeLayoutColumns, normalizeLayoutSpan } from "@/lib/catalog/layout-grid";

export type SavedLayoutField = { api_name?: unknown; label?: unknown; visible?: unknown; span?: unknown };
export type SavedLayoutSection = { id?: unknown; label?: unknown; columns?: unknown; fields?: unknown };
export type SavedLayoutConfig = { objectApiName?: unknown; layoutType?: unknown; sections?: unknown };

/**
 * Minimal field shape the runtime adapter can resolve against. Dynamic record
 * objects keep their fields server-side (GET /api/catalog/record-types/:apiName),
 * so callers may supply those fields instead of the client fixture list.
 */
export type RuntimeFieldSource = {
  api_name: string;
  label: string;
  data_type: string;
  is_system?: boolean;
  is_required?: boolean;
  value_set_api_name?: string | null;
  /** J4: header_lines placement — "header" | "list" (undefined = default). */
  zone_role?: "header" | "list" | null;
  is_secret?: boolean;
  lookup_object_api_name?: string | null;
  summary?: { percent_of?: string | null } | null;
  lookup_filter?: LookupFilter | null;
  organization_list?: OrganizationListUse | null;
  /** 1.0.31: a Unit field tied to a product (the Unit list offers that product's units). */
  unit_of?: { product_field: string } | null;
  read_only?: boolean;
  /** 1.0.26: Number automatically - given by VBA, read-only on screen. */
  auto_number?: unknown;
};

/** Converts a server-supplied dynamic field into a UI field. */
function runtimeFieldToUi(field: RuntimeFieldSource, objectApiName: string): UiListingField {
  const { options, optionLabels } = optionsForField(field);
  return {
    key: field.api_name,
    object: objectApiName,
    label: field.label,
    help: helpForField(field.api_name, objectApiName) ?? (field.auto_number ? "Given by VBA when the record is first saved; it can't be typed or changed" : undefined),
    kind: dataTypeToUiKind(field.data_type as CatalogDataType),
    options,
    optionLabels,
    required: field.is_required,
    isSystem: field.is_system,
    zoneRole: field.zone_role ?? null,
    secret: field.is_secret === true || field.api_name === "configuration",
    lookupObjectApiName: field.lookup_object_api_name ?? null,
    readOnly: field.read_only === true || !!field.auto_number || isDriverCodeOwnedField(objectApiName, field.api_name),
    summaryPercent: !!field.summary?.percent_of,
    lookupFilter: field.lookup_filter ?? null,
    organizationList: field.organization_list ?? null,
    unitOf: field.unit_of ?? null,
  };
}

/**
 * Returns undefined when the saved layout is absent or unusable, preserving
 * catalog fallback. When fieldSource is supplied (dynamic record objects),
 * saved visible fields are resolved against it; otherwise the client fixture
 * list is used so non-dynamic (User/Project) pilots keep existing behavior.
 */
export function savedLayoutToRuntimeSections(
  config: SavedLayoutConfig | null | undefined,
  objectApiName: string,
  layoutType: "detail" | "edit",
  fieldSource?: RuntimeFieldSource[],
): LayoutSection[] | undefined {
  if (!config || config.objectApiName !== objectApiName || config.layoutType !== layoutType || !Array.isArray(config.sections)) return undefined;
  const useFullDefinitions = !(fieldSource && fieldSource.length);
  const source: RuntimeFieldSource[] =
    fieldSource && fieldSource.length ? fieldSource : listFieldDefinitions(objectApiName);
  const fieldsByApi = new Map<string, RuntimeFieldSource>(source.map((field) => [field.api_name, field]));
  const sections: LayoutSection[] = [];
  for (const [sectionIndex, rawSection] of config.sections.entries()) {
    if (!rawSection || typeof rawSection !== "object") continue;
    const section = rawSection as SavedLayoutSection;
    if (!Array.isArray(section.fields)) continue;
    const columns = normalizeLayoutColumns(section.columns);
    const fields: UiListingField[] = [];
    for (const rawField of section.fields) {
      if (!rawField || typeof rawField !== "object") continue;
      const field = rawField as SavedLayoutField;
      if (typeof field.api_name !== "string") continue;
      if (isBlankLayoutApiName(field.api_name)) {
        fields.push({
          key: field.api_name,
          label: "",
          blank: true,
          span: normalizeLayoutSpan(field.span, columns),
        });
        continue;
      }
      if (field.visible !== true) continue;
      const definition = fieldsByApi.get(field.api_name);
      if (!definition) continue;
      const ui = useFullDefinitions
        ? fieldDefinitionToUi(definition as FieldDefinition)
        : runtimeFieldToUi(definition, objectApiName);
      fields.push({ ...ui, span: normalizeLayoutSpan(field.span, columns) });
    }
    if (!fields.length) continue;
    sections.push({
      id: typeof section.id === "string" && section.id ? section.id : `saved-${sectionIndex}`,
      label: typeof section.label === "string" && section.label ? section.label : "General",
      columns,
      fields,
    });
  }
  return sections.length ? sections : undefined;
}
