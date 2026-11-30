import assert from "node:assert/strict";
import test from "node:test";
(globalThis as Record<string, unknown>).__versaSampleDataHydrated__ = true;
const load = async () => ({ ...(await import("../fixtures/catalog")), ...(await import("./layout-storage")), ...(await import("./documents-objects")) });

test("every business type has Documents & Photos (Attachments); system types do not", async () => {
  const { DOCUMENTS_OBJECTS, listFieldDefinitions } = await load();
  for (const object of DOCUMENTS_OBJECTS) {
    const field = listFieldDefinitions(object).find((f) => f.api_name === "documents");
    assert.equal(field?.data_type, "attachments", object);
  }
  for (const object of ["vendor", "customer", "page", "render_driver", "vendor_credential", "vendor_integration", "vendor_exchange", "statistics"]) {
    assert.equal(listFieldDefinitions(object).some((f) => f.data_type === "attachments"), false, object);
  }
});
