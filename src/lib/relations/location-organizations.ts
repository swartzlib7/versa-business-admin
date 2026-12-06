/**
 * A Location and the organizations that use it (1.0.51, state_zone_erd.md statement 10).
 *
 * One Location is bridged to each organization that uses it (`location_organization`); the bridge
 * says whether it is that organization's Primary address. Until 1.0.50 a Location had one
 * Organization field and a Primary address tick of its own.
 *
 * Every reader works from Location records as the store returns them: a record carries its
 * bridges in `relations`. No I/O here.
 */
import { isTicked, LOCATION_ORGANIZATION } from "@/lib/relations/kinds";

type Relation = { relation_kind: string; target_organization_id?: string; target_name?: string; data?: Record<string, unknown> };
export type LocationLike = { id: string; relations?: Relation[] };

/** The organizations a Location is used by, in the order they were added. */
export function organizationsOfLocation(location: LocationLike): Array<{ organization_id: string; name: string; primary: boolean }> {
  return (location.relations ?? [])
    .filter((r) => r.relation_kind === LOCATION_ORGANIZATION && r.target_organization_id)
    .map((r) => ({ organization_id: r.target_organization_id as string, name: r.target_name ?? "", primary: isTicked(r.data?.primary) }));
}

/** The Locations an organization uses. */
export function locationsOfOrganization<L extends LocationLike>(locations: L[], organizationId: string): L[] {
  if (!organizationId) return [];
  return locations.filter((l) => organizationsOfLocation(l).some((o) => o.organization_id === organizationId));
}

/** An organization's main Location: its Primary address, else its only Location. */
export function mainLocationOf<L extends LocationLike>(locations: L[], organizationId: string): L | undefined {
  const mine = locationsOfOrganization(locations, organizationId);
  return mine.find((l) => organizationsOfLocation(l).some((o) => o.organization_id === organizationId && o.primary)) ?? (mine.length === 1 ? mine[0] : undefined);
}
