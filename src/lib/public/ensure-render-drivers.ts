import { adapter } from "@/lib/data/adapter";
import { createInstance, listInstances } from "@/lib/fixtures/record-instances";
import { RENDER_DRIVER_TYPE } from "@/lib/public/driver-pairings";
import {
  DRIVER_RENDER_CATALOG,
  PAIRABLE_DRIVER_IDS,
  type DriverCatalogEntry,
} from "@/lib/public/render-drivers";

function headerData(row: DriverCatalogEntry) {
  return {
    name: row.label,
    code_key: row.id,
    bind_shape: row.bindShape,
    compatible_record_type: row.recordType,
    description: row.description ?? "",
    created_by: "user-coa",
    last_modified_by: "user-coa",
  };
}

function asData(data: Record<string, unknown> | undefined): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value == null) continue;
    next[key] = typeof value === "string" ? value : String(value);
  }
  return next;
}

async function listByType(type: string) {
  return adapter.listRecords
    ? await adapter.listRecords({ type_api_name: type })
    : listInstances({ type_api_name: type });
}

/**
 * One Rendering Driver record per released driver: a missing one is made (a new install, or a
 * release that adds a driver). Until 1.0.36 this also moved Elements and Cells off driver names
 * from before 1.0.3 and deleted the old driver records, at every start; every install on 1.0.17
 * or newer has had that done, so it is gone (1.0.37, state_upgradability.md §11.8).
 */
export async function ensureRenderDriverRecords(): Promise<void> {
  const existing = await listByType(RENDER_DRIVER_TYPE);
  const byKey = new Map(
    existing.map((row) => [String(row.data?.code_key ?? "").trim(), row] as const).filter(([key]) => key),
  );

  for (const id of PAIRABLE_DRIVER_IDS) {
    const row = DRIVER_RENDER_CATALOG[id];
    const seedId = `rd-${id}`;
    const have = byKey.get(row.id) ?? existing.find((r) => r.id === seedId);
    if (!have) {
      const input = {
        id: seedId,
        type_api_name: RENDER_DRIVER_TYPE,
        parent_kind: "environment" as const,
        parent_api_name: "custom",
        name: row.label,
        status: "active",
        data: headerData(row),
      };
      try {
        if (adapter.createRecord) await adapter.createRecord(input, { createdBy: "user-coa" });
        else createInstance(input);
      } catch (err) {
        const cause = err instanceof Error ? (err as Error & { cause?: unknown }).cause : undefined;
        const message = [err, cause]
          .map((e) => (e instanceof Error ? e.message : String(e ?? "")))
          .join(" ");
        if (!/duplicate key|already exists/i.test(message)) throw err;
      }
    }
  }

  // Keep what the code owns current on the shipped drivers (a release may change a driver's Shape).
  const refreshed = await listByType(RENDER_DRIVER_TYPE);
  for (const row of refreshed) {
    const wanted = DRIVER_RENDER_CATALOG[String(row.data?.code_key ?? "").trim()];
    if (!wanted || !adapter.updateRecord) continue;
    const data = asData(row.data as Record<string, unknown> | undefined);
    let changed = data.bind_shape !== wanted.bindShape;
    data.bind_shape = wanted.bindShape;
    if (!String(data.compatible_record_type ?? "").trim()) {
      data.compatible_record_type = wanted.recordType;
      changed = true;
    }
    if (changed) await adapter.updateRecord(row.id, { data });
  }
}
