"use client";

import { sortByLabel } from "@/lib/ui/sort-options";
import { useEffect, useRef, useState } from "react";
import { codeKeyFromDriverRecord } from "@/lib/public/driver-pairings";
import { driverEntry, type DriverCatalogEntry } from "@/lib/public/render-drivers";

export function useDriverCatalog(driverRecordId?: string): DriverCatalogEntry | undefined {
  const [entry, setEntry] = useState<DriverCatalogEntry | undefined>();
  useEffect(() => {
    if (!driverRecordId) {
      setEntry(undefined);
      return;
    }
    const controller = new AbortController();
    void fetch(`/api/records/${encodeURIComponent(driverRecordId)}`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : {}))
      .then((json: { data?: { data?: Record<string, unknown> } }) => {
        setEntry(driverEntry(codeKeyFromDriverRecord(json.data)));
      })
      .catch(() => setEntry(undefined));
    return () => controller.abort();
  }, [driverRecordId]);
  return entry;
}

/** Copy the Driver's record type onto the Element so the Record lookup stays scoped. */
export function useStampPairingRecordType(
  driverId: string | undefined,
  currentType: string | undefined,
  onStamp: (type: string, previous: string | undefined) => void,
) {
  const entry = useDriverCatalog(driverId);
  const onStampRef = useRef(onStamp);
  onStampRef.current = onStamp;
  const recordType = entry?.recordType?.trim() ?? "";
  useEffect(() => {
    if (!driverId || !recordType || recordType === currentType) return;
    onStampRef.current(recordType, currentType);
  }, [driverId, recordType, currentType]);
}

const FILTER_OPS = [
  { id: "eq", label: "equals" },
  { id: "ne", label: "does not equal" },
  { id: "contains", label: "contains" },
  // 1.0.16 (pairing-filter.ts): the Demo canvas filters on external_id starts with ba_sample:
  { id: "starts_with", label: "starts with" },
  { id: "empty", label: "is empty" },
  { id: "not_empty", label: "is not empty" },
  // 1.0.20 (state_integrations.md I18)
  { id: "in", label: "is one of (comma-separated)" },
  { id: "gte", label: "on or after / at least" },
  { id: "lt", label: "before / less than" },
] as const;

/** The fields of a record type for a filter (plus id and the two dates): Integration lines (1.0.20), Elements (1.0.36). */
function useRecordTypeFields(recordType?: string, headerOnly?: boolean): Array<{ id: string; label: string }> | null {
  const [fields, setFields] = useState<Array<{ id: string; label: string }> | null>(null);
  useEffect(() => {
    const type = (recordType ?? "").trim();
    if (!type) return;
    let live = true;
    fetch(`/api/catalog/record-types/${encodeURIComponent(type)}`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!live) return;
        const list = ((json?.data?.fields ?? []) as Array<{ api_name: string; label: string; zone_role?: string | null }>)
          // An Element's filter tests the record itself: a line's field can never match.
          .filter((f) => !headerOnly || f.zone_role !== "list")
          .map((f) => ({ id: f.api_name, label: f.label }));
        const all = [{ id: "id", label: "ID" }, { id: "created_at", label: "Created" }, { id: "updated_at", label: "Last modified" }, ...list];
        setFields(all.filter((f, i) => all.findIndex((x) => x.id === f.id) === i));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [recordType, headerOnly]);
  return recordType ? fields : null;
}

/** What a condition can test on any record, whatever its type (an Organization board Element). */
const EVERY_RECORD_FIELDS = [
  { id: "created_at", label: "Created" },
  { id: "external_id", label: "External ID" },
  { id: "id", label: "ID" },
  { id: "updated_at", label: "Last modified" },
  { id: "name", label: "Name" },
  { id: "status", label: "Status" },
];

type FilterRow = { field: string; op: string; value: string };

function parseFilters(raw: string): FilterRow[] {
  try {
    const parsed = JSON.parse(raw || "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const rec = row as Record<string, unknown>;
      const field = String(rec.field ?? "").trim();
      if (!field) return [];
      const op = FILTER_OPS.some((item) => item.id === rec.op) ? String(rec.op) : "eq";
      return [{ field, op, value: String(rec.value ?? "") }];
    });
  } catch {
    return [];
  }
}

