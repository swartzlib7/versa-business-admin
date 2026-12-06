"use client";

/**
 * Records Editor (1.0.15): Formula, Calculated default and Lookup filter
 * settings of one field; Number automatically for header Text fields (1.0.26); Taken from a linked record (1.0.47). The server checks formulas when the field is saved
 * (unknown fields, loops) and returns a plain message.
 */
import { ORG_LISTS, orgListOf, type OrgList, type OrganizationListUse } from "@/lib/organizations/lists";
import { sortByLabel } from "@/lib/ui/sort-options";
import type { LookupFilter } from "@/lib/catalog/lookup-filter";
import { RELATION_KINDS } from "@/lib/relations/kinds";
import type { AutoNumber } from "@/lib/records/auto-number";
import { FORMULA_FUNCTIONS } from "@/lib/records/formula";
import { canTakeFromLookup, TAKING_TYPES, type TakenFrom } from "@/lib/records/taken-from";

export type UnitOfRule = { product_field: string; quantity_field: string; stock_qty_field?: string };
type Draft = {
  formula?: string | null;
  default_formula?: string | null;
  lookup_filter?: LookupFilter | null;
  /** 1.0.53: the Collaboration list a lookup to an organization uses it in. */
  organization_list?: OrganizationListUse | null;
  auto_number?: AutoNumber | null;
  /** 1.0.30: the lines table a lines field is in (empty = the main lines). */
  line_group?: string | null;
  /** 1.0.30: a Picklist of units tied to a product and a quantity (state_stock.md §7). */
  unit_of?: UnitOfRule | null;
  /** 1.0.32: a Formula that works out an amount of money. */
  is_money?: boolean;
  /** 1.0.47: the field takes its value from the record a lookup on the same row names. */
  taken_from?: TakenFrom | null;
};

type TypeField = { api_name: string; label: string; data_type: string; zone_role?: "header" | "list" | null; lookup_object_api_name?: string | null };

const inputCls =
  "w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export const FORMULA_HELP = `Use field API names, numbers, + - * / ( ), comparisons = <> < > <= >=, and ${FORMULA_FUNCTIONS.join(", ")}. Example: line_quantity * line_unit_cost`;

