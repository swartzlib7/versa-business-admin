import test from "node:test";
import assert from "node:assert/strict";
import { bridgesToMake } from "@/lib/upgrade/location-organizations";

const orgs = new Set(["own", "cust", "vend"]);

test("1.0.51 step: each stored Location gets one bridge, to its Organization or else its record's organization", () => {
  const made = bridgesToMake(
    [
      { id: "l1", org_id: "own", data: { organization_id: "cust", is_primary: "true" } },
      { id: "l2", org_id: "own", data: {} },
      { id: "l3", org_id: "own", data: { organization_id: "  ", is_primary: true } },
      { id: "l4", org_id: "own", data: { organization_id: "gone" } },
      { id: "l5", org_id: "nowhere", data: { organization_id: "gone" } },
    ],
    orgs,
    new Set(),
  );
  assert.deepEqual(made, [
    { location_id: "l1", organization_id: "cust", owner_org_id: "own", primary: true },
    { location_id: "l2", organization_id: "own", owner_org_id: "own", primary: false },
    { location_id: "l3", organization_id: "own", owner_org_id: "own", primary: true },
    // An Organization that no longer exists: the record's own organization.
    { location_id: "l4", organization_id: "own", owner_org_id: "own", primary: false },
    // Neither exists: no bridge.
  ]);
});

test("1.0.51 step: one Primary address per organization, and a Location already bridged is left alone", () => {
  const made = bridgesToMake(
    [
      { id: "a", org_id: "own", data: { organization_id: "vend", is_primary: "yes" } },
      { id: "b", org_id: "own", data: { organization_id: "vend", is_primary: "1" } },
      { id: "c", org_id: "own", data: { organization_id: "cust", is_primary: "false" } },
      { id: "d", org_id: "own", data: { organization_id: "cust" } },
    ],
    orgs,
    new Set(["d|cust"]),
  );
  assert.deepEqual(made, [
    { location_id: "a", organization_id: "vend", owner_org_id: "own", primary: true },
    { location_id: "b", organization_id: "vend", owner_org_id: "own", primary: false },
    { location_id: "c", organization_id: "cust", owner_org_id: "own", primary: false },
  ]);
});
