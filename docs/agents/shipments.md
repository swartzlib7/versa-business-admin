# Shipments: invoice → shipment → delivered (1.0.26, stock 1.0.30)

A shipment is a `production_shipment` record (parent `faculty` / `production`), header and lines. Read its fields with `GET /api/catalog/record-types/production_shipment`.

| Header field | What it holds |
|---|---|
| `shipment_number` | Given by VBA on create: `SH-0001`, `SH-0002` … (Number automatically), taken in the insert itself, so parallel creates never share one. Don't send it: a create that sends one, or an update that changes it, answers `400 NUMBER_IS_AUTOMATIC`. Resending the stored value, or leaving it out of an update, is fine |
| `status` | `draft` (the default) · `packed` · `shipped` · `delivered` |
| `customer_org_id` | The customer organization |
| `ship_to_location_id` | A Location joined to the Customer (a `location_organization` bridge, 1.0.51; see capabilities.md, Locations); anything else answers `400 LOOKUP_NOT_OFFERED` |
| `ship_from_location_id` | The Location it leaves from. From 1.0.30 the stock goes out of it, so it must hold stock (`holds_stock`) when the shipment has stocked products |
| `source_invoice_id` | The invoice (`treasury_transaction` with `document_kind = invoice`) |
| `project_id`, `ship_date`, `delivered_date`, `carrier`, `tracking_number`, `box_count`, `received_by`, `packing_notes`, `notes`, `documents` | As named. `documents` is Documents & Photos ([attachments.md](attachments.md)) |
| `units_shipped` | Summary of the lines' `line_stock_qty`: Shipped in the product's stock unit (1.0.33); a line with none counts its `line_qty_shipped`. Don't send it |

| Line field | What it holds |
|---|---|
| `line_product_id`, `line_sku`, `line_description`, `line_box` | The product, its SKU or variant as text, and which box it is in |
| `line_uom` (1.0.32) | The unit of Ordered, Shipped before and Shipped: one of the product's units (empty = its stock unit; `400 UNIT_NOT_FOR_PRODUCT`). Create shipment copies the invoice line's `line_uom`. `line_stock_qty` (worked out) is Shipped in the stock unit, which is what leaves stock. The free-text `line_unit` is retired: a new value answers `400 RETIRED_FIELD` (1.0.36); a line that already holds one keeps it |
| `line_qty_ordered` | The invoice line's quantity |
| `line_qty_previous` | Shipped before: worked out on every save from this invoice's earlier shipments. Don't send it |
| `line_qty_shipped` | What this shipment sends |
| `line_qty_backordered` | Formula: Ordered − Shipped before − Shipped, never below 0. Don't send it |
| `line_source_line_id` | The invoice line this line fills (set by Create shipment) |

1. **Create from the invoice** — `POST /api/records/<invoice id>/shipment` → `201` with the new Draft shipment: one line per invoice line with a Product (or every line with a quantity, when none has one) that is still owed, Shipped = what is owed, Customer = the invoice's Counterparty, Ship to = the customer's Primary address Location, Ship from = your own. Answers `400 NOT_AN_INVOICE` for anything but an invoice and `409 NOTHING_TO_SHIP` when every line is already on a shipment. Invoices with an External ID (Wave) can be shipped.
2. **Ship part** — `PATCH /api/records/<shipment id>` with all its lines, lowering `line_qty_shipped` where the boxes hold less and setting `line_box`. Keep each line's `id` and `line_source_line_id`. Backordered follows. The next `POST …/shipment` on the invoice offers only what is left.
3. **Ship** — `PATCH` with `status: "shipped"` (beside `data`, and `data.status` the same), `ship_date`, `carrier`, `tracking_number`, `box_count`. Attach the carrier's receipt: `POST /api/records/<shipment id>/files`.
4. **Delivered** — `status: "delivered"`, `delivered_date`, `received_by`.
5. **Review** — `GET /api/records/<invoice id>/linked` lists the invoice's shipments.
6. **What it cost to send** (1.0.46) — enter the carrier's or the box supplier's charge as a bill (`document_kind: "bill"`) with `shipment_id` = the shipment and `project_id` = the project. `GET /api/records/<shipment id>/linked` lists the shipment's bills with their total; the project counts them as Out ([job-costing.md](job-costing.md)). A shipment has no cost field of its own: several bills can name one shipment.

