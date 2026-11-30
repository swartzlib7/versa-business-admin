/**
 * D3: the stored catalog belongs to the Primary Org (one Org, not multi-tenant login); its row in
 * `catalog_overlay` has the Org's id.
 *
 * Until 0.7 the row had the id "site". 1.0.0 to 1.0.36 copied it to the Org's row the first time
 * it was read; every install on 1.0.17 or newer has its own row, so the copy is gone (1.0.37) and
 * the upgrade step `old-catalog-row` deletes the old row.
 */
import { primaryOrganization } from "@/lib/organizations/primary-org";

/** What the id resolves to while the install has no Primary Org yet. Nothing is stored under it. */
export const NO_ORG_OVERLAY_ID = "site";

export async function resolveCatalogOverlayId(): Promise<string> {
  try {
    const { adapter } = await import("@/lib/data/adapter");
    const orgs = adapter.listOrganizations ? await adapter.listOrganizations() : [];
    return primaryOrganization(orgs)?.id ?? NO_ORG_OVERLAY_ID;
  } catch {
    return NO_ORG_OVERLAY_ID;
  }
}

/** The step: the catalog row from before 1.0.0 goes once the Primary Org has its own. */
export async function deleteOldCatalogRow(): Promise<string | void> {
  const { getDb } = await import("@/lib/db/client");
  const { catalogOverlay } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  const db = getDb();
  const has = async (id: string) =>
    (await db.select({ id: catalogOverlay.id }).from(catalogOverlay).where(eq(catalogOverlay.id, id)).limit(1)).length > 0;
  if (!(await has(NO_ORG_OVERLAY_ID))) return;
  const orgId = await resolveCatalogOverlayId();
  // Never the only copy: the step fails and is tried again at the next start, when the Org's row is written.
  if (orgId === NO_ORG_OVERLAY_ID || !(await has(orgId))) throw new Error("the Primary Org's catalog is not stored yet");
  await db.delete(catalogOverlay).where(eq(catalogOverlay.id, NO_ORG_OVERLAY_ID));
  return 'the stored catalog row "site" from before 1.0.0 was deleted (the Primary Org has its own).';
}