export function FieldCalcEditor({
  dataType,
  value,
  onChange,
  placement,
  lineGroups = [],
  typeFields = [],
  lookupType,
}: {
  dataType: string;
  value: Draft;
  onChange: (patch: Draft) => void;
  /** Lines fields are not numbered automatically. */
  placement?: "header" | "list" | null;
  /** 1.0.30: the type's extra lines tables and its fields (for Lines table and Unit of). */
  lineGroups?: Array<{ key: string; label: string }>;
  typeFields?: TypeField[];
  /** 1.0.51: the record type a lookup field offers (for a filter by bridge). */
  lookupType?: string | null;
}) {
  const isFormula = dataType === "formula";
  const isNumber = dataType === "number" || dataType === "currency";
  const isLookup = dataType === "lookup";
  // 1.0.51: the kinds of bridge the offered records carry (they are the kind's source type).
  const bridgeKinds = isLookup ? sortByLabel(RELATION_KINDS.filter((k) => k.source_type === (lookupType ?? "")), (k) => k.source_label) : [];
  const bridge = value.lookup_filter?.bridge ?? "";
  const listUse = value.organization_list ?? null;
  const isNumbered = dataType === "text" && placement !== "list";
  const inLines = placement === "list";
  const hasTable = inLines && (lineGroups.length > 0 || !!value.line_group);
  const isUnit = dataType === "picklist";
  const canTake = TAKING_TYPES.includes(dataType);
  if (!isFormula && !isNumber && !isLookup && !isNumbered && !hasTable && !isUnit && !canTake) return null;
  const taken = value.taken_from ?? null;
  const rule = value.auto_number ?? null;
  const unit = value.unit_of ?? null;
  const same = typeFields.filter((f) => (f.zone_role === "list") === inLines);
  const products = same.filter((f) => f.data_type === "lookup" && f.lookup_object_api_name === "production_product");
  const numbers = same.filter((f) => f.data_type === "number");
  const lookups = same.filter(canTakeFromLookup);
  const selectCls = inputCls.replace(" font-mono", "");
  return (
    <div className="grid gap-3 sm:col-span-2 lg:col-span-3">
      {hasTable ? (
        <label className="space-y-1.5 sm:max-w-sm">
          <span className="text-xs font-medium text-muted-foreground">Lines table</span>
          <select className={selectCls} value={value.line_group ?? ""} onChange={(e) => onChange({ line_group: e.target.value || null })} aria-label="Lines table">
            <option value="">Main lines</option>
            {lineGroups.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
            {value.line_group && !lineGroups.some((g) => g.key === value.line_group) ? <option value={value.line_group}>{value.line_group}</option> : null}
          </select>
          <span className="block text-[11px] text-muted-foreground">Which table of lines this field is a column of. Tables are added on the record type.</span>
        </label>
      ) : null}
      {isUnit ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex items-center gap-2 pt-6 text-sm sm:col-span-3">
            <input
              type="checkbox"
              checked={!!unit}
              disabled={!unit && !products.length}
              onChange={(e) => onChange({ unit_of: e.target.checked ? { product_field: products[0]?.api_name ?? "", quantity_field: numbers[0]?.api_name ?? "" } : null })}
            />
            <span>This is the unit of a quantity (offers the product&apos;s own units)</span>
          </label>
          {!unit && !products.length ? (
            <span className="block text-[11px] text-muted-foreground sm:col-span-3">Needs a lookup to Products and a Number field in the same place ({inLines ? "lines" : "header"}).</span>
          ) : null}
          {unit ? (
            <>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Product field</span>
                <select className={selectCls} value={unit.product_field} onChange={(e) => onChange({ unit_of: { ...unit, product_field: e.target.value } })} aria-label="Unit of: product field">
                  {sortByLabel(products, (f) => f.label).map((f) => (
                    <option key={f.api_name} value={f.api_name}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Quantity field</span>
                <select className={selectCls} value={unit.quantity_field} onChange={(e) => onChange({ unit_of: { ...unit, quantity_field: e.target.value } })} aria-label="Unit of: quantity field">
                  {sortByLabel(numbers, (f) => f.label).map((f) => (
                    <option key={f.api_name} value={f.api_name}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Quantity in the stock unit (optional)</span>
                <select
                  className={selectCls}
                  value={unit.stock_qty_field ?? ""}
                  onChange={(e) => onChange({ unit_of: { product_field: unit.product_field, quantity_field: unit.quantity_field, ...(e.target.value ? { stock_qty_field: e.target.value } : {}) } })}
                  aria-label="Unit of: stock quantity field"
                >
                  <option value="">(none)</option>
                  {numbers
                    .filter((f) => f.api_name !== unit.quantity_field)
                    .map((f) => (
                      <option key={f.api_name} value={f.api_name}>
                        {f.label}
                      </option>
                    ))}
                </select>
              </label>
              <span className="block text-[11px] text-muted-foreground sm:col-span-3">
                The save takes the product&apos;s stock unit when this is left empty, refuses a unit the product doesn&apos;t have, and writes the quantity in the stock unit to the third field.
              </span>
            </>
          ) : null}
        </div>
      ) : null}
      {isNumbered ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex items-center gap-2 pt-6 text-sm">
            <input
              type="checkbox"
              checked={!!rule}
              onChange={(e) => onChange({ auto_number: e.target.checked ? { prefix: "", digits: 4 } : null })}
            />
            <span>Number automatically</span>
          </label>
          {rule ? (
            <>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Prefix</span>
                <input
                  className={inputCls}
                  value={rule.prefix}
                  placeholder="e.g. SH-"
                  onChange={(e) => onChange({ auto_number: { ...rule, prefix: e.target.value } })}
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Digits</span>
                <input
                  className={inputCls}
                  type="number"
                  min={1}
                  max={12}
                  value={rule.digits}
                  onChange={(e) => onChange({ auto_number: { ...rule, digits: Number(e.target.value) || 4 } })}
                />
              </label>
              <span className="block text-[11px] text-muted-foreground sm:col-span-3">
                A new record left empty here gets the next number: {rule.prefix}
                {"1".padStart(Math.min(Math.max(rule.digits || 4, 1), 12), "0")}, then the highest used plus one. VBA gives it when the record is first saved; nobody can type or change it.
              </span>
            </>
          ) : null}
        </div>
      ) : null}
      {isFormula ? (
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Formula</span>
          <input className={inputCls} value={value.formula ?? ""} onChange={(e) => onChange({ formula: e.target.value })} />
          <span className="block text-[11px] text-muted-foreground">{FORMULA_HELP}</span>
          <span className="flex items-center gap-2 pt-1 text-sm">
            <input type="checkbox" checked={!!value.is_money} onChange={(e) => onChange({ is_money: e.target.checked })} aria-label="An amount of money" />
            <span>An amount of money (prints with the currency sign; a Summary of it does too)</span>
          </span>
        </label>
      ) : null}
      {isNumber ? (
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Calculated default (optional)</span>
          <input
            className={inputCls}
            value={value.default_formula ?? ""}
            placeholder="e.g. line_quantity * line_unit_price"
            onChange={(e) => onChange({ default_formula: e.target.value })}
          />
          <span className="block text-[11px] text-muted-foreground">
            The field follows this calculation until someone types a different value. Clearing it follows again.
          </span>
        </label>
      ) : null}
      {canTake && (lookups.length > 0 || taken) ? (
        <div className="grid gap-3 sm:grid-cols-4" data-field-taken-from>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Taken from the record in (optional)</span>
            <select
              className={selectCls}
              value={taken?.lookup_field ?? ""}
              onChange={(e) => onChange({ taken_from: e.target.value ? { ...(taken ?? { field: "" }), lookup_field: e.target.value } : null })}
              aria-label="Taken from the record in"
            >
              <option value="">Not taken from another record</option>
              {sortByLabel(lookups, (f) => f.label).map((f) => (
                <option key={f.api_name} value={f.api_name}>
                  {f.label}
                </option>
              ))}
              {taken && !lookups.some((f) => f.api_name === taken.lookup_field) ? <option value={taken.lookup_field}>{taken.lookup_field}</option> : null}
            </select>
          </label>
          {taken ? (
            <>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">its field</span>
                <input
                  className={inputCls}
                  value={taken.field}
                  placeholder="field API name, e.g. withhold_pct"
                  onChange={(e) => onChange({ taken_from: { ...taken, field: e.target.value } })}
                  aria-label="The linked record's field"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">only when (optional)</span>
                <select
                  className={selectCls}
                  value={taken.when?.field ?? ""}
                  onChange={(e) => {
                    const { when: _gone, ...rest } = taken;
                    void _gone;
                    onChange({ taken_from: e.target.value ? { ...rest, when: { field: e.target.value, value: taken.when?.value ?? "" } } : rest });
                  }}
                  aria-label="Only when this field"
                >
                  <option value="">Always</option>
                  {sortByLabel(same, (f) => f.label).map((f) => (
                    <option key={f.api_name} value={f.api_name}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              {taken.when ? (
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">equals</span>
                  <input
                    className={inputCls}
                    value={taken.when.value}
                    placeholder="e.g. bill"
                    onChange={(e) => onChange({ taken_from: { ...taken, when: { field: taken.when!.field, value: e.target.value } } })}
                    aria-label="Only when it equals"
                  />
                </label>
              ) : null}
              <span className="block text-[11px] text-muted-foreground sm:col-span-4">
                The field takes the linked record&apos;s value when a new record is saved, when a linked record is picked, and when someone clears the field. A value someone
                typed stays. A record that already exists is not changed by a later save, and keeps what it was written with when the linked record changes later.
              </span>
            </>
          ) : null}
        </div>
      ) : null}
      {isLookup ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Only offer records where (optional)</span>
            <input
              className={inputCls}
              value={value.lookup_filter?.field ?? ""}
              placeholder={bridge ? "not used with a bridge" : "field API name, e.g. kind"}
              disabled={!!bridge}
              onChange={(e) =>
                onChange({ lookup_filter: { ...(value.lookup_filter ?? { value: "" }), field: e.target.value } })
              }
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{bridge ? "is joined to (an id)" : "equals"}</span>
            <input
              className={inputCls}
              value={value.lookup_filter?.value ?? ""}
              placeholder={bridge ? "an organization or record id" : "e.g. vendor"}
              disabled={!!value.lookup_filter?.from_field}
              onChange={(e) =>
                onChange({ lookup_filter: { field: value.lookup_filter?.field ?? "", value: e.target.value, ...(bridge ? { bridge } : {}) } })
              }
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{bridge ? "or is joined to this record's field" : "or equals this record's field"}</span>
            <input
              className={inputCls}
              value={value.lookup_filter?.from_field ?? ""}
              placeholder="e.g. customer_org_id"
              onChange={(e) =>
                onChange({
                  lookup_filter: e.target.value
                    ? { field: value.lookup_filter?.field ?? "", value: "", from_field: e.target.value, ...(bridge ? { bridge } : {}) }
                    : { field: value.lookup_filter?.field ?? "", value: "", ...(bridge ? { bridge } : {}) },
                })
              }
            />
          </label>
          {lookupType === "organization" ? (
            <label className="space-y-1.5 sm:col-span-3">
              <span className="text-xs font-medium text-muted-foreground">Uses the organization as (optional)</span>
              {listUse && typeof listUse !== "string" ? (
                // Chosen by another field's value (a transaction's Counterparty): set over the API.
                <p className="text-sm" data-organization-list="by-field">
                  {Object.entries(listUse.lists)
                    .map(([v, l]) => `${orgListOf(l).label} when ${listUse.by_field} is ${v}`)
                    .join("; ")}
                  . Set over the API (organization_list).
                </p>
              ) : (
                <select
                  className={inputCls}
                  data-organization-list
                  value={typeof listUse === "string" ? listUse : ""}
                  onChange={(e) => onChange({ organization_list: e.target.value ? (e.target.value as OrgList) : null })}
                >
                  <option value="">No list: any organization, and nothing is ticked</option>
                  {ORG_LISTS.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </select>
              )}
              <span className="block text-[11px] text-muted-foreground">
                With a list chosen, the field offers that list&apos;s organizations first, and saving a record with any other organization ticks the list on it: a
                Project&apos;s Customer puts the organization in the Customer list.
              </span>
            </label>
          ) : null}
          {bridgeKinds.length || bridge ? (
            <label className="space-y-1.5 sm:col-span-3">
              <span className="text-xs font-medium text-muted-foreground">Or only records joined by (optional)</span>
              <select
                className={inputCls}
                data-lookup-filter-bridge
                value={bridge}
                onChange={(e) =>
                  onChange({
                    lookup_filter: e.target.value
                      ? { field: "", value: value.lookup_filter?.from_field ? "" : value.lookup_filter?.value ?? "", ...(value.lookup_filter?.from_field ? { from_field: value.lookup_filter.from_field } : {}), bridge: e.target.value }
                      : { field: "", value: "" },
                  })
                }
              >
                <option value="">No bridge: compare a field</option>
                {bridge && !bridgeKinds.some((k) => k.api_name === bridge) ? <option value={bridge}>{bridge}</option> : null}
                {bridgeKinds.map((k) => (
                  <option key={k.api_name} value={k.api_name}>
                    {k.source_label} ({k.api_name})
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-muted-foreground">
                With a bridge chosen, a record is offered when that bridge joins it to the organization or record in this record&apos;s field. Ship to on a shipment: a
                Location joined to the Customer (Organizations here in the Location&apos;s Related box).
              </span>
            </label>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
