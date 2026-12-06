import type { Organization } from "@/lib/data/types";

/**
 * The Primary Org owns default org_id relations and is the organization the Collaboration lists
 * are seen from. Exactly one organization carries the flag (`data.is_primary`). 1.0.53: the flag is
 * the only thing that says so. Until 1.0.52 an install with no flag fell back to its first
 * organization of type "internal"; migration 0036 flagged that one.
 */
export function isPrimaryOrganization(org: Organization): boolean {
  if (org.is_primary === true) return true;
  return org.data?.is_primary === true;
}

export function primaryOrganization(orgs: Organization[]): Organization | undefined {
  return orgs.find(isPrimaryOrganization);
}

export function assertCanDeleteOrg(org: Organization): void {
  if (isPrimaryOrganization(org)) {
    throw new Error("VALIDATION: the Primary Org cannot be deleted.");
  }
}

export function markPrimary(org: Organization): Organization {
  return {
    ...org,
    is_primary: true,
    data: { ...(org.data ?? {}), is_primary: true },
  };
}
