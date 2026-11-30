import assert from "node:assert/strict";
import test from "node:test";
import { totalsTypedShipped } from "./feed-upgrade";

test("totalsTypedShipped: only shipment-line statistics that total Shipped", () => {
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_value_field: "line_qty_shipped" }), true);
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_read_from: "lines", source_value_field: "line_qty_shipped" }), true);
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_value_field: "line_stock_qty" }), false);
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_read_from: "records", source_value_field: "line_qty_shipped" }), false);
  assert.equal(totalsTypedShipped({ source_record_type: "treasury_transaction", source_value_field: "line_qty_shipped" }), false);
  assert.equal(totalsTypedShipped({}), false);
});
