import test from "node:test";
import assert from "node:assert/strict";
import { bridgeCells, bridgeColumnsOf } from "@/lib/relations/list-columns";

test("1.0.51: the Locations list has an Organizations column from the bridges; 1.0.54: every kind gives its source type's list one", () => {
  assert.deepEqual(bridgeColumnsOf("location"), [{ key: "__bridge:location_organization", label: "Organizations", kind: "location_organization" }]);
  assert.deepEqual(bridgeColumnsOf("schedule").map((c) => c.label), ["Integrations", "Locations"]);
  assert.deepEqual(bridgeColumnsOf("event").map((c) => c.label), ["Schedules", "Organizations", "Locations"]);
  assert.deepEqual(bridgeColumnsOf("knowledge").map((c) => c.label), ["Locations", "Events", "Schedules"]);
  assert.deepEqual(bridgeColumnsOf("product"), []);
  assert.deepEqual(bridgeColumnsOf(""), []);
});

test("1.0.51: a Location's cell names the organizations it is bridged to, in the order added", () => {
  const location = {
    type_api_name: "location",
    relations: [
      { relation_kind: "location_organization", target_name: "Northwind" },
      { relation_kind: "schedule_location", target_name: "Not this kind" },
      { relation_kind: "location_organization", target_name: "Acme" },
    ],
  };
  assert.deepEqual(bridgeCells(location), { "__bridge:location_organization": "Northwind, Acme" });
  assert.deepEqual(bridgeCells({ type_api_name: "location" }), { "__bridge:location_organization": "" });
  assert.equal(bridgeCells({ type_api_name: "product", relations: [] }), undefined);
  assert.deepEqual(bridgeCells({ type_api_name: "event", relations: [{ relation_kind: "event_schedule", target_name: "Weekly" }, { relation_kind: "event_organization", target_name: "Acme" }] }), {
    "__bridge:event_schedule": "Weekly",
    "__bridge:event_organization": "Acme",
    "__bridge:event_location": "",
  });
});
