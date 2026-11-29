import assert from "node:assert/strict";
import test from "node:test";
import { totalsTypedShipped } from "./feed-upgrade";

test("totalsTypedShipped: only shipment-line statistics that total Shipped", () => {
  const same = (n: string) => n;
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_value_field: "line_qty_shipped" }, same), true);
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_read_from: "lines", source_value_field: "line_qty_shipped" }, same), true);
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_value_field: "line_stock_qty" }, same), false);
  assert.equal(totalsTypedShipped({ source_record_type: "production_shipment", source_read_from: "records", source_value_field: "line_qty_shipped" }, same), false);
  assert.equal(totalsTypedShipped({ source_record_type: "treasury_transaction", source_value_field: "line_qty_shipped" }, same), false);
  assert.equal(totalsTypedShipped({}, same), false);
});
