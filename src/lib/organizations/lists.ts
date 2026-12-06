/**
 * The four lists an organization can be in (1.0.53, state_zone_erd.md statements 3 to 5).
 *
 * Every organization has four ticks: Branch, Customer, Partner, Vendor, in any combination. They
 * say what the organization is to the Primary Org, and Collaboration shows the organizations
 * sorted by them. One organization can be a customer and a vendor. Until 1.0.52 an organization
 * had one **Organization type**; that field is retired.
 *
 * A lookup field that uses an organization in one of the lists says so (`organization_list` on the
 * field): a Project's Customer, a stock receipt's Vendor, a bill's Counterparty. Saving a record
 * with it ticks that list on the organization ("the transaction defines the relationship").
 *
 * Pure: no database, no fetch. The ticks are fields of the organization (`data`).
 */

export type OrgList = "branch" | "customer" | "partner" | "vendor";

/** Alphabetical. `field` is the tick's API name on an organization; `plural` heads a pick list. */
export const ORG_LISTS: ReadonlyArray<{ key: OrgList; field: string; label: string; plural: string }> = [
  { key: "branch", field: "is_branch", label: "Branch", plural: "Branches" },
  { key: "customer", field: "is_customer", label: "Customer", plural: "Customers" },
  { key: "partner", field: "is_partner", label: "Partner", plural: "Partners" },
  { key: "vendor", field: "is_vendor", label: "Vendor", plural: "Vendors" },
];

export function isOrgList(value: unknown): value is OrgList {
  return ORG_LISTS.some((l) => l.key === value);
}

export function orgListOf(key: OrgList) {
  return ORG_LISTS.find((l) => l.key === key) as (typeof ORG_LISTS)[number];
}

/** The tick fields' API names. */
export const ORG_LIST_FIELDS: readonly string[] = ORG_LISTS.map((l) => l.field);

type WithData = { data?: Record<string, unknown> | null };

/** A tick is on when stored true (a form may send the text "true"). */
export function tickOn(value: unknown): boolean {
  return value === true || value === "true";
}

export function inList(org: WithData | null | undefined, list: OrgList): boolean {
  return tickOn(org?.data?.[orgListOf(list).field]);
}

/** The lists an organization is in, alphabetical. */
export function listsOf(org: WithData | null | undefined): OrgList[] {
  return ORG_LISTS.filter((l) => tickOn(org?.data?.[l.field])).map((l) => l.key);
}

/** "Customer, Vendor": what a pick list shows after an organization's name. Empty for none. */
export function listsLabel(org: WithData | null | undefined): string {
  return listsOf(org)
    .map((key) => orgListOf(key).label)
    .join(", ");
}

/**
 * Which list a lookup field uses the organization in: one list, or one chosen by another field of
 * the record (a transaction's Counterparty: a customer on an invoice, a vendor on a bill).
 */
export type OrganizationListUse = OrgList | { by_field: string; lists: Record<string, OrgList> };

/** The setting as stored, or null when it is not one. */
export function cleanOrganizationListUse(raw: unknown): OrganizationListUse | null {
  if (isOrgList(raw)) return raw;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const by = (raw as { by_field?: unknown }).by_field;
  const lists = (raw as { lists?: unknown }).lists;
  if (typeof by !== "string" || !by.trim() || !lists || typeof lists !== "object" || Array.isArray(lists)) return null;
  const out: Record<string, OrgList> = {};
  for (const [value, list] of Object.entries(lists as Record<string, unknown>)) {
    if (value && isOrgList(list)) out[value] = list;
  }
  return Object.keys(out).length ? { by_field: by.trim(), lists: out } : null;
}

/** The list a field uses the organization in for this record's values, or null for none. */
export function listUsed(use: OrganizationListUse | null | undefined, values: Record<string, unknown> | null | undefined): OrgList | null {
  if (!use) return null;
  if (typeof use === "string") return use;
  const value = values?.[use.by_field];
  return typeof value === "string" ? (use.lists[value] ?? null) : null;
}

/**
 * The ticks to turn on for a saved record: one per organization a field uses in a list it is not
 * ticked for. `fields` are the record type's lookup fields that say which list they use;
 * `organizations` the organizations the record names. Lines count too (`lines`: each line's values).
 */
export function ticksToAdd(
  fields: Array<{ api_name: string; organization_list?: OrganizationListUse | null }>,
  values: Record<string, unknown>,
  lines: Array<Record<string, unknown>>,
  organizations: Map<string, WithData>,
): Array<{ organization_id: string; list: OrgList }> {
  const out: Array<{ organization_id: string; list: OrgList }> = [];
  const seen = new Set<string>();
  const consider = (field: { api_name: string; organization_list?: OrganizationListUse | null }, row: Record<string, unknown>) => {
    // A line's field takes the choosing field from the line first, then from the record.
    const list = listUsed(field.organization_list, { ...values, ...row });
    const id = typeof row[field.api_name] === "string" ? (row[field.api_name] as string).trim() : "";
    if (!list || !id || seen.has(`${id}|${list}`)) return;
    seen.add(`${id}|${list}`);
    const org = organizations.get(id);
    if (org && !inList(org, list)) out.push({ organization_id: id, list });
  };
  for (const field of fields) {
    if (!field.organization_list) continue;
    consider(field, values);
    for (const line of lines) consider(field, line);
  }
  return out;
}

/**
 * An organization's data as it is stored: each tick sent is true or false (a form sends the texts
 * "true" and "false"). Anything else in a tick field is a problem, returned as `problem`.
 * The Primary Org is the organization the lists are seen from, so it is in none of them.
 */
export function storedTicks(data: Record<string, unknown> | null | undefined, isPrimary: boolean): { data: Record<string, unknown>; problem?: string } {
  const out: Record<string, unknown> = { ...(data ?? {}) };
  for (const list of ORG_LISTS) {
    if (!(list.field in out)) continue;
    const value = out[list.field];
    if (value === null || value === undefined || value === "") {
      out[list.field] = false;
      continue;
    }
    if (value !== true && value !== false && value !== "true" && value !== "false") {
      return { data: out, problem: `${list.label} (${list.field}) is a tick: send true or false.` };
    }
    out[list.field] = tickOn(value);
    if (isPrimary && out[list.field] === true) {
      return { data: out, problem: `The Primary Org is the organization the lists are seen from, so it cannot be ticked ${list.label}.` };
    }
  }
  return { data: out };
}
