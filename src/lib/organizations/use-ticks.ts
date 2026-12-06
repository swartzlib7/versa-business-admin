/**
 * "The transaction defines the relationship" (1.0.53, state_zone_erd.md statement 5). Server only.
 *
 * A lookup field that uses an organization in one of the four Collaboration lists says so
 * (`organization_list` on the field). After a record is saved, each organization it uses in a list
 * it is not ticked for gets that tick: invoice an organization and it is in the Customer list.
 * The Primary Org is the organization the lists are seen from and is never ticked.
 */
import { adapter } from "@/lib/data/adapter";
import { listFieldDefinitions } from "@/lib/fixtures/catalog";
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import { getRecordType } from "@/lib/fixtures/record-types";
import { orgListOf, ticksToAdd } from "@/lib/organizations/lists";
import { isPrimaryOrganization } from "@/lib/organizations/primary-org";

/** Tick the lists this record uses organizations in. Returns how many ticks were turned on. */
export async function tickListsUsedBy(saved: RecordInstance): Promise<number> {
  const type = getRecordType(saved.type_api_name);
  const fields = listFieldDefinitions(type?.object_api_name || saved.type_api_name).filter((f) => f.organization_list && f.active !== false);
  if (!fields.length || !adapter.listOrganizations || !adapter.updateOrganization) return 0;
  const values = (saved.data ?? {}) as Record<string, unknown>;
  const lines = (saved.lines ?? []).map((line) => (line.data ?? {}) as Record<string, unknown>);
  // Only read the organizations when the record names one in such a field.
  const names = (row: Record<string, unknown>) => fields.some((f) => typeof row[f.api_name] === "string" && (row[f.api_name] as string).trim());
  if (!names(values) && !lines.some(names)) return 0;
  const organizations = new Map((await adapter.listOrganizations()).filter((o) => !isPrimaryOrganization(o)).map((o) => [o.id, o]));
  const todo = ticksToAdd(fields, values, lines, organizations);
  for (const tick of todo) {
    await adapter.updateOrganization(tick.organization_id, { data: { [orgListOf(tick.list).field]: true } });
  }
  return todo.length;
}
