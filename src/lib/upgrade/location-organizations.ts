/**
 * Upgrade step location-organizations-1-0-51 (state_zone_erd.md statement 10).
 *
 * Until 1.0.50 a Location had one Organization field and a Primary address tick of its own; a
 * Location with no Organization chosen counted as the organization its record belongs to. From
 * 1.0.51 a Location is bridged to each organization that uses it (kind `location_organization`)
 * and the bridge says whether it is that organization's Primary address. This step makes one
 * bridge for every Location stored before, from those two fields. The fields are retired and
 * their stored values are left as they are until a release removes them.
 *
 * `bridgesToMake` is the rule (no I/O); `bridgeStoredLocations` reads and writes the database.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { organizations as organizationsTable, record as recordTable, recordRelations as relationsTable, recordType as recordTypeTable } from "@/lib/db/schema";
import { isTicked, LOCATION_ORGANIZATION } from "@/lib/relations/kinds";

export type StoredLocation = { id: string; org_id: string; data: Record<string, unknown> };
export type BridgeToMake = { location_id: string; organization_id: string; owner_org_id: string; primary: boolean };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * One bridge per Location: to the organization its Organization field names, else to the
 * organization its record belongs to. An organization that no longer exists gets none. A Location
 * already bridged to that organization is left alone. Primary address follows the Location's
 * tick; when two Locations of one organization both had it, the first keeps it.
 */
export function bridgesToMake(locations: StoredLocation[], organizationIds: Set<string>, bridged: Set<string>): BridgeToMake[] {
  const out: BridgeToMake[] = [];
  const hasPrimary = new Set<string>();
  for (const location of locations) {
    const named = text(location.data.organization_id);
    const organization = named && organizationIds.has(named) ? named : organizationIds.has(location.org_id) ? location.org_id : "";
    if (!organization || bridged.has(`${location.id}|${organization}`)) continue;
    const primary = isTicked(location.data.is_primary) && !hasPrimary.has(organization);
    if (primary) hasPrimary.add(organization);
    out.push({ location_id: location.id, organization_id: organization, owner_org_id: location.org_id, primary });
  }
  return out;
}

/** Make the bridges. Returns how many were made. */
export async function bridgeStoredLocations(): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ id: recordTable.id, orgId: recordTable.orgId, header: recordTable.header })
    .from(recordTable)
    .innerJoin(recordTypeTable, eq(recordTable.recordTypeId, recordTypeTable.id))
    .where(eq(recordTypeTable.apiName, "location"))
    .orderBy(recordTable.createdAt);
  if (!rows.length) return 0;
  const organizationIds = new Set((await db.select({ id: organizationsTable.id }).from(organizationsTable)).map((o) => o.id));
  const existing = await db
    .select({ source: relationsTable.sourceRecordId, target: relationsTable.targetOrganizationId, data: relationsTable.data })
    .from(relationsTable)
    .where(eq(relationsTable.relationKind, LOCATION_ORGANIZATION));
  const bridged = new Set(existing.map((b) => `${b.source}|${b.target ?? ""}`));
  // An organization that already has a Primary address (a bridge made before this step ran) keeps it.
  const withPrimary = new Set(existing.filter((b) => isTicked((b.data ?? {}).primary)).map((b) => b.target ?? ""));
  const todo = bridgesToMake(
    rows.map((r) => ({ id: r.id, org_id: r.orgId, data: (r.header ?? {}) as Record<string, unknown> })),
    organizationIds,
    bridged,
  );
  for (const bridge of todo) {
    await db.insert(relationsTable).values({
      orgId: bridge.owner_org_id,
      sourceRecordId: bridge.location_id,
      targetOrganizationId: bridge.organization_id,
      relationKind: LOCATION_ORGANIZATION,
      data: { primary: bridge.primary && !withPrimary.has(bridge.organization_id) },
    });
  }
  return todo.length;
}
