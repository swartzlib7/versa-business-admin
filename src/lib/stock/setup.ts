/**
 * Stock set-up on start (1.0.29, state_stock.md §3). Until some Location says whether it holds
 * stock, the Primary Org's primary-address Location (else its only one) is set to Holds stock, so
 * an install with one place can count and receive stock at once. Once any Location carries a Holds
 * stock value (ticked or not), this never runs again.
 */
import { adapter } from "@/lib/data/adapter";
import { primaryOrganization } from "@/lib/organizations/primary-org";
import { isPrimaryAddress } from "@/lib/records/location-primary";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

export async function ensureStockLocation(): Promise<string | null> {
  const g = globalThis as Record<string, unknown>;
  if (g.__vbaStockLocation__) return null;
  g.__vbaStockLocation__ = true;
  if (!adapter.listRecords || !adapter.updateRecord || !adapter.listOrganizations) return null;
  const locations = await adapter.listRecords({ type_api_name: "location" });
  if (locations.some((l) => text(l.data?.holds_stock) !== "")) return null;
  const own = primaryOrganization(await adapter.listOrganizations())?.id ?? "";
  if (!own) return null;
  const mine = locations.filter((l) => text(l.data?.organization_id) === own);
  const chosen = mine.find((l) => isPrimaryAddress(l.data?.is_primary)) ?? (mine.length === 1 ? mine[0] : undefined);
  if (!chosen) return null;
  const result = await adapter.updateRecord(chosen.id, { data: { ...(chosen.data ?? {}), holds_stock: "true" } });
  if (result.ok) console.log(`Stock: "${chosen.name}" holds stock (the Primary Org's main Location).`);
  return result.ok ? chosen.id : null;
}
