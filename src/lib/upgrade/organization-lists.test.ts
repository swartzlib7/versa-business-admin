import test from "node:test";
import assert from "node:assert/strict";
import { ticksToSet } from "@/lib/upgrade/organization-lists";

test("1.0.53 step: each organization is ticked for the list its type named; a tick stored already is left; internal is in no list", () => {
  const todo = ticksToSet([
    { id: "v", org_type: "vendor", data: {} },
    { id: "c", org_type: "customer", data: { phone: "1" } },
    { id: "p", org_type: "partner", data: {} },
    { id: "b", org_type: "branch", data: {} },
    { id: "own", org_type: "internal", data: {} },
    { id: "done", org_type: "vendor", data: { is_vendor: true } },
    { id: "unticked-since", org_type: "customer", data: { is_customer: false } },
  ]);
  assert.deepEqual(todo, [
    { id: "v", field: "is_vendor" },
    { id: "c", field: "is_customer" },
    { id: "p", field: "is_partner" },
    { id: "b", field: "is_branch" },
  ]);
});
