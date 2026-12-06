# What Versa - Business Admin can do

This page lists everything Versa - Business Admin (VBA) can already do, in one place, with the route or screen for each and a link to the recipe or design document. **Current as of 1.0.36.** It is updated with every release.

**Rule:** before you build, propose or script anything new, search this page, then `GET /api/catalog/record-types`, then the state document for the area. Most things a business needs already exist as a record type, a field behaviour or a record action.

## Before you build

- Search this page for the noun and the verb (shipment, number, print, total, filter, attach, stock, unit).
- Read the type's fields: `GET /api/catalog/record-types/{api_name}` returns the type and its fields (data types, lookups, formulas, summaries, filters).
- Check the live route list: `GET /api` (also Settings → API). A route not listed there does not exist on that install.
- Read the state document for the area ([docs_manifest.md](../production/state/docs_manifest.md) lists them). Decisions there are senior to any brief.
- Prefer configuration over code: Records Editor (Type, Field, Picklist, Layout) can add types, fields, value sets, layouts, formulas, summaries, lookup filters and automatic numbers.
- A capability missing from this page and from the state documents: ask the Primary User. Designing a change: [extending.md](extending.md).

## Where things live

Sidebar: Dashboard, Organization, Collaboration, Environment, Custom Records, Records Editor, Page Builder, Glossary, Users, Settings.

**Organization** (the internal divisions; parent kind `faculty`):

| Division (tab) | Record types it holds |
|---|---|
| Executive | Policies `executive_policy`, Projects `executive_project`, Hats `executive_hat` |
| Distribution | Contacts `contact` (parent api_name `public`) |
| Communications | Messages `communication_message`, Inspections & Reports `inspection_report`, Staff `communication_staff` |
| Dissemination | Sales `dissemination_sales`, Promotion & Marketing `dissemination_promotion_marketing` |
| Treasury | Transactions `treasury_transaction`, Records, Assets and Materiel `treasury_records_assets_materiel` |
| Production | Products `production_product`, Services `production_service`, Shipments `production_shipment` (1.0.26), Stock Receipts, Production Runs, Stock Moves, Stock Counts and the Stock list (1.0.29 to 1.0.31) |
| Qualification | Examinations `qualification_examination`, Reviews `qualification_review`, Certifications & Awards `qualification_certifications_awards` |
| Configuration | The Primary Org (your own organization) and each division's appointed head and deputy (`GET /api/element-config/{element}`) |

**Collaboration** (parties; parent kind `collaboration`): Vendor, Customer, Partner and Branch tabs list `organization` rows by their ticks (1.0.53: `is_vendor`, `is_customer`, `is_partner`, `is_branch` in `data`, any combination; one organization can be in several tabs; one of your own has none, and the Primary Org is the one with `is_primary`). `org_type` is retired. Under Vendor: Credentials `vendor_credential`, Integrations `vendor_integration`, Exchange `vendor_exchange`.

**Environment** (parent kind `environment`): Locations `location`, Events `event`, Knowledge `knowledge`, Schedules `schedule`.

**Custom Records** (parent `environment` / `custom`): Statistics `statistics`, Pages `page`, Vehicle Mileage Logs `treasury_vehicle_mileage_log` (1.0.16), and a tab for every other type filed under Custom, including your own `c_` types.

**Records Editor**: tabs Type, Field, Picklist, Layout. Where record types, fields, value sets and form layouts are made and changed ([state_records_editor_ux.md](../production/state/state_records_editor_ux.md)).

**Page Builder**: tabs Branding, Canvas (Configuration, Elements `driver_pairing`, Rendering Drivers `render_driver`), Menu, Sky Animation. Builds the public site ([state_page_builder.md](../production/state/state_page_builder.md)). Eleven drivers can be placed; what each one selects (One, Filter, All) and paints is in that file under "Drivers that can be placed" (checked on a page in 1.0.36). An Element made over the API needs `driver_id`, `selection_mode` and, for One, `target_record_id`; the driver sets the record type.

**Glossary**: sections and entries, the Org Board (divisions, hats and holders), and the UI component gallery.

**Users**: tabs Human, Agent, System. **Settings**: Modes, Appearance, E-Mail Delivery, API. **Dashboard**: a 3D overview of the organization.

**Spatial Twin**: the preview pane beside a listing. It shows a statistic's graph, a hat's write-up, a project's Gantt, and Page Builder previews ([WORKING_WITH_VBA.md](../ops/WORKING_WITH_VBA.md) §2).

## Record types

All are records of a record type, stored as JSON in Postgres. "Header and lines" types hold lines (`zone_role: "list"` fields). Read any type's fields before writing to it.

