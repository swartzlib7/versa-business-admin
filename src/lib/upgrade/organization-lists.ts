/**
 * Upgrade step organization-lists-1-0-53 (state_zone_erd.md statements 3 to 5, OI-26).
 *
 * Until 1.0.52 an organization had one Organization type (`org_type`: vendor, customer, partner,
 * branch or internal). From 1.0.53 an organization is in any of four lists by its ticks
 * (`is_branch`, `is_customer`, `is_partner`, `is_vendor` in its data). This step ticks each stored
 * organization for the list its type named. `org_type` is retired; its stored values are left as
 * they are until a release removes the column.
 *
 * The Primary Org's flag is not set here: the start needs it before any step runs (the stored
 * catalog is kept under the Primary Org), so migration 0036 sets it.
 *
 * `ticksToSet` is the rule (no I/O); `tickStoredOrganizations` reads and writes the database.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { organizations as organizationsTable } from "@/lib/db/schema";
import { isOrgList, orgListOf } from "@/lib/organizations/lists";

export type StoredOrganization = { id: string; org_type: string; data: Record<string, unknown> };

/** The tick to turn on per organization: the list its type named. One that has that tick stored already (on or off) is left alone. */
export function ticksToSet(orgs: StoredOrganization[]): Array<{ id: string; field: string }> {
  const out: Array<{ id: string; field: string }> = [];
  for (const org of orgs) {
    if (!isOrgList(org.org_type)) continue; // "internal": in no list
    const field = orgListOf(org.org_type).field;
    if (field in org.data) continue;
    out.push({ id: org.id, field });
  }
  return out;
}

/** Do it. Returns how many organizations were ticked, for the log. */
export async function tickStoredOrganizations(): Promise<number> {
  const db = getDb();
  const rows = await db.select().from(organizationsTable);
  const orgs: StoredOrganization[] = rows.map((r) => ({ id: r.id, org_type: r.orgType, data: (r.data ?? {}) as Record<string, unknown> }));
  const ticks = ticksToSet(orgs);
  for (const tick of ticks) {
    const current = orgs.find((o) => o.id === tick.id)?.data ?? {};
    await db.update(organizationsTable).set({ data: { ...current, [tick.field]: true } }).where(eq(organizationsTable.id, tick.id));
  }
  return ticks.length;
}
