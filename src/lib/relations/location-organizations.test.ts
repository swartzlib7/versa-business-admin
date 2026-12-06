import assert from "node:assert/strict";
import { test } from "node:test";
import { locationsOfOrganization, mainLocationOf, organizationsOfLocation } from "@/lib/relations/location-organizations";

const bridge = (org: string, primary?: unknown, name = "") => ({ relation_kind: "location_organization", target_organization_id: org, target_name: name, data: primary === undefined ? {} : { primary } });
const shared = { id: "building", relations: [bridge("customer", true, "Customer Co"), bridge("vendor", false, "Vendor Co"), { relation_kind: "schedule_location", target_organization_id: undefined }] };
const depot = { id: "depot", relations: [bridge("vendor", true)] };
const yard = { id: "yard", relations: [bridge("us")] };
const nobody = { id: "nobody" };
const all = [shared, depot, yard, nobody];

test("1.0.51: one Location is used by each organization bridged to it", () => {
  assert.deepEqual(organizationsOfLocation(shared), [
    { organization_id: "customer", name: "Customer Co", primary: true },
    { organization_id: "vendor", name: "Vendor Co", primary: false },
  ]);
  assert.deepEqual(organizationsOfLocation(nobody), []);
  assert.deepEqual(locationsOfOrganization(all, "vendor").map((l) => l.id), ["building", "depot"]);
  assert.deepEqual(locationsOfOrganization(all, ""), [], "no organization named: none, not every Location");
});

test("1.0.51: an organization's main Location is its Primary address, else its only one", () => {
  assert.equal(mainLocationOf(all, "customer")?.id, "building");
  assert.equal(mainLocationOf(all, "vendor")?.id, "depot", "the shared building is the customer's primary, not the vendor's");
  assert.equal(mainLocationOf(all, "us")?.id, "yard", "one Location and no tick: that one");
  assert.equal(mainLocationOf([shared, { id: "other", relations: [bridge("vendor")] }], "vendor"), undefined, "two and no tick: none is the main one");
  assert.equal(mainLocationOf(all, "stranger"), undefined);
  assert.equal(mainLocationOf([{ id: "typed", relations: [bridge("x", "true")] }, { id: "second", relations: [bridge("x")] }], "x")?.id, "typed", 'a tick sent as "true" counts');
});
