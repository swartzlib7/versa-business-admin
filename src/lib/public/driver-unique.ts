import { adapter } from "@/lib/data/adapter";
import { listInstances } from "@/lib/fixtures/record-instances";
import { RENDER_DRIVER_TYPE, type ListedRecord } from "@/lib/public/driver-pairings";

export async function listDriverRecords(): Promise<ListedRecord[]> {
  return adapter.listRecords
    ? await adapter.listRecords({ type_api_name: RENDER_DRIVER_TYPE })
    : listInstances({ type_api_name: RENDER_DRIVER_TYPE });
}

/** One Rendering Driver record per driver in the code: the record that already holds this Code key. */
export function conflictingDriver(rows: ListedRecord[], codeKey: string, excludeId?: string): ListedRecord | undefined {
  return rows.find((row) => {
    if (row.id === excludeId) return false;
    if ((row.status || "active") === "archived") return false;
    return String(row.data?.code_key ?? "").trim() === codeKey;
  });
}

export function driverConflictMessage(existing: ListedRecord): string {
  return `A Rendering Driver already exists for that Record type (${existing.name || existing.id}).`;
}
