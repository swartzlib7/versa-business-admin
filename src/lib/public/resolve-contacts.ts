/**
 * A Contacts Cell: the placed Contact or Location record → its Organization.
 * Phone / email prefer the record, then the org. Address comes from the Location
 * (a Contact has none).
 */
import { adapter } from "@/lib/data";
import type { Organization } from "@/lib/data/types";
import {
  contactCardFromSeed,
  organizationIdOf,
  type PublicContactCard,
} from "@/lib/public/resolve-contact-card";

export type { PublicContactCard };
export { contactCardFromSeed };

async function orgFor(record: { data?: Record<string, unknown> } | undefined): Promise<Organization | null> {
  const id = organizationIdOf(record);
  if (!id || !adapter.getOrganization) return null;
  try {
    return await adapter.getOrganization(id);
  } catch {
    return null;
  }
}

/** PB-32: paint from the paired Contact or Location → Organization. */
export async function resolvePublicContactFromRecord(
  recordType: string,
  recordId: string,
): Promise<PublicContactCard | undefined> {
  if (!adapter.getRecord || !recordId) return undefined;
  const seed = await adapter.getRecord(recordId).catch(() => null);
  if (!seed) return undefined;
  const type = recordType === "location" || seed.type_api_name === "location" ? "location" : "contact";
  const typed = { ...seed, type_api_name: type };
  const org = await orgFor(typed);
  return contactCardFromSeed(typed, org);
}
