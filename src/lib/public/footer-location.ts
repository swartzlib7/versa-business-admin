import { adapter } from "@/lib/data/adapter";
import { createInstance, listInstances, type RecordInstanceRelation } from "@/lib/fixtures/record-instances";
import { business } from "@/lib/fixtures/business";
import { primaryOrganization } from "@/lib/organizations/primary-org";
import { LOCATION_ORGANIZATION } from "@/lib/relations/kinds";
import { locationsOfOrganization, mainLocationOf } from "@/lib/relations/location-organizations";

const LOCATION_TYPE = "location";
/** Default Location created when the install has none. The footer reads the record. */
const DEFAULT_EXTERNAL_ID = "ba_site:footer-location";

type LocationRow = {
  id: string;
  org_id?: string;
  data?: Record<string, unknown>;
  relations?: RecordInstanceRelation[];
};

function text(data: Record<string, unknown> | undefined, key: string): string {
  const value = data?.[key];
  return typeof value === "string" ? value.trim() : "";
}

/** Street block for the footer. The Address field wins; otherwise the structured lines. */
export function locationAddress(data: Record<string, unknown> | undefined): string {
  const written = text(data, "address");
  if (written) return written;
  const cityLine = [text(data, "city"), text(data, "state"), text(data, "postal_code")]
    .filter(Boolean)
    .join(", ");
  return [text(data, "line_1"), text(data, "line_2"), cityLine, text(data, "country")]
    .filter(Boolean)
    .join(", ");
}

async function listLocations(): Promise<LocationRow[]> {
  const rows = adapter.listRecords
    ? await adapter.listRecords({ type_api_name: LOCATION_TYPE })
    : listInstances({ type_api_name: LOCATION_TYPE });
  return rows as LocationRow[];
}

async function primaryOrgId(): Promise<string> {
  const orgs = adapter.listOrganizations ? await adapter.listOrganizations() : [];
  return primaryOrganization(orgs)?.id ?? "";
}

/**
 * The Primary Org's Location for the footer: its Primary address, else the one that shipped,
 * else the first of its Locations. 1.0.51: its Locations are the ones bridged to it.
 */
export function pickFooterLocation(rows: LocationRow[], orgId: string): LocationRow | undefined {
  const mine = locationsOfOrganization(rows, orgId);
  return mainLocationOf(rows, orgId) ?? mine.find((row) => text(row.data, "external_id") === DEFAULT_EXTERNAL_ID) ?? mine[0];
}

const primaryBridge = (orgId: string) => ({ organization_id: orgId, relation_kind: LOCATION_ORGANIZATION, data: { primary: true } });

/**
 * Set-up of a new install: the Primary Org has a Location, its Primary address. Address and phone
 * start on that record. An install whose Primary Org already has a Location is left as it is
 * (1.0.51; until then this also ticked and linked Locations again at every start).
 */
export async function ensureFooterLocation(): Promise<void> {
  const orgId = await primaryOrgId();
  if (!orgId) return;
  const existing = await listLocations();
  if (locationsOfOrganization(existing, orgId).length) return;
  const shipped = existing.find((row) => text(row.data, "external_id") === DEFAULT_EXTERNAL_ID);
  if (shipped) {
    // The Location that shipped is given to the Primary Org; a record save replaces the whole list of bridges.
    const kept = (shipped.relations ?? []).map((r) => ({
      ...(r.target_record_id ? { record_id: r.target_record_id } : { organization_id: r.target_organization_id }),
      relation_kind: r.relation_kind,
      data: r.data,
    }));
    const relations = [...kept, primaryBridge(orgId)];
    const updated = adapter.updateRecord
      ? await adapter.updateRecord(shipped.id, { relations })
      : (await import("@/lib/fixtures/record-instances")).updateInstance(shipped.id, { relations });
    if (updated.ok === false) throw new Error(updated.message);
    return;
  }
  const input = {
    id: "loc-footer",
    type_api_name: LOCATION_TYPE,
    parent_kind: "environment" as const,
    parent_api_name: "locations",
    name: "Primary",
    status: "active",
    org_id: orgId,
    data: {
      name: "Primary",
      address: business.address,
      phone: business.contactPhone,
      email: business.contactEmail,
      status: "active",
      external_id: DEFAULT_EXTERNAL_ID,
    },
    relations: [primaryBridge(orgId)],
  };
  try {
    const created = adapter.createRecord
      ? await adapter.createRecord(input, { createdBy: "user-coa" })
      : createInstance(input);
    if (created.ok === false && !/already exists/i.test(created.message)) {
      throw new Error(created.message);
    }
  } catch (err) {
    const cause = err instanceof Error ? (err as Error & { cause?: unknown }).cause : undefined;
    const message = [err, cause]
      .map((item) => (item instanceof Error ? item.message : String(item ?? "")))
      .join(" ");
    if (!/duplicate key|already exists/i.test(message)) throw err;
  }
}

export async function footerContact(): Promise<{ email: string; phone: string; address: string }> {
  // 1.0.49 (OI-37): a public page only reads. The Location is made or linked at the start
  // (install-durable.ts), not looked for again on every page.
  const orgId = await primaryOrgId();
  const row = pickFooterLocation(await listLocations(), orgId);
  return {
    email: text(row?.data, "email"),
    phone: text(row?.data, "phone"),
    address: locationAddress(row?.data),
  };
}