| Label | api_name | Where | Structure | Notes |
|---|---|---|---|---|
| Policies | `executive_policy` | Executive | header and lines | Lines: title, body, Render as HTML. New records default to Draft |
| Projects | `executive_project` | Executive | header and lines | Lines are tasks (up to five levels, `task_parent_id`). Customer `customer_org_id`. Gantt |
| Hats | `executive_hat` | Executive | list | Purposes, Know-How, Duties (text lists), Holders (multi-lookup to Staff), Images (1.0.10) |
| Contacts | `contact` | Distribution | list | Staff-type contacts belong to an organization; public-type do not. Email sign-ups land here |
| Messages | `communication_message` | Communications | list | Typed by message type |
| Inspections & Reports | `inspection_report` | Communications | list | Shown on the public site as Support Requests |
| Staff | `communication_staff` | Communications | list | Task assignees and hat holders point here |
| Sales | `dissemination_sales` | Dissemination | list | |
| Promotion & Marketing | `dissemination_promotion_marketing` | Dissemination | list | Content field; up to 10 images |
| Transactions | `treasury_transaction` | Treasury | header and lines | Document kind: transaction, estimate, invoice, bill (`quote` hidden in 1.0.31; use `estimate`). Lines are a bill of materials |
| Records, Assets and Materiel | `treasury_records_assets_materiel` | Treasury | list | Assets: category, VIN / serial, purchase, odometer, service due, documents (1.0.14) |
| Products | `production_product` | Production | header and lines | Three tables of lines (1.0.29): variants (name, price), Units (`line_group: "units"`) and Reorder Levels (`"reorder"`). Sold, Made here, Used in production, Stock unit. [stock.md](stock.md) |
| Services | `production_service` | Production | header and lines | Lines are rate items |
| Shipments | `production_shipment` | Production | header and lines | 1.0.26. Numbered SH-0001; lines are products shipped. Shipped or Delivered takes stocked products out of Ship from (1.0.30). [shipments.md](shipments.md) |
| Stock Receipts | `production_stock_receipt` | Production | header and lines | 1.0.29. Numbered SR-0001; stock coming in at a Location; Received posts it. [stock.md](stock.md) |
| Production Runs | `production_run` | Production | header and lines | 1.0.31. Numbered PR-0001; what was made, materials (filled from the product's Bill of Materials) and an Extra Costs table; Done takes the materials out and puts the product in at its cost. [stock.md](stock.md) |
| Stock Moves | `production_stock_move` | Production | header and lines | 1.0.30. Numbered SM-0001; From and To Locations; Moved takes the lines out of From and into To at the same cost. [stock.md](stock.md) |
| Stock Counts | `production_stock_count` | Production | header and lines | 1.0.29. Numbered SC-0001; what was counted at a Location; Done posts the differences. [stock.md](stock.md) |
| Examinations | `qualification_examination` | Qualification | list | |
| Reviews | `qualification_review` | Qualification | list | Raised when an examination does not pass |
| Certifications & Awards | `qualification_certifications_awards` | Qualification | list | |
| Credentials | `vendor_credential` | Collaboration → Vendor | header and lines | Secret Configuration (encrypted); lines are the Users list (1.0.20) |
| Integrations | `vendor_integration` | Collaboration → Vendor | header and lines | Direction, mode; one flow line per record type (1.0.20) |
| Exchange | `vendor_exchange` | Collaboration → Vendor | list | Per item sent or received: one Create row, one Update row (rewritten by each later exchange), one Delete row (1.0.40). Not a history |
| Locations | `location` | Environment | list | Address, phone, email, Holds stock (1.0.29). Its organizations are bridges (`location_organization`, 1.0.51), each with a Primary address tick; `organization_id` and `is_primary` are retired |
| Events | `event` | Environment | list | Title, Kind, Occurs at. Its organizations are bridges with a role (`event_organization`, 1.0.52: `attending`, `hosting`). On a Schedule (`event_schedule`, with `offset_minutes`) it happens at each of the Schedule's times: `GET /api/records/{id}/occurrences` answers them; no Event record is made per time |
| Knowledge | `knowledge` | Environment | list | Documents, recordings, photos, research |
| Schedules | `schedule` | Environment | list | Kind, Starts at and interval (or one time, or custom times); runs the integrations bridged to it (1.0.35); shown as a calendar on the public site. `integration_id` and `location_id` are retired (1.0.35): use bridges |
| Statistics | `statistics` | Custom Records | header and lines | Values are stored as graph lines keyed by statistic, series and slot. [statistics.md](statistics.md) |
| Pages | `page` | Custom Records | list | Visitor pages; body as text or HTML |
| Vehicle Mileage Logs | `treasury_vehicle_mileage_log` | Custom Records | header and lines | One log per vehicle and tax year; lines are trips (1.0.14) |
| Print Templates | `print_template` | Custom Records (no tab since 1.0.34; Records Editor → Print Templates) | list | 1.0.27. How a record type prints: Prints, Use when, paper, layout (JSON). Invoice, Estimate, Packing Slip, Production Run and Stock Receipt ship ready. [printing.md](printing.md) |
| Elements | `driver_pairing` | Page Builder → Canvas → Elements | list | Which records one Rendering Driver shows (driver, selection, record or filter). Cells place Elements and hold how each is displayed (1.0.38) |
| Rendering Drivers | `render_driver` | Page Builder → Canvas | list | Catalog of the code renderers |
| Custom | `custom` | Environment | list | Parent for the Custom listings |
| Organization | `organization` | Collaboration tabs, Primary Org | list | A typed table, not a `record` row. `GET /api/organizations` |
| Zone types | `executive`, `public`, `communications`, `dissemination`, `treasury`, `production`, `qualification`, `vendor`, `customer`, `partner`, `branch` | — | list | Parents that lookups and fields can address; no tab of their own |

Admins add their own record types and fields in Records Editor (or `POST /api/catalog/record-types`, `POST /api/catalog/fields`). Custom api_names must start with `c_` ([state_upgradability.md](../production/state/state_upgradability.md)). A new type can be a list or header and lines. Its parent (`parent_kind`, `parent_api_name`) must be one that `GET /api/catalog/record-types` → `parents` lists; another is refused with `400 INVALID_PARENT` (1.0.50).

**Give a field a label the type does not already use.** Every record type has the fields Name, Status (Active, Archived) and External ID. Since 1.0.44 a field whose label another active field in the same list of the type already has is refused: `400 LABEL_TAKEN`, with the field that has it named, and nothing stored. A list is the type's header fields, or one table of its lines; capitals and spaces do not make a new label. So a field of your own labelled "Status" on the header is refused: label it for what it holds ("Plan status", "Account status"). The same check runs when you change a field's label, move it between header and lines, or bring it back from hidden. A pair made before 1.0.44 stays until one is renamed (`PATCH /api/catalog/fields/{type}/{field}` with `label`). **Use a `parent_api_name` from `GET /api/catalog/record-types` → `parents`:** another one is accepted today and the type shows on no screen (OI-62).

**Lists sort by what they show (1.0.43).** A pick list column sorts by its labels, not its `api_value`s, so labels that start with a number ("1 - Essential", "2 - Important") order a list the way they read; numbers sort by size and linked records by name. `GET /api/records` is not ordered by any of this: sort what you read yourself. **The list Filter matches what a cell shows too (1.0.50):** a linked record by its name, a date as shown or as stored.

## Field behaviours

Set in Records Editor → Field, or through `POST /api/catalog/fields` and `PATCH /api/catalog/fields/{object_api_name}/{api_name}`. The property names below are what `GET /api/catalog/record-types/{api_name}` returns.

- **Data types** (`data_type`): `text`, `long_text`, `number`, `currency`, `boolean`, `date`, `datetime`, `email`, `url`, `phone`, `picklist`, `multipicklist`, `lookup`, `file`, `image_gallery` (before 1.0.10); `text_list` and `multi_lookup` (1.0.10); `attachments` and `summary` (1.0.14); `formula` (1.0.15). Values are stored as text; a list or object sent as a value is stored as its JSON text (1.0.22).
- **Placement** (`zone_role`: `header` or `list`): on a header-and-lines type, Header fields are on the header form, Lines fields are columns of the lines table.
- **Formula** (1.0.15): Data type Formula, `formula: "line_quantity * line_unit_cost"`. Uses fields of the same header or line, `+ - * /`, comparisons, `SUM`, `ROUND`, `MIN`, `MAX`, `IF`, `FIRST`. Read-only; worked out on every save. Loops are refused when the field is saved. `is_money: true` (1.0.32) marks a formula that is an amount of money: it prints with the currency sign, and so does a Summary of it.
- **Calculated default** (1.0.15): Number or Currency field → Calculated default, `default_formula`. Follows the formula until someone types a different value; clearing it follows again. Used by Unit price, Line total, Amount and Actual cost on Transactions.
- **Taken from a linked record** (1.0.47): `taken_from: { lookup_field, field, when?: { field, value } }` on a field that holds one typed value (text, number, currency, date, pick list, tick). When the record is saved the field takes the value the record its lookup names holds: on a new row, when a linked record is picked, when the field is cleared. A typed value stays; a row that exists is not changed by a later save. The lookup must point at a record type or at organizations. Not together with a calculated default. Used by Withhold % on a bill. `IF(condition, then)` in a formula (1.0.47) leaves the field empty when the condition is false.
- **Summary** (1.0.14): Data type Summary on a header, `summary: { aggregate, source_field, filter_field, filter_value, percent_of }`. Sum, count, smallest, largest or average of a lines field, optionally only for matching lines, or as a percentage of another summary. Read-only.
- **Lookup** (any record type since 1.0.14): `lookup_object_api_name`. Delete rule `lookup_delete_rule`: `orphan` (default) or `cascade`.
- **Lookup filter** (1.0.15; second form 1.0.25): Only offer records where … equals …, `lookup_filter: { field, value }`; or … or equals this record's field, `lookup_filter: { field, from_field }` (on a line, read from the same line); or (1.0.51) the records a bridge joins to this record's field, `lookup_filter: { bridge, from_field }` (Ship to shows the Locations joined to the Customer by `location_organization`; the lookup must offer the kind's source type). Saves are checked: a record the filter does not offer is refused with `400 LOOKUP_NOT_OFFERED` (1.0.25).
- **Multi-lookup** (1.0.10): Data type Multi-lookup; links one record to several (Hat Holders).
- **Text list** (1.0.10): numbered entries, added, edited, removed and dragged into order (Hat Purposes, Know-How, Duties).
- **Picklists and value sets**: Records Editor → Picklist, or `/api/catalog/value-sets`. Picklist fields name a value set (`value_set_api_name`). Status fields are picklists (1.0.6); the field's `default_value` is the default. **Order** (1.0.31): a picklist's values are listed alphabetically unless the value set has `keeps_order: true` (a process or sequence: every `…_status` and `…_priority` set, units of time); set it on your own value sets with `PATCH /api/catalog/value-sets/{api_name}` or Records Editor → Picklist → Keep this order (`400 SYSTEM_VALUE_SET` for one that ships with VBA). **Editing** (1.0.32): each value has a label and a developer value (`api_value`). `PATCH /api/catalog/value-sets/{api_name}` with `{ label, description }` edits the picklist; with `{ api_value, label, sort_order, active, new_api_value }` it edits one value. `new_api_value` renames the developer value and rewrites every record and line that holds it (`meta.rewritten`); `active: false` hides a value (records keep it and still show its label). `GET …?usage={api_value}` counts where a value is used, `?all=1` lists hidden values. `DELETE` of a used value needs `replacement_api_value` and rewrites the stored records (`409 REPLACEMENT_REQUIRED` with `usage`). A shipped picklist answers `400 SYSTEM_VALUE_SET`; values you added to a shipped picklist can be changed. **Shipped values** (1.0.34): `label` and `active` can be changed and outlast a new release (`edited: true`; GET adds `shipped_label`); `new_api_value`, `sort_order` and `DELETE` answer `400 SYSTEM_VALUE` (hide the value with `active: false`). **Rules follow a rename** (1.0.33): a rename, or a delete with a replacement, also rewrites every rule that names the value: a statistic's `source_filter_value` and `source_filter_value_2`, a lookup field's `lookup_filter.value`, a summary field's `filter_value`, and a Custom Record type's `stock_posting.post_values`, `statistic_feed.filter_value` and `actions` (`set.value`, `when`). `?usage=` adds `rules`, the answers carry `meta.rules`, and deleting a value that only rules name answers `409 REPLACEMENT_REQUIRED`.
- **Image gallery**: up to 10 images, each with a description (1.0.10). Upload with `POST /api/records/images` (PNG, JPEG, WebP, GIF, 2 MB).
- **Attachments / Documents & Photos** (1.0.14; on every business record and organization 1.0.23): Data type Attachments. Up to 10 files of 20 MB, types from the `file_mime` value set. See [attachments.md](attachments.md).
- **Secret fields** (1.0.18): `is_secret`. Encrypted in the database, never sent by the API (reads back as `••••••`). Set in the catalog seed only; Records Editor and the fields API cannot set it. Credential Configuration is always secret.
- **Read-only fields** (1.0.15): `read_only`. Worked out by VBA (Allocated, Remaining, Shipped before). Seed only.
- **Number automatically** (1.0.26): header Text field → Number automatically, Prefix, Digits; `auto_number: { prefix, digits }`. VBA gives the next number on the first save, taken from a locked counter inside the insert, so parallel saves never share one and deleted numbers are never reused. Typing or changing it is refused with `400 NUMBER_IS_AUTOMATIC`; an update that leaves it out keeps it. Clone takes a new number.
- **Show as column**: on a Lines field, Show as column in lines table (`show_in_column`). On a header field of a header-and-lines type, Show as column in the records list (1.0.26): the records list then shows only those fields. On a field of a list type (1.0.50): the list opens with the fields that have it, Name first; with none, its first four.
- **Allocation** (1.0.15): `allocation: { amount_field, target_total_field, target_allocated_field, target_remaining_field }` on a lines lookup. Each line takes a portion of the target's total (bill matching). Seed only.
- **Required** (`is_required`): Records Editor → Required. Every save checks it (1.0.28): a new record or line must fill it, and an update may not empty one the record had (`400 REQUIRED_FIELD`, naming the field and line). Records saved before still save. A Required field with a default value takes it on a new record. Not asked: Summary, Formula, read-only, Number automatically and Yes/No fields; Configuration asks for the Record or Filter only when its Selection uses it.
- **Hide, not delete** (`active: false`): `DELETE /api/catalog/fields/{object_api_name}/{api_name}` hides a system field and keeps its data. `DELETE /api/catalog/record-types/{api_name}` deactivates a type. Never delete a system field or give an old api_name a new meaning. Deleting a Custom Record type that still has records answers `409 TYPE_HAS_RECORDS` (1.0.30).
- **Line group** (1.0.29): `line_group` on a Lines field puts it in another table of lines than the main one; the type lists its extra tables in `line_groups: [{ key, label }]`. Each line is saved with its `line_group` (none = the main lines); a field of another group on a line answers `400 LINE_GROUP_INVALID`. A save that sends `lines` replaces every group's lines. API only for custom fields (`POST /api/catalog/fields` with `line_group`); the type's `line_groups` are seed only. Records Editor (1.0.30): the field's **Lines table**; the type's tables are set on the record type (Custom Record types only).
- **Unit of** (1.0.29): `unit_of: { product_field, quantity_field, stock_qty_field }` on a Picklist field of units. The unit must be the product's Stock unit or one of its Units (empty = the Stock unit), else `400 UNIT_NOT_FOR_PRODUCT` listing them; the pipeline writes quantity × factor to `stock_qty_field`. Set through `POST /api/catalog/fields`. Records Editor (1.0.30): **This is the unit of a quantity** on a Picklist field. On screen the Unit list offers only the product's units and follows the product (1.0.31).
- **Record type properties** (1.0.30): on a Custom Record type, `PATCH /api/catalog/record-types/{api_name}` (Records Editor → the type) sets `line_groups: [{ key, label }]`, `stock_posting: { kind: receipt|count|out|move, status_field, post_values, location_field, to_location_field, product_field, qty_field, value_field, unit_cost_field, on_hand_field, line_group, lenient }` and `statistic_feed: { read_from, date_field, value_field, filter_field, filter_value }`; `null` clears one. Each name is checked against the type's fields (`INVALID_LINE_GROUPS`, `LINE_GROUP_IN_USE`, `INVALID_STOCK_POSTING`, `INVALID_STATISTIC_FEED`). Built-in types take theirs from the release: `400 SYSTEM_TYPE_PROPERTY`. **Buttons** (1.0.32): `actions: [{ label, set: { field, value }, when: [{ field, value, not }], confirm, message }]` declares buttons that set one header field and save; `INVALID_ACTIONS` when a name is wrong. Buttons that call a route (Create shipment …) come with the release.
- **Layouts**: Records Editor → Layout, or `/api/catalog/layouts` (`detail`, `edit`, `list`). Sections with 1 to 8 columns.

## The save pipeline

Every record write goes through one server pipeline: create, update, add lines, clone, convert, create shipment, from the screen, the API, agents and integrations alike (`src/lib/records/pipeline.ts`). Design: [state_records_pipeline.md](../production/state/state_records_pipeline.md).

1. **Field check** (1.0.24): a field the type does not have answers `400 UNKNOWN_FIELD`, naming it, the nearest real field and the type's fields. A field sent beside `data` instead of inside it answers `400 FIELD_OUTSIDE_DATA`. Hidden fields still save. Skipped for Clone, Convert, integration copies and the sample pack.
1b. **Pick list check** (1.0.49): a new or changed value of a pick list field (header or line; a Multi-picklist entry by entry) that its list does not have answers `400 NOT_IN_PICK_LIST`, with the list's values and, for a label, the developer value to send. A value the list has but no longer offers is accepted. A value a record already holds is not checked. Status also takes `active` and `archived` on every type. Skipped where the field check is skipped.
2. **Lookup filters** (1.0.25): a changed filtered lookup must hold a record the filter offers, else `400 LOOKUP_NOT_OFFERED`.
3. **Attachments** (1.0.23): only files stored on this install, at most 10.
4. **New records** (1.0.26): an empty Status takes the Status field's default, else `active`. Number automatically fields refuse typed or changed values (`NUMBER_IS_AUTOMATIC`). **Required fields** (1.0.28) are checked after the calculations: `400 REQUIRED_FIELD`.
5. **Type steps**: Stock (1.0.29): a posted Stock Receipt or Stock Count keeps its stock lines and Location (`400 STOCK_POSTED`); a copy starts unposted; Unit fields take the product's units; a record being posted needs a Location that holds stock (`NO_STOCK_LOCATION`), stocked products and quantities (`STOCK_LINE_INVALID`), at least one product line (`NOTHING_TO_POST`); a count's lines show On hand; products refuse a changed Stock unit once they have movements (`STOCK_UNIT_IN_USE`) and bad Units or Reorder lines (`INVALID_STOCK_SETUP`); a Location with stock keeps Holds stock (`LOCATION_HAS_STOCK`). Shipments get Shipped before on each line; Statistics get their derived fields, their Time zone, and a ready feed when Source Date and Value are empty; Print Templates must print a real type with a layout that names real fields (`400 PRINT_TEMPLATE_INVALID`, 1.0.27). 1.0.30: Shipments post only lines with a stocked product and a quantity, need a stock Ship from only then, and keep those lines' product and quantity while they have stock out; Stock Moves need two different stock Locations (`SAME_LOCATION`); an invoice line that a Shipped or Delivered shipment was made from can't be removed (`400 LINE_ON_SHIPMENT`, not for records with an External ID). 1.0.31: a Product's Bill of Materials is checked (`INVALID_STOCK_SETUP`, `BOM_LOOP`); a Production Run's material lines are filled from the bill when it is new or its product or quantity changes (Planned is VBA's; a changed Used is kept), its cost figures are worked out, and a Done run keeps its lines and what it made (`STOCK_POSTED`).
6. **Integrated-record rule** (1.0.15): a record with an External ID (from an outside system such as Wave, or a copy received through an Integration) keeps what was written; calculations are skipped.
7. **Calculations**: line formulas and calculated defaults, then header Summary fields, then header formulas.
8. **Allocation**: a save that takes a bill past its total is refused (`OVER_ALLOCATED`); a bill's Amount cannot drop below what is allocated (`BELOW_ALLOCATED`). One cent of rounding is allowed.
9. **After the save**: a record that moves stock posts its movements or, when its status went back, reverses them (1.0.29); lines that went out write their cost to the invoice lines they came from when those have no Unit cost (1.0.30); bills the record points at are re-totalled; statistics fed by the type are recomputed; the record is queued for every Integration that sends its type (1.0.20). Deletes do the same.

Never send calculated fields (Summary, Formula, Allocated, Remaining, Shipped before, Backordered). Send a calculated default only to override it.

## Record actions

| Action | What it does | Route | Recipe |
|---|---|---|---|
| **Clone** (1.0.15) | Copies any record and its lines as "Copy of …": new ids, External ID cleared, bill links cleared, automatic number re-given | `POST /api/records/{id}/clone` | [records-and-lines.md](records-and-lines.md) |
| **Convert to invoice** (1.0.15) | Turns a quote or estimate into a draft invoice (`converted_from_id`) and marks the source Converted. Refused for integrated records | `POST /api/records/{id}/convert` | [job-costing.md](job-costing.md) |
| **Create shipment** (1.0.26) | From an invoice: a Draft shipment of what it still owes, line by line. Lines ticked Information only (`line_info_only`) are never shipped (1.0.30). `400 NOT_AN_INVOICE`, `409 NOTHING_TO_SHIP`. Integrated invoices can ship | `POST /api/records/{id}/shipment` | [shipments.md](shipments.md) |
| **Receive stock** (1.0.29) | From a vendor bill: a Draft Stock Receipt of its product lines not yet received, at the bill's prices, at the default stock Location. `400 NOT_A_BILL`, `409 NOTHING_TO_RECEIVE` | `POST /api/records/{id}/receipt` | [stock.md](stock.md) |
| **Fill with this Location's products** (1.0.29) | A Stock Count gets a line for each product with stock or a reorder level at its Location, with On hand | `POST /api/records/{id}/fill-products` | [stock.md](stock.md) |
| **Fill from bill of materials** (1.0.31) | A production run not yet Done sets its material lines from its product's Bill of Materials for the Quantity made. `409 NO_BILL_OF_MATERIALS`, `409 STOCK_POSTED`, `400 NOT_A_RUN` | `POST /api/records/{id}/fill-materials` | [stock.md](stock.md) |
| **Take the lines from the invoice again** (1.0.30) | A shipment not yet Shipped replaces its lines with what its invoice still owes, after the invoice was corrected. `409 SHIPMENT_SHIPPED` (set Status back to Draft first), `400 NO_INVOICE`, `409 NOTHING_TO_SHIP` | `POST /api/records/{id}/lines-from-invoice` | [shipments.md](shipments.md) |
| **Notices** (1.0.30) | What to know about a record that its fields don't say, each with `code`, `level`, `message` and `steps`: a shipment whose invoice changed after it was made (`INVOICE_CHANGED`), one whose invoice is gone (`INVOICE_GONE`), one shipped before stock was kept (`SHIPPED_BEFORE_STOCK`). Empty for most records | `GET /api/records/{id}/notices` | [shipments.md](shipments.md) |
| **Press a button** (1.0.32) | Runs one of the type's `set` buttons: the field takes the button's value, saved through the pipeline (so stock posts, statistics refresh). `400 UNKNOWN_ACTION`, `409 ACTION_NOT_OFFERED` | `POST /api/records/{id}/action` with `{ key }` | — |
| **Linked from** (1.0.15) | Every record whose lookup points at this one, grouped by type and field, with amounts and a total per group. The amount is the field the pointing type names (1.0.46: Transactions Amount, Production Runs Total cost). 1.0.50: each record has its `currency`, and a group in more than one currency has one total per kind and currency | `GET /api/records/{id}/linked` | [records-and-lines.md](records-and-lines.md) |
| **Money on a record** (1.0.46) | For a type that shows it (Projects): In (invoices), Out (bills), Made (production runs' Total cost), Net, how many records each adds up, and the bills left out because a Received Stock Receipt names them (1.0.50: a Draft receipt leaves nothing out). 1.0.50: `records` lists what each figure adds up; `currencies` and `by_currency` give one set of figures per currency, and amounts in different currencies are never added together there. Worked out when asked, nothing stored | `GET /api/records/{id}/money` | [job-costing.md](job-costing.md) |
| **Totals on a list** (1.0.47) | The records of one type grouped by a header field (a date by year, month or day), with number fields added up per group, conditions that must all hold, and fields of the linked record beside each group. On screen: the **Totals** button of a list | `GET /api/records/totals` | [paying-people.md](paying-people.md) §5 |
| **Bridges between records** (bridging records, 1.0.35) | A bridge joins two records (or a record and an organization) and carries its own fields. Kinds: `GET /api/catalog/relation-kinds` (an integration on a Schedule, the Environment pairs, and from 1.0.51 a Location and an organization that uses it, with a `primary` tick: `single` on a tick field means one per organization or record at that end). An organization's own bridges: `GET` and `POST /api/organizations/{id}/relations` (1.0.51). From 1.0.52 an Event and an organization that takes part, with a `role` (a `choice` field: one of its `options`, or empty). `groups` on the GET gives one list per kind from this record's end, with a note (a Schedule's next time; which timer an Integration runs on; when an Event next happens). Add from either end; `409 EXISTS`, `400 WRONG_TYPES`, `400 UNKNOWN_KIND` | `GET` and `POST /api/records/{id}/relations`; `GET`, `PATCH`, `DELETE /api/relations/{id}` | [integrations.md](integrations.md) "On a Schedule" |
| **What is hidden, and why** (1.0.36) | Retired fields and picklist values (what to use now, what still reads or writes each, how many records hold a value), internal fields, fields hidden on this install, what releases removed, the upgrade steps this install has run, and the oldest version an install upgrades from (`oldest_upgrade_from`: 1.0.43 since 1.0.45, when every step there was went with it, so `steps` is empty until a release adds one). On screen: Records Editor → Retired. Record type names from before 1.0.0 (`environment_stat`, `public_html`, `communication_report`) are not accepted since 1.0.37: use `statistics`, `page`, `inspection_report`. A save that sets a retired field nothing uses answers `400 RETIRED_FIELD`; one that sets a removed field answers `400` and says it was removed | `GET /api/catalog/retired` | [state_upgradability.md](../production/state/state_upgradability.md) §11 |
| **Print** (1.0.27) | The record as a PDF with a print template (the one whose Use when fits, or one chosen); or kept in its Documents & Photos | `GET /api/records/{id}/print`, `POST /api/records/{id}/print`, `GET /api/records/{id}/print-templates` | [printing.md](printing.md) |
| **Add lines** (1.0.14) | Appends lines without resending the list; totals and fed statistics update | `POST /api/records/{id}/lines` | [records-and-lines.md](records-and-lines.md) |

On screen every button on an open record comes from its type (1.0.30, all of them from 1.0.32): `GET /api/catalog/record-types/{api_name}` answers `type.all_actions`, the type's own (`actions: [{ key, label, when, disabled_when, then, set }]`) followed by the ones every record has (Clone). A button calls `POST /api/records/{id}/{key}`, or `POST /api/records/{id}/action` when it is a `set` button. Print and the Integration buttons are menus of their own. Notices show in a box at the top of the open record. Linked from sits under every open record.

## Domain capabilities

### Job costing

- Estimate with a bill of materials on Transactions (1.0.15): per line Vendor, Unit cost, Markup %; Unit price, Line total and Line cost follow. Header Subtotal, Cost total, Margin, Margin %, Amount.
- Projects link to a Customer; Transactions link to a Project.
- Vendor bills: Document kind Bill. Invoice lines pick the Vendor bill that covered them; Actual cost and Variance per line; the bill shows Allocated and Remaining.
- Review a project's estimates, invoices and bills with `GET /api/records/{id}/linked`.
- **A project's money (1.0.46):** `GET /api/records/{id}/money` answers In, Out, Made and Net. A bill for boxes or postage names its shipment (`shipment_id`, Cost of shipment); a production run names its project (`project_id`). A bill received into stock (its Stock Receipt is Received) is left out of Out and counted as Made through the run that uses the stock. With records in more than one currency read `by_currency` (1.0.50).
- A Custom Record type takes part by naming its amount field and what counts as In, Out or Made (`money` on the type), and shows the block with `shows_money`.
- Recipe: [job-costing.md](job-costing.md). Design: [state_records_pipeline.md](../production/state/state_records_pipeline.md). Staff: [User Manual §9](../ops/BUSINESS_ADMIN_USER_MANUAL.md).

### Paying people (1.0.47)

- Payee facts on an organization: Payee kind, Tax form, Tax form status, Rate, Rate per, Paid by, Withhold %.
- A payment is a bill: lines of work with a quantity, a unit (`h`, `day`) and a rate, no product needed; Period from, Period to, Paid date, Payment reference.
- The **Payment Voucher** print template for bills.
- Withholding by the percentage the install enters on the payee: Withhold %, Withheld and Paid out on the bill. No tax rule, no payroll, no filing.
- What each payee was paid in a year: totals on the Transactions list.
- Recipe: [paying-people.md](paying-people.md). Design: [state_payee_payments_project_costs.md](../production/state/state_payee_payments_project_costs.md). Staff: User Manual §9, "Paying people".

### Shipments (1.0.26)

- Production → Shipments: customer, Ship to (the customer's Locations only), Ship from, invoice, project, carrier, tracking, boxes, delivered, Documents & Photos.
- Lines: product, SKU / variant, Ordered, Shipped before, Shipped, Backordered, Box. Units shipped totals Shipped in the product's stock unit (1.0.33: "1 box" of 10 counts 10; a line with no stock-unit quantity counts its typed Shipped).
- Create from an invoice; ship in parts; the next Create shipment offers only what is left.
- Status Draft → Packed → Shipped → Delivered. Numbered SH-0001 automatically.
- Stock (1.0.30): Shipped or Delivered takes each line's Shipped quantity of a stocked product out of Ship from at average cost; back to Draft or Packed returns it. Shipments shipped before 1.0.30 never post (`stock_posting_skip`). The invoice line a shipment line fills gets its Unit cost when empty. Units (1.0.32): shipment lines and Transaction lines have `line_uom` (the product's units) and `line_stock_qty` (worked out); Create shipment copies the unit; the invoice's Unit cost is per its own unit. `DELETE` of an invoice with shipments answers `409 INVOICE_HAS_SHIPMENTS`.
- Invoice what you ship. Parts listed on an assembled product's invoice at no charge are ticked **Information only (not shipped)** (`line_info_only`). Correcting an invoice that has shipped: set the shipment back to Draft, correct the invoice, `lines-from-invoice`, Shipped again.
- Recipe: [shipments.md](shipments.md). Design: [state_shipments.md](../production/state/state_shipments.md).

### Stock (1.0.29 to 1.0.31)

- Stock per product per Location, kept as a ledger of movements that are never changed (tables `stock_movement`, `stock_level`, `stock_cost`). A Location keeps stock when **Holds stock** is ticked. Stock is kept for products of Kind Product (or no Kind).
- Products: Sold, Made here, Used in production, Stock unit; Units (what else it comes in: `uom_unit`, `uom_factor`); Reorder Levels per Location (`reorder_location_id`, `reorder_level`, `reorder_qty`). Each stocked size is its own product.
- In: Stock Receipts (Received), from a vendor bill with Receive stock; Production Runs (Done) put what was made in. Corrections and opening stock: Stock Counts (Done). Out: Shipments (Shipped or Delivered); a run's materials. Between Locations: Stock Moves (Moved). Setting the status back writes reversals. Stock may go below zero (flagged).
- Bills of Materials (1.0.31): a Made here product's `materials` lines (`bom_product_id`, `bom_qty` for one, `bom_unit`), over several levels; `BOM_LOOP`. Production Runs (1.0.31): materials filled from the bill (Planned, Used), Extra Costs, cost = (materials at average + extra costs) ÷ quantity made; one run per level. Units Produced: the runs' ready statistics feed.
- Value at average cost per product over all Locations. Flags: below_zero, low, no_cost, check_cost.
- Read: `GET /api/stock` (list, filters, CSV), `GET /api/stock/movements`, `GET /api/stock/products/{id}` (with `bom`: the cost of one from its bill, and `used_in`; `?part=units` for just its units). Screens: a product's Stock section; Production → Stock.
- Recipe: [stock.md](stock.md). Design: [state_stock.md](../production/state/state_stock.md). Staff: [User Manual §12](../ops/BUSINESS_ADMIN_USER_MANUAL.md).

### Statistics

- Manual capture on screen (Table view with Add row and trash; Enhanced UI with one box per step) and over the API: `POST /api/statistics/{id}/lines`, `PATCH /api/statistics/{id}/lines`, `DELETE /api/statistics/{id}/lines`, `GET /api/statistics/{id}/lines`.
- Scripts post values with an access token (`Authorization: Bearer vba_…`, 1.0.20).
- Fed from records (1.0.14): Source record type, Read from Lines or Records (1.0.15), Date field, Value field (empty = count), Only lines where … equals …. Date and filter can be the record's own fields when reading lines (1.0.25). Commas in the filter value match any of them (1.0.26). `POST /api/statistics/{id}/refresh` recomputes. A second filter, And only where … equals … (`source_filter_field_2`, `source_filter_value_2`, 1.0.32): both must hold.
- Ready feeds (1.0.26): a type can carry a `statistic_feed`; Shipments feed Units Shipped when Date and Value are left empty. Since 1.0.33 the feed totals `line_stock_qty` (the stock unit). A Value field that is a stock-unit quantity reads the typed quantity on lines that have none.
- Period target with Quota, Met, Short and Needed, and a catch-up pace line (1.0.12). Single Series or Dynamic Series.
- Time zone per statistic and per install; days, weeks and months step by the calendar (1.0.21).
- Graphs in the Spatial Twin, the lightbox, and Page Builder Statistics Cells (grids of 1, 2, 4, 8 or 12).
- Recipe: [statistics.md](statistics.md). Design: [state_statistics_environment.md](../production/state/state_statistics_environment.md). Staff: [User Manual §4](../ops/BUSINESS_ADMIN_USER_MANUAL.md).

### Files

- Documents & Photos on every business record type and every organization (1.0.23).
- Attach in one call: `POST /api/records/{id}/files`, `POST /api/organizations/{id}/files`. Take one off: `DELETE /api/records/{id}/files/{fileId}`, `DELETE /api/organizations/{id}/files/{fileId}`.
- Upload without attaching: `POST /api/records/files`. Read: `GET /api/records/files/{id}`. Allowed types and size: `GET /api/records/files`.
- Uploads can live in any folder (`VBA_UPLOADS_DIR`), for example a synced drive (1.0.14).
- A stored file that no record names is deleted once it is older than the "Files no record uses" limit (30 days on a new install; 1.0.40). So attach an uploaded file to its record; do not keep file ids anywhere but on records.
- Recipe: [attachments.md](attachments.md).

### Integrations, access tokens, credentials and secrets (1.0.20)

- Integrations between two VBA installs: send or receive, push or pull, one flow line per record type with a filter (`eq`, `ne`, `contains`, `starts_with`, `empty`, `not_empty`, `in`, `gte`, `lt`).
- Statistics travel with their values and time zone; a value that would land on another day is refused.
- Endpoints: `POST /api/exchange` (receive a push), `GET /api/exchange` (answer a pull), `POST /api/exchange/actions` (`run`, `resend`, `repull`).
- Exchange holds, for each item on an Integration and side, at most three rows: `action` `create` (the first exchange; fixed once ok), `update` (the latest later exchange, rewritten each time) and `delete` (1.0.40). Each has `status` ok, skipped, pending or error. It is not a history: do not count rows to count exchanges. On the wire an item is still `upsert` or `delete`.
- Access tokens: `POST /api/credentials/{id}/token` on a Credential with Auth type Access token. Shown once; each acts as its own System account and works only where its Integration allows.
- Use a stored secret from a script: be on the Credential's Users list, sign in as yourself, `GET /api/credentials/{id}/secret`. Others get `403 NOT_ON_USERS_LIST`.
- Secret fields are encrypted at rest and masked in every API answer (1.0.18).
- Recipe: [integrations.md](integrations.md). Design: [state_integrations.md](../production/state/state_integrations.md). Ops Manual §2.11–2.12.

### Hats and Projects

- Hats (1.0.10): write-up of a post with Purposes, Know-How, Duties, Holders and up to 10 captioned images; shown in the Spatial Twin.
- Projects: task lines up to five levels deep, drag to reorder or nest, percent complete, status, assignee, due date (1.0.9). Gantt in the Spatial Twin.
- Work APIs: `GET /api/projects` (with `lines=overdue` for overdue tasks across projects), `GET /api/projects/{id}`, `GET /api/tasks` (filters `status`, `projectId`, `assignee`, `q`, `overdue=true`), `POST /api/tasks`, `PATCH /api/tasks/{id}` (an assignee may change status and percent).
- Print a hat or a project Gantt: the Twin's **Print** button opens the browser pages `/print/hat/<id>` and `/print/project/<id>` and the print dialog (1.0.10). These are screens, not API routes.
- Design: [state_hats.md](../production/state/state_hats.md).

### Organizations and Locations

- Organizations: `GET /api/organizations` (`?list=branch|customer|partner|vendor` for one Collaboration list), `POST /api/organizations`, `PATCH /api/organizations/{id}`; organization lines at `/api/organizations/{id}/lines`.
- An organization's lists (1.0.53): four ticks in its `data`, `is_branch`, `is_customer`, `is_partner`, `is_vendor` (true or false), in any combination: `{ "name": "Acme", "data": { "is_customer": true, "is_vendor": true } }`. Do not send `org_type`: it is retired and the save answers `400 RETIRED_FIELD`; organizations no longer carry it. You rarely need to tick by hand: saving a record that uses an organization in a list ticks it (a Project's `customer_org_id`, a shipment's `customer_org_id`, a transaction's `counterparty_organization_id` by its `document_kind`: bill a vendor, invoice and estimate a customer; a line's `line_vendor_org_id`; a stock receipt's `vendor_org_id`). No field refuses an organization for the list it is in. The Primary Org (`is_primary: true`) takes no tick. A lookup field of your own to an organization can do the same: `organization_list: "customer"` on the field, or `{ "by_field": "<field>", "lists": { "<value>": "vendor" } }`.
- The Primary Org is your own organization (Organization → Configuration).
- A Location is joined to each organization that uses it (1.0.51): bridges of kind `location_organization`, in the Location's `relations` (`GET /api/records?type=location` carries them, with the organization's name). Set them with `"relations": [{ "organization_id", "relation_kind": "location_organization", "data": { "primary": true } }]` on the Location (the list replaces all its bridges), or one at a time: `POST /api/records/{location id}/relations` or `POST /api/organizations/{id}/relations` (`{ "kind", "record_id", "data" }`); `GET /api/organizations/{id}/relations` lists an organization's Locations. `data.primary` is the organization's Primary address: one per organization, and turning it on takes it off the organization's other Locations. The Primary Org's Primary address feeds the public footer address, phone and email. Do not set `organization_id` or `is_primary` on a Location: both are retired (`400 RETIRED_FIELD`).
- The next time of every Event or Schedule at once (1.0.54): `GET /api/records/next-times?type=event` answers `{ "<record id>": { at, text, local, schedule_name? } }`; a record with no time to come is left out. The Events, Schedules and Knowledge lists show their joins as columns from each record's `relations`.
- An Event's times (1.0.52): its own `occurs_at`, and each time of every Active Schedule it is bridged to (`POST /api/records/{event id}/relations` `{ "kind": "event_schedule", "record_id": "<schedule id>", "data": { "offset_minutes": 0 } }`; minutes before are negative). Ask with `GET /api/records/{event id}/occurrences?from=&to=&limit=`: earliest first, `from` inclusive (now when left out), `to` exclusive (90 days later when left out), `limit` 1 to 500 (100 when left out), `meta.more` when the window holds more, `meta.schedules` with `gives_times` per Schedule. A time without a zone is read in the install's time zone. To make an Event repeat, put it on a recurring Schedule; do not create one Event per time. An Event's organizations: `{ "kind": "event_organization", "organization_id": "<id>", "data": { "role": "hosting" } }` (`attending`, or leave `role` out).
- Create shipment uses the customer's and your own Primary address Locations (an organization with one Location and no tick uses that one).
- **Holds stock** (1.0.29): stock is kept at Locations with it ticked; stock Location fields offer only those. On the first start of 1.0.29 the Primary Org's main Location gets it.

### Users and agents

- Agents are users of type `agent` (`human` | `agent`). List them with `GET /api/users?type=agent`. No separate agent area.
- Writes need `role` admin; a member may update only their own user.
- Users → System lists the accounts behind access tokens; they never sign in.
- Sign in from a script with the proof-of-work login: [sign-in.md](sign-in.md). Sessions are signed and expire (1.0.17). HTTP Basic was removed (1.0.20).
- Account mail (1.0.5): password reset, email confirmation and welcome mail once Settings → E-Mail Delivery has an active mailbox Credential (`POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/confirm-email`). An agent admin can set a password without a mailbox. Design: [state_account_mail.md](../production/state/state_account_mail.md).

### Page Builder and the public site

- Canvases (up to 12, 1.0.19) made of Rows and Cells; each Cell places an Element (which records a driver shows) and holds its Render output; the driver's code says how it paints (1.0.38). Full-HTML-page canvases, SEO fields, `/sitemap.xml`, `/robots.txt` (1.0.4).
- Rendering drivers include Page header, Statistics, Inspections & Reports, Integration, Schedule, Project (table, cards, Gantt), Transaction (Job and money), Asset card, Organization board, Location (card or map), Contact (with email sign-up) and Embed (1.0.2 to 1.0.16).
- Element filters (Filter mode, 1.0.16; `in`, `gte`, `lt` added 1.0.20). Row headings, site menu switch per canvas (1.0.16).
- Public pages at `/p/<slug>`; public org board at `/board`. Public data: `GET /api/public/products`; email sign-up `POST /api/public/subscribe`. Eight other open addresses were removed in 1.0.39 (nothing called them; five always answered an empty list).
- Site pack: the default site (slides, the Versa page canvases, styles, menus; `ba_site:` ids) installs on first boot and updates unedited pages on upgrade (1.0.19). The site lives in Postgres.
- Branding, logo, footer and sky animation: `/api/settings/branding`.
- Design: [state_page_builder.md](../production/state/state_page_builder.md), [state_public_site.md](../production/state/state_public_site.md). Staff: [User Manual §7](../ops/BUSINESS_ADMIN_USER_MANUAL.md).

### Demo mode and the sample pack

- Settings → Modes → Demo. On installs the sample pack (`ba_sample:` ids): organizations, a project, estimate, invoice and matched vendor bill, a van with documents and a mileage log, statistics, and the Demo canvas tour (1.0.16).
- Off deletes the sample pack and keeps the Primary Org, install accounts and site pack. Status and switch: `GET /api/settings/sample-data`, `POST /api/settings/sample-data`.
- Sample records go through the save pipeline. Leave `ba_sample:` and `ba_site:` records out of anything that copies or sends records.
- Design: [state_demo_content.md](../production/state/state_demo_content.md).

### Settings

- Modes: Demo, Maintenance mode (signed-in users still see the site), Public sign-in link, install Time zone (1.0.21). `GET /api/settings/system`, `PUT /api/settings/system`.
- Appearance: themes Light, Dusk, Slate, Dark, Architect; the default site theme (1.0.7).
- E-Mail Delivery: the system mailbox Credential.
- API: the same list as `GET /api`.
- Data retention (1.0.40, admin): `GET /api/settings/retention` gives the seven limits (`backup_minutes` since 1.0.42, `backups_kept`, `unused_files_days`, `mail_log_days`, `request_log_days`, `server_log_mb`, `signin_links_days`), their ranges, and what the install holds: the database's size by table and by record type, and each folder on disk with its path, files and bytes. `PUT` changes limits (`{ "data_retention": { "mail_log_days": 30 } }`); `POST` cleans up now. Every limit is a whole number, 1 or more.
- Backups run by VBA (1.0.41, admin): a backup is made at the times of one Schedule record, the backup schedule (every install ships with "Daily backup", every day at 02:00, chosen). `GET /api/settings/backup` gives the schedule, its next time, `running`, `last` (the last backup VBA ran: ok, started by `schedule` or `button`, name and bytes, or the reason it failed) and the list of backups. `POST /api/settings/backup` backs up now: 202 at once, then ask `GET` until `running` is null; 409 `BACKUP_RUNNING` while one runs. `PUT /api/settings/retention` with `{ "backup_schedule_id": "<a Schedule's id>" }` chooses another Schedule, `""` none. To move the time, change that Schedule's Starts at or interval. The chosen Schedule cannot be deleted (409 `SCHEDULE_IN_USE`).
- A failed backup is told, a hung one stopped (1.0.42): a run on the schedule that fails is mailed to every active administrator when a system mailbox is set (`last.mailed` is how many; `last.mail_off` true when no mailbox is set), and a run that has not finished after the limit `backup_minutes` (120 until changed) is stopped and counts as failed. `GET /api/alerts` (any signed-in user; empty for one who is not an administrator) lists what is wrong now: `backup-failed` while the last backup VBA ran failed, `backup-halted` while the chosen backup schedule will run nothing. Do not build your own check for these: ask this address.
- Who is told of a failed backup, and the mail's link (1.0.43, admin): `PUT /api/settings/retention { "backup_tell": { "admins": true, "addresses": ["ops@example.com"] } }` (either key or both; addresses is a list or text with commas, at most 20; `400 INVALID_BACKUP_TELL`). `backups.tell` in the answer says who is told, how many administrators have an address, whether a system mailbox is set and the install's address; `last.mail_to` how many addresses a failed run was to be mailed to. `PUT /api/settings/system { "install_address": "https://admin.example.com" }` (scheme and host only, `""` for none; `400 INVALID_INSTALL_ADDRESS`) is the address people open the install at: mail VBA sends by itself links there. Do not mail people about a failed backup yourself: add the address here.
- Used by (1.0.42): `GET /api/records/{id}/relations` answers `used_by`: how many things follow the record (`total`), per type (`parts`), and the settings that name it (`settings`, e.g. Backups on a Schedule). Read it before changing a Schedule's times or Status, or a Location. Null for a type nothing can use.
- Used by, for a whole list (1.0.49): `used_by.total` also counts the records that point at the record through a lookup field (`parts` names them "<Type> (by <Field>)"). `GET /api/records/used-by?type=<record type>` answers `{ data: { "<record id>": 2, … }, meta: { counted: true } }` for every record of a type that is used; `data: null`, `counted: false` for a type nothing can follow.
- Logs (1.0.40, admin): `GET /api/logs/mail` (each message sent or not sent: recipient, subject, status, error; no text) and `GET /api/logs/requests` (each `/api` call: time, method, path without query, `caller_kind` user / token / none, `caller_id`, `caller_name`, address; not the answer's status). Newest first, 100 a page, `?before=`.
- How a call was answered (1.0.49): each `GET /api/logs/requests` row has `status`, the HTTP status of the answer (`0`: the caller went away first; `null`: a row from before 1.0.49). A call is logged when its answer has gone, also one refused before its route (401, 404).
- Same label (1.0.50): `GET /api/alerts` can hold `same-label` when a record type has a shipped field and a field of the install's own with one label in one list (a release brought the label). Rename or hide one of the two.
- More alerts (1.0.49): `GET /api/alerts` can hold `integration-stopped` (an Integration with Status Error: its name and Last error; set Status back to Active once the cause is put right) and `mail-not-sent` (the newest messages in a row that failed, with the reason).
- The install's address (1.0.49, admin): `POST /api/settings/install-address/check` with `{ "address": "https://…" }` (or no body for the stored one) answers `{ address, result, detail }`: `this_install`, `other` or `no_answer` (a server often cannot reach its own public address; not a fault by itself). Once `install_address` is set (`PUT /api/settings/system`), every mail link starts with it, the welcome, password reset and e-mail confirmation included.

### Pick lists (1.0.31)

- Every list a person picks from is alphabetical by what it shows: organizations, Locations, products and other records, users, record types, fields, pages, picklist values ("Other" last). Picklists that follow a process or sequence keep their order (`keeps_order`).
- Document kind offers Transaction, Estimate, Invoice, Bill. `quote` is hidden: records saved with it still read, save and convert; new work uses `estimate`.

### Records lists

- Every backend listing has filter chips, a column picker and name search ([state_listing_toolbar.md](../production/state/state_listing_toolbar.md)).
- `GET /api/records` filters: `type`, `parent_kind`, `parent`. Product and project shortcuts: `/api/products`, `/api/projects`.

### Operations

- Health and version: `GET /api/health` (also `time_zone`, `process_time_zone`).
- Backup: `npm run backup` (database, settings, optionally uploads; never the data key). Since 1.0.40 a run that succeeds deletes older backups in the same folder down to Backups kept (1: it replaces the last). Copy a backup elsewhere to keep it; `--keep N` for one run. Since 1.0.41 VBA runs the same command itself, nightly and on Back up now (above), and a run that fails keeps nothing.
- The server's text log is `.data/logs/server.log` (1.0.40), kept to the Server log limit. Read it there instead of asking where the process prints.
- Restarts, upgrades and what never to do: [operations.md](operations.md) and the [Ops Manual](../ops/BUSINESS_ADMIN_OPS_MANUAL.md).

## Printing (1.0.27)

Any record type can print to PDF, made on the server (no browser needed), so people and agents get the same file. Recipe: [printing.md](printing.md). Design: [state_printing.md](../production/state/state_printing.md).

- 1.0.30: the shipped Invoice, Estimate and Quote templates print the transaction's **Issuer** (`issuer_organization_id`), or the Primary Org when it has none (`or_own: true` on the organization block); the Packing Slip prints the organization its Ship from Location belongs to. Templates edited on an install are kept as they are.
- 1.0.31: two more shipped templates, **Production Run** and **Stock Receipt**. The Quote template is no longer shipped (Document kind Quote is hidden; an unedited one is archived when no Quote transaction exists).
- **The template maker** (1.0.28): Records Editor → **Print Templates**: every template by record type (**All record types**, 1.0.34) or one type's, with Origin (Shipped, Edited, Own); New Template, Edit, Duplicate, Archive or Delete, Reset to shipped. The maker has a blocks palette (drag or click), the page with header bands, body and footer bands, settings for the selection (a band's Shows on), How it prints, and Preview PDF of the unsaved draft for a real record. `GET /api/print-templates?type=`, `POST /api/print-templates/{id}/reset`, `POST /api/print-templates/preview`.
- **Print templates** are records of `print_template` (Records Editor → Print Templates; `GET /api/print-templates` lists every template, `?type=` one type's; 1.0.34): Prints (the record type), Order, **Use when** (a field equals a value; commas match any), Paper (Letter, A4, Legal), Orientation, Margins, Font (Helvetica, Times, or Hack, which prints most scripts), and a **Layout** (JSON). Archived templates are not offered.
- **Layout**: header and footer **bands**, each with **Shows on**: every page, first page, every page after the first, last page, or chosen pages (`"1, 3"`); and **body** blocks: text with `{field}`, `{page}`, `{pages}`, `{today}`; fields (label and value grid); organization (your own or a lookup's, with its Location address, phone, email and logo); lines table (chosen columns, totals); signature lines; page number; spacer; divider; columns side by side.
- **Long documents**: the lines table flows onto further pages and repeats its headings; Page n of N.
- **Values print as people read them**: lookups as names, picklists as labels, dates as "Nov 27, 2026", money in the record's Currency.
- **Routes**: `GET /api/records/{id}/print-templates` (the choices, the fitting one first); `GET /api/records/{id}/print` (`?template=`, `&download=1`); `POST /api/records/{id}/print` keeps the PDF in Documents & Photos. Errors: `NO_PRINT_TEMPLATE`, `NO_MATCHING_TEMPLATE`, `WRONG_TEMPLATE`, `PRINT_TEMPLATE_INVALID`.
- **Shipped templates**: Invoice and Estimate (Transactions, by Document kind), Production Run, Stock Receipt and Packing Slip (Shipments, with a Received by signature on the last page). A release updates a shipped template only while it is unedited; an edited one is kept, and Reset to shipped puts the release's version back. A deleted one comes back on the next start: archive it instead.
- **On screen**: the **Print** menu on an open record: template, Open PDF, Download PDF, Save PDF to Documents & Photos.
- Hats and project Gantts also print through the browser (Hats and Projects, above).

## Not built yet

Do not assume these exist. Do not build them without the Primary User. The full list of gaps, with ids and planned versions, is `docs/production/state/state_open_items.md` (in the GitLab checkout only).

- **Stock extras not planned**: first in first out, lots, serial numbers, expiry, purchase orders, stock per variant, automatic reordering ([state_stock.md](../production/state/state_stock.md) §14).
- **Scrap and yield on a run**: a failed print is recorded as more material Used; there is no separate scrap figure ([state_stock.md](../production/state/state_stock.md) §14).
- **Shipments, stock and print templates over Integrations**: they do not travel between installs. Integrations do not carry lookups, attachments, users or organizations ([state_integrations.md](../production/state/state_integrations.md) §3.9).
- **Integration extras**: a chain A → B → C, overlapping tokens during rotation, a held request for instant pulls, and adapters for third-party systems ([state_integrations.md](../production/state/state_integrations.md) §3.8, §3.9, §6).
- **Job costing extras**: a project's money split by currency (OI-69), or with each figure opening the records it adds up (OI-70); a line split across several bills; auto-creating vendor bills from the bill of materials; production costing (labour, machine time, electricity); flows and triggers as pipeline steps ([state_records_pipeline.md](../production/state/state_records_pipeline.md), L-1 to L-8).
- **Linked from and Clone on screen for flat list types** such as Records, Assets and Materiel (L-7). The API clone works on any record.
- **Allocated / Remaining shown only on bills**: invoices show them empty today (L-8).
- **Being told when a backup failed** (OI-51): the reason is on Settings → Data retention and in the server log only. Restoring a backup is done by hand on the server (Ops Manual §3.7).
- **The answer's status in the request log, and a log of page views** (OI-50).
- **Alerts sent by e-mail**: E-Mail Delivery serves account mail only ([state_layout_ui.md](../production/state/state_layout_ui.md)).
- **Receipts** (the customer-side analog of vendor Integrations): named only; no tab until tasked ([shape_business_admin.md](../production/state/shape_business_admin.md)).

## Keeping this page current

Every release that adds or changes a capability updates this page in the same change, as it updates the release notes ([RELEASE_NOTES.md](../ops/RELEASE_NOTES.md)): the record type, field behaviour, route, version and link. Remove a "Not built yet" line when it ships. Cite only routes listed in `src/lib/api/inventory.ts` and api_names in the catalog seed.
