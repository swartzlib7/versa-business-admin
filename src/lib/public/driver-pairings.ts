/**
 * An Element (`driver_pairing`): which records one Rendering Driver shows. It holds the driver,
 * the selection (one record, a filter, or all), the record and the filter, and nothing about how
 * the records are displayed: that is the Cell's (1.0.38, state_page_builder.md "The three layers").
 * One Element per driver and selection.
 */

import { driverEntry, type ElementSelectionMode } from "@/lib/public/render-drivers";

export const RENDER_DRIVER_TYPE = "render_driver";
export const DRIVER_PAIRING_TYPE = "driver_pairing";
export const TYPE_LEVEL_TARGET_ID = "*";

export type DriverPairingFields = {
  driver_id: string;
  target_record_type: string;
  target_record_id: string;
  selection_mode: ElementSelectionMode;
  filter_json?: string;
};

export type ListedRecord = {
  id: string;
  name: string;
  status?: string;
  data?: Record<string, unknown>;
};

export function pairingFromRecord(row: ListedRecord): DriverPairingFields | null {
  const data = row.data ?? {};
  const driver_id = String(data.driver_id ?? "").trim();
  const target_record_id = String(data.target_record_id ?? "").trim();
  const target_record_type = String(data.target_record_type ?? "").trim();
  if (!driver_id || !target_record_type || !target_record_id) return null;
  const rawFilter = typeof data.filter_json === "string" ? data.filter_json : undefined;
  return {
    driver_id,
    target_record_type,
    target_record_id,
    selection_mode: inferSelectionMode(String(data.selection_mode ?? ""), target_record_id, rawFilter),
    filter_json: rawFilter,
  };
}

export function inferSelectionMode(
  stored: string,
  targetId: string,
  filterJson?: string,
): ElementSelectionMode {
  if (stored === "one" || stored === "filter" || stored === "all") return stored;
  const filter = (filterJson ?? "").trim();
  if (targetId === TYPE_LEVEL_TARGET_ID) {
    return filter && filter !== "[]" ? "filter" : "all";
  }
  return "one";
}

export function normalizeFilterIdentity(filterJson?: string): string {
  const raw = (filterJson ?? "").trim() || "[]";
  try {
    return JSON.stringify(JSON.parse(raw));
  } catch {
    return raw;
  }
}

export function pairingSelectionKey(
  driverId: string,
  mode: ElementSelectionMode,
  targetId: string,
  filterJson?: string,
): string {
  if (mode === "all") return `${driverId}\0all`;
  if (mode === "filter") return `${driverId}\0filter\0${normalizeFilterIdentity(filterJson)}`;
  return `${driverId}\0one\0${targetId}`;
}

export function findExistingPairing(
  pairings: ListedRecord[],
  targetType: string,
  targetId: string,
  driverId: string,
  selectionMode?: ElementSelectionMode,
  filterJson?: string,
): ListedRecord | undefined {
  const mode = selectionMode ?? inferSelectionMode("", targetId, filterJson);
  const want = pairingSelectionKey(driverId, mode, targetId, filterJson);
  return pairings.find((row) => {
    const fields = pairingFromRecord(row);
    if (!fields) return false;
    if (fields.driver_id !== driverId) return false;
    if (fields.target_record_type && targetType && fields.target_record_type !== targetType) {
      return false;
    }
    return pairingSelectionKey(fields.driver_id, fields.selection_mode, fields.target_record_id, fields.filter_json) === want;
  });
}

export function codeKeyFromDriverRecord(
  row: { data?: Record<string, unknown> } | null | undefined,
): string {
  return String(row?.data?.code_key ?? "").trim();
}

export function pairingTypeAllowed(codeKey: string, targetType: string): boolean {
  const entry = driverEntry(codeKey);
  if (!entry || !targetType) return true;
  if (entry.compatibleTypes.includes("*")) return true;
  return entry.compatibleTypes.includes(targetType);
}

export function pairingAllowsTypeLevel(codeKey: string): boolean {
  const entry = driverEntry(codeKey);
  return Boolean(entry?.elementModes.includes("all") || entry?.compatibleTypes.includes("*"));
}

/** What a save sets on an Element from its driver: the record type, and a selection the driver paints. */
export function stampPairingData(
  incoming: Record<string, string>,
  codeKey: string,
): Record<string, string> {
  const entry = driverEntry(codeKey);
  const next = { ...incoming };
  // The driver owns the record type. A driver for every type ("*") stamps that too: an Element
  // saved without it has no type and paints nothing.
  if (entry?.recordType) next.target_record_type = entry.recordType;
  const modes = entry?.elementModes ?? ["one"];
  let mode = inferSelectionMode(String(next.selection_mode ?? ""), String(next.target_record_id ?? ""), next.filter_json);
  if (!modes.includes(mode)) {
    mode = modes.includes("one") ? "one" : modes[0];
  }
  next.selection_mode = mode;
  if (mode === "all" || mode === "filter") {
    next.target_record_id = TYPE_LEVEL_TARGET_ID;
  } else if (String(next.target_record_id ?? "") === TYPE_LEVEL_TARGET_ID) {
    // Selection One needs its record: "every record" is not one. The Required check then asks for it.
    next.target_record_id = "";
  }
  if (mode !== "filter") next.filter_json = "[]";
  return next;
}

export function pairingPayload(args: {
  driverRecordId: string;
  codeKey: string;
  targetType: string;
  targetId: string;
  selectionMode?: ElementSelectionMode;
  filterJson?: string;
}): Record<string, string> {
  return stampPairingData(
    {
      driver_id: args.driverRecordId,
      target_record_type: args.targetType,
      target_record_id: args.targetId,
      selection_mode: args.selectionMode ?? "",
      filter_json: args.filterJson ?? "[]",
    },
    args.codeKey,
  );
}

/**
 * Which of an Element's fields must be filled (screen and save pipeline, 1.0.28): the Record only
 * for Selection One, the Filter only for Selection Filter; the record type never (the driver sets it).
 */
export function pairingFieldRequired(
  key: string,
  values?: Record<string, string>,
): boolean {
  if (key === "target_record_type") return false;
  const mode = values?.selection_mode || "one";
  if (key === "target_record_id") return mode === "one";
  if (key === "filter_json") return mode === "filter";
  return true;
}
