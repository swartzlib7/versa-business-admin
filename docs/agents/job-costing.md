# Job costing: estimate → invoice → vendor bill

Customer and vendor are **organizations** (`GET /api/organizations?org_type=customer|vendor`). The project is an `executive_project` record with `customer_org_id`. Estimates, invoices and bills are `treasury_transaction` records (parent `faculty` / `treasury`).

1. **Estimate** — `POST /api/records`: `data.document_kind = "estimate"`, `counterparty_organization_id` = customer, `project_id` = project; lines with `line_description`, `line_quantity`, `line_vendor_org_id`, `line_unit_cost` (vendor price incl. their tax and shipping) and optional `line_markup_pct`. VBA fills `line_unit_price`, `line_total`, `line_cost`, `subtotal`, `cost_total`, `margin`, `margin_pct`, `amount`. Send `line_unit_price` only to override the markup price.
2. **Convert** — `POST /api/records/<estimate id>/convert` → the new draft invoice (`converted_from_id` = estimate). The estimate becomes `converted`. Refused for integrated (External ID) records.
3. **Bill** — when the vendor charges: `POST /api/records` with `document_kind = "bill"`, `classification = "disbursement"`, `counterparty_organization_id` = vendor, `project_id`, `amount` = what they charged (tax included).
4. **Match** — `PATCH` the **invoice** with all its lines, setting `line_vendor_bill_id` = bill id on each line the bill covered. Send `line_actual_cost` only when the bill differs from the estimate for that line. VBA refuses an over-allocation (`OVER_ALLOCATED`) and keeps the bill's `allocated_total` / `allocated_remaining`.
5. **Review** — `GET /api/records/<project id>/linked` shows the project's estimates, invoices and bills with totals per kind, and its production runs with their total cost.
6. **What the project made** (1.0.46) — `GET /api/records/<project id>/money`:

```json
{ "data": { "in": "2770", "out": "60", "made": "112.5", "net": "2597.5",
            "counted": { "in": 1, "out": 1, "made": 1 },
            "sources": { "in": ["Transactions: invoice"], "out": ["Transactions: bill"], "made": ["Production Runs"] },
            "left_out": { "count": 1, "amount": "300", "records": [{ "id": "…", "name": "Filament bill", "type_label": "Transactions", "amount": "300", "named_by": "Stock Receipts: Receipt for bill …" }] } },
  "meta": { "shows_money": true } }
```

**Money on a project (1.0.46).** Nothing is stored; the figures are read from the records that name the project when you ask.

| Figure | Reads | To put a record in it |
|---|---|---|
| `in` | The project's invoices, `amount` | `project_id` on a transaction with `document_kind: "invoice"` |
| `out` | The project's bills, `amount` | `project_id` on a transaction with `document_kind: "bill"`. For boxes or postage also set `shipment_id` (label Cost of shipment) to the shipment it was for: the shipment's `/linked` then lists the bill |
| `made` | The project's production runs, `total_cost` | `project_id` on the `production_run` |
| `net` | `in` − `out` − `made` | |

- An estimate and a plain transaction (`document_kind: "transaction"`) count in nothing. An invoice or a bill counts from the day it is written, paid or not.
- **A bill goes into stock or into Out, never both.** A bill a Stock Receipt names (`vendor_bill_id`, set by `POST /api/records/<bill id>/receipt`) is left out of `out` whole and listed in `left_out`: its cost reaches the project as `made` when a run uses that stock. Enter materials for stock and postage for the job as two bills.
- A bill matched to an invoice line (`line_vendor_bill_id`) is counted once, as a bill. The invoice's own Margin is not added.
- `net` is the project's own result, not accounting profit: nothing counts that is not on a record naming the project.
- A record whose type does not show Money answers `200` with `data: null` and `meta.shows_money: false`.
- **Your own record types:** `PATCH /api/catalog/record-types/<c_type>` with `money: { amount_field, kind_field?, in?, out?, made? }` (each of `in`, `out`, `made` is a comma list of kind values, or `"*"` for every record; `400 INVALID_MONEY` says what is wrong; `null` clears) and `shows_money: true | false`. A record counts once on a record it names, whichever header lookup names it.

**Units on lines (1.0.32):** a Transaction line with a Product has `line_uom`, one of the product's units (empty = its stock unit); `line_quantity`, `line_unit_price` and `line_unit_cost` are per that unit. `line_stock_qty` is worked out. A unit the product doesn't have answers `400 UNIT_NOT_FOR_PRODUCT`.
