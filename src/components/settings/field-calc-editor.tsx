"use client";

/**
 * Records Editor (1.0.15): Formula, Calculated default and Lookup filter
 * settings of one field; Number automatically for header Text fields (1.0.26). The server checks formulas when the field is saved
 * (unknown fields, loops) and returns a plain message.
 */
import { sortByLabel } from "@/lib/ui/sort-options";
import type { LookupFilter } from "@/lib/catalog/lookup-filter";
import type { AutoNumber } from "@/lib/records/auto-number";
import { FORMULA_FUNCTIONS } from "@/lib/records/formula";

export type UnitOfRule = { product_field: string; quantity_field: string; stock_qty_field?: string };
type Draft = {
  formula?: string | null;
  default_formula?: string | null;
  lookup_filter?: LookupFilter | null;
  auto_number?: AutoNumber | null;
  /** 1.0.30: the lines table a lines field is in (empty = the main lines). */
  line_group?: string | null;
  /** 1.0.30: a Picklist of units tied to a product and a quantity (state_stock.md §7). */
  unit_of?: UnitOfRule | null;
  /** 1.0.32: a Formula that works out an amount of money. */
  is_money?: boolean;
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
}: {
  dataType: string;
  value: Draft;
  onChange: (patch: Draft) => void;
  /** Lines fields are not numbered automatically. */
  placement?: "header" | "list" | null;
  /** 1.0.30: the type's extra lines tables and its fields (for Lines table and Unit of). */
  lineGroups?: Array<{ key: string; label: string }>;
  typeFields?: TypeField[];
}) {
  const isFormula = dataType === "formula";
  const isNumber = dataType === "number" || dataType === "currency";
  const isLookup = dataType === "lookup";
  const isNumbered = dataType === "text" && placement !== "list";
  const inLines = placement === "list";
  const hasTable = inLines && (lineGroups.length > 0 || !!value.line_group);
  const isUnit = dataType === "picklist";
  if (!isFormula && !isNumber && !isLookup && !isNumbered && !hasTable && !isUnit) return null;
  const rule = value.auto_number ?? null;
  const unit = value.unit_of ?? null;
  const same = typeFields.filter((f) => (f.zone_role === "list") === inLines);
  const products = same.filter((f) => f.data_type === "lookup" && f.lookup_object_api_name === "production_product");
  const numbers = same.filter((f) => f.data_type === "number");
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
      {isLookup ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Only offer records where (optional)</span>
            <input
              className={inputCls}
              value={value.lookup_filter?.field ?? ""}
              placeholder="field API name, e.g. org_type"
              onChange={(e) =>
                onChange({ lookup_filter: { ...(value.lookup_filter ?? { value: "" }), field: e.target.value } })
              }
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">equals</span>
            <input
              className={inputCls}
              value={value.lookup_filter?.value ?? ""}
              placeholder="e.g. vendor"
              disabled={!!value.lookup_filter?.from_field}
              onChange={(e) =>
                onChange({ lookup_filter: { field: value.lookup_filter?.field ?? "", value: e.target.value } })
              }
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">or equals this record&apos;s field</span>
            <input
              className={inputCls}
              value={value.lookup_filter?.from_field ?? ""}
              placeholder="e.g. customer_org_id"
              onChange={(e) =>
                onChange({
                  lookup_filter: e.target.value
                    ? { field: value.lookup_filter?.field ?? "", value: "", from_field: e.target.value }
                    : { field: value.lookup_filter?.field ?? "", value: "" },
                })
              }
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
