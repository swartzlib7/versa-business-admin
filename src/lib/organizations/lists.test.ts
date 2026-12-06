import test from "node:test";
import assert from "node:assert/strict";
import { cleanOrganizationListUse, inList, listsLabel, listsOf, listUsed, storedTicks, ticksToAdd, type OrganizationListUse } from "@/lib/organizations/lists";

test("1.0.53: an organization is in each list it is ticked for, any combination", () => {
  const both = { data: { is_customer: true, is_vendor: "true", is_partner: false } };
  assert.deepEqual(listsOf(both), ["customer", "vendor"]);
  assert.equal(listsLabel(both), "Customer, Vendor");
  assert.equal(inList(both, "partner"), false);
  assert.deepEqual(listsOf({ data: {} }), []);
  assert.deepEqual(listsOf(null), []);
});

test("1.0.53: ticks are stored true or false; the Primary Org is in no list", () => {
  assert.deepEqual(storedTicks({ is_vendor: "true", is_customer: "false", is_partner: "", phone: "1" }, false).data, { is_vendor: true, is_customer: false, is_partner: false, phone: "1" });
  assert.match(storedTicks({ is_vendor: "yes" }, false).problem ?? "", /Vendor \(is_vendor\) is a tick: send true or false/);
  assert.match(storedTicks({ is_customer: true }, true).problem ?? "", /Primary Org .* cannot be ticked Customer/);
  assert.equal(storedTicks({ is_customer: false }, true).problem, undefined);
});

test("1.0.53: a field says which list it uses the organization in: one list, or one by another field's value", () => {
  const counterparty: OrganizationListUse = { by_field: "document_kind", lists: { bill: "vendor", invoice: "customer" } };
  assert.equal(listUsed("customer", {}), "customer");
  assert.equal(listUsed(counterparty, { document_kind: "bill" }), "vendor");
  assert.equal(listUsed(counterparty, { document_kind: "transaction" }), null);
  assert.equal(listUsed(null, {}), null);
  assert.deepEqual(cleanOrganizationListUse({ by_field: " document_kind ", lists: { bill: "vendor", other: "owner" } }), { by_field: "document_kind", lists: { bill: "vendor" } });
  assert.equal(cleanOrganizationListUse("owner"), null);
  assert.equal(cleanOrganizationListUse({ by_field: "document_kind", lists: {} }), null);
});

test("1.0.53: a saved record ticks the list on each organization it uses that is not ticked yet, lines included", () => {
  const fields = [
    { api_name: "counterparty_organization_id", organization_list: { by_field: "document_kind", lists: { bill: "vendor", invoice: "customer" } } as OrganizationListUse },
    { api_name: "line_vendor_org_id", organization_list: "vendor" as OrganizationListUse },
    { api_name: "issuer_organization_id" },
  ];
  const orgs = new Map([
    ["a", { data: { is_vendor: true } }],
    ["b", { data: {} }],
    ["c", { data: { is_customer: true } }],
  ]);
  const invoice = ticksToAdd(fields, { document_kind: "invoice", counterparty_organization_id: "a", issuer_organization_id: "b" }, [{ line_vendor_org_id: "b" }, { line_vendor_org_id: "b" }, { line_vendor_org_id: "a" }], orgs);
  assert.deepEqual(invoice, [
    { organization_id: "a", list: "customer" },
    { organization_id: "b", list: "vendor" },
  ]);
  assert.deepEqual(ticksToAdd(fields, { document_kind: "invoice", counterparty_organization_id: "c" }, [], orgs), [], "ticked already: nothing to add");
  assert.deepEqual(ticksToAdd(fields, { document_kind: "transaction", counterparty_organization_id: "b" }, [], orgs), [], "a kind that uses no list adds none");
  assert.deepEqual(ticksToAdd(fields, { document_kind: "bill", counterparty_organization_id: "gone" }, [], orgs), [], "an organization that does not exist gets none");
});