/** Visual AND filter. Stored as `{ field, op, value }[]`. */
export function PairingFilterField({
  label,
  value,
  onChange,
  readOnly,
  help,
  recordType,
  headerOnly,
}: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  readOnly?: boolean;
  help?: string;
  /** The record type whose fields the conditions pick from. "*" or none: the fields every record has. */
  recordType?: string;
  /** An Element's filter: the record's own fields, not its lines'. */
  headerOnly?: boolean;
}) {
  const typeFields = useRecordTypeFields(recordType === "*" ? undefined : recordType, headerOnly);
  const outputs = typeFields ?? EVERY_RECORD_FIELDS;
  const rows = parseFilters(value);
  const base =
    "w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
  const write = (next: FilterRow[]) => onChange?.(JSON.stringify(next));

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {help ? <span className="text-[11px] leading-snug text-muted-foreground/80">{help}</span> : null}
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No conditions. Every record of this type is included.</p>
      ) : (
        rows.map((row, index) => (
          <div key={`${row.field}-${index}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <select
              className={base}
              value={row.field}
              disabled={readOnly}
              aria-label="Filter field"
              onChange={(e) => {
                const next = rows.slice();
                next[index] = { ...row, field: e.target.value };
                write(next);
              }}
            >
              {sortByLabel(outputs, (out) => out.label).map((out) => (
                <option key={out.id} value={out.id}>
                  {out.label}
                </option>
              ))}
              {!outputs.some((out) => out.id === row.field) ? (
                <option value={row.field}>{row.field}</option>
              ) : null}
            </select>
            <select
              className={base}
              value={row.op}
              disabled={readOnly}
              aria-label="Filter comparison"
              onChange={(e) => {
                const next = rows.slice();
                next[index] = { ...row, op: e.target.value };
                write(next);
              }}
            >
              {FILTER_OPS.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.label}
                </option>
              ))}
            </select>
            <input
              className={base}
              value={row.value}
              readOnly={readOnly}
              aria-label="Filter value"
              onChange={(e) => {
                const next = rows.slice();
                next[index] = { ...row, value: e.target.value };
                write(next);
              }}
            />
            {readOnly ? null : (
              <button
                type="button"
                className="rounded-md border border-border px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => write(rows.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            )}
          </div>
        ))
      )}
      {readOnly ? null : (
        <button
          type="button"
          className="self-start rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          onClick={() =>
            write([...rows, { field: outputs[0]?.id ?? "name", op: "eq", value: "" }])
          }
        >
          Add condition
        </button>
      )}
    </div>
  );
}

/** A driver offers only the Selections it paints (Statistics: One; Organization board: Filter and All). */
export function pairingOptionOffered(key: string, entry: DriverCatalogEntry | undefined, option: string): boolean {
  if (key !== "selection_mode" || !entry) return true;
  return (entry.elementModes as string[]).includes(option);
}

const SELECTION_FOLLOWUPS = ["target_record_id", "filter_json"];

/**
 * A form field and the object it belongs to (1.0.49, OI-40). The rules below are an Element's
 * (`driver_pairing`). Until 1.0.48 they went by the field's name alone, so a field called
 * `target_record_type` or `filter_json` on any other record type was hidden in its form.
 */
type FormField = { key: string; object?: string };

export function isElementField(field: FormField): boolean {
  return field.object === "driver_pairing";
}

/** An Element's Selection Type: the form shows the fields that follow from it under it. */
export function isSelectionField(field: FormField): boolean {
  return isElementField(field) && field.key === "selection_mode";
}

export function isSelectionFollowup(field: FormField): boolean {
  return isElementField(field) && SELECTION_FOLLOWUPS.includes(field.key);
}

export function pairingFieldVisible(
  field: FormField,
  entry: DriverCatalogEntry | undefined,
  values?: Record<string, string>,
): boolean {
  if (!isElementField(field)) return true;
  const key = field.key;
  const mode = values?.selection_mode || "one";
  // Record type is owned by the Driver. The Element stamps it; staff do not pick it again.
  if (key === "target_record_type") return false;
  if (key === "selection_mode") return Boolean(entry?.elementModes?.length);
  if (key === "target_record_id") return mode === "one";
  if (key === "filter_json") return mode === "filter" && Boolean(entry?.elementModes?.includes("filter"));
  return true;
}

/** Required-field check for the Element form. Hidden fields are stamped, not typed. */
// 1.0.28: the rule lives in driver-pairings.ts, shared with the save pipeline's Required check.
export { pairingFieldRequired } from "@/lib/public/driver-pairings";

