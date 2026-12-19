# Stock: set up, receive, make, count, move, ship, read (1.0.29 to 1.0.31)

Stock is kept per product per Location as a ledger: every change is a movement that is never changed or deleted, and on hand is their sum. Movements are written by VBA when a Stock Receipt is set to Received, a Production Run or a Stock Count to Done, a Stock Move to Moved or a Shipment to Shipped; you never write them directly. Staff steps: [User Manual §12](../ops/BUSINESS_ADMIN_USER_MANUAL.md).

Stock comes **in** (receipts; what a production run makes), is **corrected** (counts), goes **out** (shipments; a run's materials) and **moves** between Locations (Stock Moves).

## Set up

**Locations** (`location`): stock is kept where `holds_stock` is `"true"`. Every stock Location field offers only those (`400 LOOKUP_NOT_OFFERED` otherwise). A Location with stock on hand keeps it (`400 LOCATION_HAS_STOCK`) and can't be deleted.

**Products** (`production_product`). Stock is kept for `product_kind` `product` (or empty); services, subscriptions and expenses are refused on stock lines.

| Header field | Meaning |
|---|---|
| `is_sold`, `is_made`, `is_used` | Sold (default true), Made here, Used in production. Filters only; they don't stop a product from being stocked |
| `stock_unit` | A value of the `unit_of_measure` picklist (`each` default, `g`, `kg`, `m`, `spool` …). Can't change once the product has movements (`400 STOCK_UNIT_IN_USE`): add the new unit under Units instead |

Product lines are in four groups. Send each line with its `line_group`; one sent without is a variant.

| `line_group` | Fields | Rule |
|---|---|---|
| (none) | `variant_name`, `variant_price` | Variants are price options; they hold no stock. Each stocked size is its own product |
| `units` | `uom_unit` (picklist `unit_of_measure`), `uom_factor` (how many stock units one of it is) | Not the stock unit; each unit once; factor > 0 (`400 INVALID_STOCK_SETUP`) |
| `materials` (1.0.31) | `bom_product_id` (a product with `is_used` true), `bom_qty` (for ONE stock unit of this product), `bom_unit` (one of the material's units; empty = its stock unit), `bom_notes` | The Bill of Materials. Needs `is_made: "true"` on the product; each material once; quantity > 0 (`400 INVALID_STOCK_SETUP`). Never the product itself or a path back to it through other bills (`400 BOM_LOOP`). `bom_stock_qty` is worked out |
| `reorder` | `reorder_location_id` (a Location that holds stock), `reorder_level` (stock unit), `reorder_qty` (optional) | One line per Location. Below the level the product is `low` |

```json
POST /api/records
{ "type_api_name": "production_product", "parent_kind": "faculty", "parent_api_name": "production", "status": "active",
  "name": "TPU 95A Black filament", "data": { "stock_unit": "g", "is_used": "true", "is_sold": "false", "sku": "FIL-TPU95-BK" },
  "lines": [
    { "line_group": "units", "data": { "uom_unit": "spool", "uom_factor": "1000" } },
    { "line_group": "reorder", "data": { "reorder_location_id": "<location id>", "reorder_level": "2000" } } ] }
```

A save that sends `lines` replaces all of the record's lines, every group included: read the product first and send back the lines you keep.

## Units on a line

Receipt and count lines have a Unit (`line_unit`). It must be the product's stock unit or one of its Units; empty means the stock unit. VBA writes the quantity in the stock unit to `line_stock_qty` (read-only). A unit the product doesn't have answers `400 UNIT_NOT_FOR_PRODUCT` with the units it has.

## Receive stock

`production_stock_receipt`, parent `faculty` / `production`. Numbered `SR-0001` (`receipt_number`, never sent).

| Field | Meaning |
|---|---|
| `status` | `draft` (default) · `received`. Received posts the lines into stock |
| `received_date`, `location_id` (holds stock), `vendor_org_id`, `vendor_bill_id` (a bill), `notes` | |
| `total_cost` | Summary of the lines' cost. Don't send it |
| Lines: `line_product_id`, `line_qty`, `line_unit`, `line_unit_cost` | Unit cost is per the line's unit |
| `line_cost` (formula), `line_stock_qty` (read-only), `line_source_line_id` (the bill line) | Don't send them |

1. **From a vendor bill:** `POST /api/records/<bill id>/receipt` → `201`, a Draft receipt of the bill's lines that name a stocked product, quantity still not on another receipt of that bill, unit cost from the bill's unit price, Location the default stock Location. `400 NOT_A_BILL`; `409 NOTHING_TO_RECEIVE`.
2. **Or on its own:** `POST /api/records` with the lines.
3. **Receive:** `PATCH /api/records/<id>` with `data.status: "received"`. Being posted needs a Location that holds stock (`400 NO_STOCK_LOCATION`), at least one product line (`NOTHING_TO_POST`), and stocked products with quantities above 0 (`STOCK_LINE_INVALID`). You can also create it with `status: "received"` in one call.

A line without a unit cost comes in at the product's current average.

## Count stock (and enter opening stock)

`production_stock_count`, numbered `SC-0001`.

1. `POST /api/records` with `data: { name, location_id }` (status `counting`).
2. `POST /api/records/<count id>/fill-products` adds a line per product with stock or a reorder level at that Location (`meta.added`), with `line_on_hand` filled and `line_counted` empty.
3. `PATCH` the lines with `line_counted` (and `line_unit`), and for a product with no cost yet `line_unit_cost` (cost per stock unit). `line_on_hand` and `line_difference` are worked out on every save while counting. Don't send them.
4. `PATCH` with `data.status: "done"`: for each product, counted − on hand (read again at that moment) is written as a movement; a product counted with no difference gets a 0 movement, so the count stays on record.

## Make products: production runs (1.0.31)

`production_run`, numbered `PR-0001` (`run_number`). Header: `status` (`planned` default · `in_progress` · `done`), `product_id` (a product with `is_made` true), `quantity_made`, `unit` (one of the product's units; empty = its stock unit), `location_id` (holds stock), `project_id` (1.0.46, optional: the project the goods were made for; its Money counts the run's `total_cost` as Made, [job-costing.md](job-costing.md)), `started_date`, `finished_date`, `notes`. Worked out, don't send: `quantity_stock`, `materials_cost`, `extra_costs`, `total_cost`, `unit_cost`.

| Lines | Fields |
|---|---|
| Materials (no `line_group`) | `material_product_id`, `material_used_qty`, `material_unit`. Worked out: `material_planned_qty` (the bill's figure), `material_stock_qty`, `material_cost` |
| Extra Costs (`line_group: "costs"`) | `cost_description`, `cost_qty`, `cost_unit`, `cost_rate`; `cost_amount` = quantity × rate |

1. `POST /api/records` with the header and **no material lines**: VBA fills them from the product's Bill of Materials for the quantity made. Planned and Used are the bill's quantity × quantity made, in the bill's unit.
2. `PATCH` the lines with the real `material_used_qty` (send every line back, with its `id` and `line_group`), add lines for materials not on the bill, add extra costs. Changing `product_id`, `quantity_made` or `unit` re-fills: Planned follows the bill, and a Used that differs from its Planned is kept. `POST /api/records/<run id>/fill-materials` re-fills on demand (`409 NO_BILL_OF_MATERIALS`).
3. `PATCH` with `data.status: "done"` (and `finished_date`): each material goes out at its average cost (movement `run_out`), and the product comes in (`run_in`) at (materials + extra costs) ÷ `quantity_stock`. The cost fields then hold the posted figures. `400 NO_STOCK_LOCATION`; `400 STOCK_LINE_INVALID` (no product or quantity made, a material that is the product itself, a product not kept in stock).

One run per level: a run posts only its own materials and product. Parts that are short go below zero (flagged), never refused. A Done run keeps its lines and what it made (`400 STOCK_POSTED`); set `status` back to correct it. A product with no bill can still be run: add material lines yourself, or only extra costs.

**Units Produced:** a statistic with `source_record_type: "production_run"` and Date and Value left empty takes the runs' feed (`finished_date`, `quantity_stock`, `status` = `done`).

**Cost of one, and Used in:** `GET /api/stock/products/<id>` has `bom: { lines: [{ product, qty, unit, avg_cost, cost, has_cost, has_bom }], cost_per_one, complete }` (materials at today's averages; a made part counts at its own average) and `used_in: [{ product_id, product, qty, unit }]`.

## Move stock between Locations (1.0.30)

`production_stock_move`, numbered `SM-0001` (`move_number`). Header `status` (`draft` default · `moved`), `move_date`, `from_location_id`, `to_location_id` (both hold stock), `notes`. Lines `line_product_id`, `line_qty`, `line_unit`; `line_stock_qty` is worked out.

`PATCH` with `data.status: "moved"`: each line goes out of From (`move_out`) and into To (`move_in`) at the average cost, so the product's total and value don't change. `400 SAME_LOCATION` when From and To are the same; `400 NO_STOCK_LOCATION` or `LOOKUP_NOT_OFFERED` for a Location that doesn't hold stock. Back to `draft` reverses both.

## Stock out: shipments (1.0.30)

A Shipment set to `shipped` or `delivered` takes its stocked lines out of `ship_from_location_id` (movement kind `out`). Rules, the invoice Unit cost it fills, and correcting an invoice that has shipped: [shipments.md](shipments.md).

## Posted is posted

A Received receipt, a Done run, a Done count or a Moved move can't change its lines or Location (`400 STOCK_POSTED`) and can't be deleted (`409 STOCK_POSTED`). Re-saving it with the same lines (to change a note) is fine. To correct it, set the status back (`draft`, `counting`): VBA writes the opposite movements; change it and post again. Clone starts as a Draft. Two saves at once never post twice.

## Cost

Average cost per product over all Locations. In with a cost: (on hand × average + qty × cost) ÷ (on hand + qty); when on hand is 0 or below, the in cost. Out (shipments, moves, counts that remove stock): at the average, which doesn't change. A reversed receipt takes its value back out. Value = on hand × average.

## Read

| Call | Gives |
|---|---|
| `GET /api/stock` | Rows: `product_id`, `product`, `sku`, `location_id`, `location`, `qty`, `unit`, `reorder_level`, `reorder_qty`, `avg_cost`, `value`, `flags`; `meta.total_value`. Query `product`, `location`, `flag` (`below_zero`, `low`, `no_cost`, `check_cost`; commas = any), `kind` (`sold`, `made`, `used`), `format=csv` |
| `GET /api/stock/movements` | The ledger, newest first: `qty` (stock unit, signed), `unit_cost`, `value`, `kind` (`receipt`, `count`, `out`, `move_out`, `move_in`, `run_out`, `run_in`, `reversal`), `document`, `document_type`, `source_record_id`, `reverses_id`, `posted_at`. Query `product`, `location`, `source`, `from`, `to`, `limit` (≤ 1000), `offset` |
| `GET /api/stock/products/<id>` | Per Location, totals (`qty`, `avg_cost`, `value`, `has_cost`, `check_cost`), units, last 50 movements, `bom` and `used_in` (1.0.31). `?part=units`: just `stock_unit` and `units` |

A product with movements can't be deleted (`409 PRODUCT_HAS_STOCK`): archive it.

## A Custom Record type that moves stock (1.0.30)

A Header-and-lines Custom Record type can post stock like the built-in ones. After adding its fields (a Status field, a lookup to Locations on the header; a lookup to Products and a Number quantity on the lines):

```json
PATCH /api/catalog/record-types/<c_type>
{ "stock_posting": { "kind": "receipt", "status_field": "c_state", "post_values": ["in"],
    "location_field": "c_place", "product_field": "c_product", "qty_field": "c_qty_stock" } }
```

`kind`: `receipt` (in; `value_field` = the line's total cost, else it comes in at the average), `out` (`lenient: true` leaves lines without a stocked product alone), `move` (needs `to_location_field`), `count` (`unit_cost_field`, `on_hand_field`). `qty_field` is the quantity in the stock unit: give the lines a Unit field with `unit_of` and use its `stock_qty_field`. `400 INVALID_STOCK_POSTING` names what is wrong; `null` clears it. `line_groups` (more tables of lines) and `statistic_feed` are set the same way. Built-in types answer `400 SYSTEM_TYPE_PROPERTY`.

**One-click posting (1.0.32):** give the type a button with `actions: [{ "label": "Mark in", "set": { "field": "c_state", "value": "in" }, "when": [{ "field": "c_state", "value": "" }] }]` in the same `PATCH`. Staff press it on the open record; over the API it is `POST /api/records/<id>/action` with `{ "key": "mark-in" }`.