Shipped before counts every earlier shipment of the invoice, whatever its status, so a Draft already holds its quantities. Delete a shipment that will not go, rather than leaving it in Draft.

**Units Shipped statistic:** create or update the statistic with `source_record_type: "production_shipment"` and leave `source_date_field` and `source_value_field` empty: the save fills the ready feed (`lines`, `ship_date`, `line_stock_qty`, only `status` = `shipped, delivered`). Since 1.0.33 it counts the product's stock unit: "1 box" of 10 counts 10; a line with no stock-unit quantity (no product, or saved before 1.0.32) counts `line_qty_shipped`. See [statistics.md](statistics.md).

## Shipping takes stock out (1.0.30)

`status` `shipped` or `delivered` takes each line's Shipped quantity of a stocked product (`product_kind` `product` or empty) out of `ship_from_location_id`, at the product's average cost. The quantity that leaves is `line_stock_qty`: `line_qty_shipped` in the line's unit `line_uom`, converted to the product's stock unit (1.0.32). Stock detail: [stock.md](stock.md).

- Lines with a service, with no product, or with no quantity move nothing. A shipment with no stocked line needs no stock Location.
- `400 NO_STOCK_LOCATION`: it has stocked lines and Ship from is empty or doesn't hold stock. Stock may go below zero: shipping is never refused for lack of stock.
- Back to `draft` or `packed` returns the stock (reversal movements). Shipped ↔ Delivered posts nothing more.
- While it has stock out, a line's `line_product_id` and `line_qty_shipped` can't change and lines can't be added or removed (`400 STOCK_POSTED`), and the shipment can't be deleted (`409 STOCK_POSTED`). Set `status` back to `draft` first. Box, description, tracking and dates still save.
- The invoice line a shipment line fills (`line_source_line_id`) gets `line_unit_cost` = the cost it went out at, per the line's unit (the cost of a box for a line in boxes, 1.0.32), when that field is empty. A cost already there is never changed, and reversing the shipment doesn't clear it.
- Shipments Shipped or Delivered before the upgrade to 1.0.30 never post; `GET /api/records/<id>/notices` answers `SHIPPED_BEFORE_STOCK` for them.

## Invoice what you ship; Information only lines (1.0.30)

Put on the invoice what the customer receives. An assembled product is one invoice line of that product; its parts are used up by production, not by the shipment. To list the parts on the invoice anyway, add them as lines at price 0 with `line_info_only: "true"`: they print, and Create shipment never ships them.

## Correcting an invoice that has shipments (1.0.30)

`PATCH` of an invoice that drops a line a Shipped or Delivered shipment was made from answers `400 LINE_ON_SHIPMENT` naming the shipment (invoices with an External ID are not checked). Do this:

1. `PATCH` the shipment with `status: "draft"` (returns its stock).
2. `PATCH` the invoice with the corrected lines.
3. `POST /api/records/<shipment id>/lines-from-invoice`: its lines are replaced with what the invoice still owes (other shipments of the invoice counted). `409 SHIPMENT_SHIPPED` when it is not a Draft or Packed; `400 NO_INVOICE`; `409 NOTHING_TO_SHIP`.
4. `PATCH` the lines (`line_qty_shipped`, `line_box`), then `status: "shipped"`.

`GET /api/records/<shipment id>/notices` tells you when a shipment no longer matches its invoice: `[{ code: "INVOICE_CHANGED", level: "warning", message, steps: [...] }]`. An empty list means it matches. Check it before shipping a shipment made earlier.

An invoice with shipments can't be deleted (`409 INVOICE_HAS_SHIPMENTS`, 1.0.32): delete its shipments first.
