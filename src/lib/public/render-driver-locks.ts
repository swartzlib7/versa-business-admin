/**
 * Rendering Driver fields that are owned by product code (the Code key and the Record type the
 * code paints; 1.0.38), plus the in-use check before a driver leaves Active.
 *
 * Code-owned keys are never staff-editable. PATCH restores them from the
 * stored record so a crafted request cannot retarget paint.
 */

import {
  pairingFromRecord,
  RENDER_DRIVER_TYPE,
  type ListedRecord,
} from "@/lib/public/driver-pairings";

export { RENDER_DRIVER_TYPE };

/** Header fields whose values are the code catalog, not staff data. */
export const DRIVER_CODE_OWNED_FIELDS = ["code_key", "compatible_record_type"] as const;

export function isDriverCodeOwnedField(
  objectApiName: string | undefined,
  apiName: string,
): boolean {
  if (objectApiName !== RENDER_DRIVER_TYPE) return false;
  return (DRIVER_CODE_OWNED_FIELDS as readonly string[]).includes(apiName);
}

export function preserveDriverHeaderData(
  current: Record<string, string>,
  incoming: Record<string, string>,
): Record<string, string> {
  const next = { ...incoming };
  for (const key of DRIVER_CODE_OWNED_FIELDS) {
    const stored = current[key];
    if (stored != null && stored !== "") next[key] = stored;
  }
  return next;
}

/** True when a save takes a driver out of Active: the Cells that place its Elements stop painting. */
export function driverLeavesActive(currentStatus: string, nextStatus: string): boolean {
  const from = (currentStatus || "active").trim() || "active";
  const to = (nextStatus || "active").trim() || "active";
  return from === "active" && to !== "active";
}

export function pairingsForDriver(rows: ListedRecord[], driverId: string): ListedRecord[] {
  return rows.filter((row) => pairingFromRecord(row)?.driver_id === driverId);
}

export function driverBreakConfirmBody(args: { pairingCount: number }): { title: string; description: string } {
  const n = args.pairingCount;
  return {
    title: "This driver is in use",
    description:
      "A driver that is not Active is not offered for new Elements, and the Cells that place its Elements paint nothing. " +
      (n === 1 ? "1 Element uses this driver." : `${n} Elements use this driver.`),
  };
}
