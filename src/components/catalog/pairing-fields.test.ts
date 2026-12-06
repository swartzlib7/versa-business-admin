import assert from "node:assert/strict";
import { test } from "node:test";
import { isElementField, isSelectionField, isSelectionFollowup, pairingFieldVisible } from "@/components/catalog/pairing-fields";

test("1.0.49 (OI-40): an Element's form rules apply to an Element's fields only", () => {
  const field = (key: string, object?: string) => ({ key, object }) as Parameters<typeof pairingFieldVisible>[0];
  assert.equal(isElementField(field("target_record_type", "driver_pairing")), true);
  assert.equal(pairingFieldVisible(field("target_record_type", "driver_pairing"), undefined), false, "an Element's Record type is the Driver's: not shown");
  assert.equal(isSelectionField(field("selection_mode", "driver_pairing")), true);
  assert.equal(isSelectionFollowup(field("target_record_id", "driver_pairing")), true);
  // A Print Template has a field of the same developer name: it is the template's own and stays.
  assert.equal(isElementField(field("target_record_type", "print_template")), false);
  assert.equal(pairingFieldVisible(field("target_record_type", "print_template"), undefined), true);
  assert.equal(pairingFieldVisible(field("filter_json", "c_other"), undefined, { selection_mode: "one" }), true);
  assert.equal(isSelectionField(field("selection_mode", "c_other")), false);
  assert.equal(isSelectionFollowup(field("target_record_id")), false);
});
