# Paying people, and totals on a list (1.0.47)

For someone paid for their work who sends no invoice: the payee is an **organization**, the payment is a **bill**, the paper is the **Payment Voucher**, and the year's figures come from **totals on the Transactions list**. Nothing here is payroll: VBA holds no tax rule and files nothing.

## 1. The payee

`POST /api/organizations` (or `PATCH /api/organizations/<id>`), fields in `data`:

| Field | Type | Values |
|---|---|---|
| `payee_kind` | pick list | `contractor`, `contractor_abroad`, `employee`, `family_employee` (the install can change the list: `GET /api/catalog/value-sets/payee_kind`) |
| `tax_form` | text | The form's name, as typed |
| `tax_form_status` | pick list | `missing`, `not_needed`, `on_file` |
| `pay_rate`, `pay_rate_per` | currency, pick list | The agreed rate; per `day`, `hour` or `job`. A note: a bill's lines hold what was paid |
| `paid_by` | pick list | `bank_transfer`, `cash`, `check`, `transfer_service` |
| `withhold_pct` | number | The share withheld from each payment. Empty: nothing is withheld |

```json
{ "name": "A. Maker", "is_person": true,
  "data": { "is_vendor": true, "payee_kind": "contractor_abroad", "tax_form": "W-8BEN", "tax_form_status": "on_file",
            "pay_rate": "12", "pay_rate_per": "hour", "paid_by": "transfer_service" } }
```

The signed form goes in the organization's Documents & Photos ([attachments.md](attachments.md)).

## 2. The payment: a bill

`POST /api/records`, type `treasury_transaction` (parent `faculty` / `treasury`):

```json
{ "type_api_name": "treasury_transaction", "parent_kind": "faculty", "parent_api_name": "treasury",
  "status": "active", "name": "A. Maker, March",
  "data": { "name": "A. Maker, March", "document_kind": "bill", "counterparty_organization_id": "<payee id>",
            "project_id": "<project id, when the work was for one>",
            "transaction_date": "2026-03-31", "period_from": "2026-03-01", "period_to": "2026-03-31" },
  "lines": [ { "data": { "line_description": "Assembly", "line_quantity": "10", "line_uom": "h", "line_unit_price": "12" } },
             { "data": { "line_description": "Packing", "line_quantity": "2", "line_uom": "day", "line_unit_price": "80" } } ] }
```

- A line needs no product. `line_uom` takes any unit of the list (`h`, `day`, `each`, …). VBA fills `line_total` and the bill's `amount` (280).
- With a `project_id` the bill counts in the project's Out ([job-costing.md](job-costing.md)).
- **When it is paid:** `PATCH /api/records/<id>` with `data: { "paid_date": "2026-04-02", "payment_reference": "<the bank's or transfer service's number>", "status": "paid" }`.

## 3. Withholding

When the payee has a `withhold_pct`, VBA fills three fields of a bill when it is saved. Send none of them unless you mean to override.

| Field | Filled with | To override |
|---|---|---|
| `withhold_pct` | The payee's `withhold_pct`, on a new bill, when a Counterparty is picked, or when the field is cleared | Send another number, or `"0"` for none on this bill |
| `withheld` | `amount × withhold_pct ÷ 100`, to the cent | Send an amount: it stays. Send `""`: it follows the percentage again |
| `paid_out` | `amount − withheld` (read-only) | |

- A bill keeps the percentage it was written with when the payee's changes later.
- A bill that exists and has no percentage does not pick one up when it is saved again; send `withhold_pct` on that bill if it should have one.
- An invoice, an estimate or a plain transaction takes no percentage: the rule is for `document_kind: "bill"`.
- With no percentage the three fields stay empty.

## 4. The voucher

`GET /api/records/<bill id>/print` answers the **Payment Voucher** PDF (the template whose Use when is Document kind = bill); `POST /api/records/<bill id>/print` keeps it in the bill's Documents & Photos. It prints the payee, the project, the period, paid date and payment reference, the lines (Work, Qty, Unit, Rate, Amount), Total, and Withheld and Paid out when something was withheld. See [printing.md](printing.md).

## 5. Totals on a list

`GET /api/records/totals` groups the records of one type by a header field and adds up number fields per group.

| Parameter | Meaning |
|---|---|
| `type` | The record type, e.g. `treasury_transaction` |
| `group_by` | A header field: pick list, lookup, text, tick or date. Leave it out to be told what can be chosen (`data: null`, `meta.choices`) |
| `per` | For a date group: `year`, `month` (default) or `day` |
| `total` | Up to six number, currency, summary or formula fields, comma-separated. None: a count only |
| `where` | `field:value`, repeatable (up to eight); **all** must hold. Pick list: its value. Lookup: the record's id. Tick: `true` or `false`. Date: `2026`, `2026-03`, `2026-03-15` or `2026-01-01..2026-03-31`. `field:` alone: the field is empty |
| `show` | When `group_by` is a lookup: up to four fields of the linked record, comma-separated |

What each payee was paid in 2026, with what was withheld and whether their form is on file:

```
GET /api/records/totals?type=treasury_transaction&group_by=counterparty_organization_id
    &total=amount,withheld,paid_out&where=document_kind:bill&where=paid_date:2026&show=payee_kind,tax_form_status
```

```json
{ "data": { "groups": [ { "key": "<org id>", "name": "A. Maker", "count": 3, "totals": { "amount": "840", "withheld": "0", "paid_out": "0" },
                          "shown": { "payee_kind": "Contractor abroad", "tax_form_status": "On file" } } ],
            "all": { "count": 3, "totals": { "amount": "840", "withheld": "0", "paid_out": "0" } } } }
```

- Records with nothing in the group field form a group with `key: ""`, `name: "(none)"`, last.
- `400 INVALID_TOTALS` says which parameter is wrong; `404 NOT_FOUND` for an unknown type.
- Amounts in different currencies are added as they stand. Add `where=currency:USD` to keep to one.
- The same works on any record type: bills per vendor, invoices per customer and month (`group_by=transaction_date&per=month&where=document_kind:invoice`), records of a Custom type per status.

## 6. The same on a record type of your own

A field of a Custom Record type can take its value from a linked record: `POST /api/catalog/fields` (or `PATCH`) with

```json
{ "object_api_name": "c_fees", "api_name": "c_rate", "label": "Rate", "data_type": "currency",
  "taken_from": { "lookup_field": "c_payee", "field": "pay_rate", "when": { "field": "c_kind", "value": "hourly" } } }
```

`lookup_field` is a lookup in the same place (header or lines) that points at a record type or at organizations; `field` is a header field of that type; `when` is optional. `400 INVALID_TAKEN_FROM` says what is wrong. A field has `taken_from` or a calculated default (`default_formula`), not both. `"taken_from": null` takes the rule off.
