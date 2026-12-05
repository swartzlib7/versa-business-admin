/**
 * D3: the stored catalog belongs to the Primary Org (one Org, not multi-tenant login); its row in
 * `catalog_overlay` has the Org's id.
 *
 * Until 0.7 the row had the id "site"; every install has had the Org's own row since 1.0.17, and
 * the old row was deleted by an upgrade step of 1.0.37 (gone with the oldest version 1.0.43).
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
