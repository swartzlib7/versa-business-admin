# Versa - Business Admin — User Manual

**Product:** Versa - Business Admin (VBA)  
**Audience:** Staff who **use** VBA after it is installed — Administrators and members working in Records, Organization, Environment, Statistics, Settings, and the public site.  
**Status:** §4 Statistics, §7 Page Builder, §8 Assets, documents and mileage, §9 Jobs, estimates, invoices and bills, §10 Integrations, §11 Printing, §12 Stock, §13 Related records and Schedules and §14 What is hidden, and why are written. Sections 1–3, 5 and 6 stay planned.  
**Ops (install / configure / maintain / enhance):** [`BUSINESS_ADMIN_OPS_MANUAL.md`](BUSINESS_ADMIN_OPS_MANUAL.md)  
**Implement / enhance (forms, listings, twin, deploy):** [`WORKING_WITH_VBA.md`](WORKING_WITH_VBA.md)

This file is the staff how-to. It is **not** the Versa AGi agent/operator Ops Manual.

Agents and operators who install or upgrade VBA stay in the Ops Manual and the host skill `business_admin`.

Terms in this chapter match Glossary → **Page Builder**.

## Planned sections (TBD)

1. Sign in and roles (Admin vs member) — link out to Ops §1.5 for the operator detail  
2. Operator chrome (zones, listings, Records Editor)  
3. Organization, Collaboration, Environment  
4. Statistics — written below  
5. Settings (Modes, Appearance, E-Mail Delivery, API). Appearance is your staff theme on this device  
6. Public homepage (as a visitor)

## 4. Statistics

Sidebar → **Custom Records** → **Statistics**. A statistic is one thing you count over time, such as parts produced a day or letters out a week. Each statistic has one graph.

A statistic has two parts:

- **Header**: its settings (name, scale, frequency, target).
- **Values**: one number per step, such as one per day.

The header decides which steps exist. You only ever change the values.

### Make a statistic

Click **New Record**. The form has the same four sections as Edit.

| Section | Field | What it means |
|---------|-------|---------------|
| **Statistic** | **Name** | What you count |
| | **Series mode** | **Dynamic Series** starts a new period when the current one is full. **Single Series** keeps one period only |
| **Scale** | **Scale Name** | The unit, printed up the left side of the graph (optional) |
| | **Scale Low** / **Scale High** | The lowest and highest value you expect in one step. Values outside them are refused |
| | **Scale Division** | The gap between the numbers up the left side. Typing Scale High fills in a suggestion while this field is empty. Your own value is never replaced |
| **Frequency** | **Frequency type** | How often you count: Hour, Day, Week, Month, and so on |
| | **Frequency start** | Worked out from Start datetime and Frequency type. Read-only |
| | **Frequency quantity** | Steps in one period. Day × 7 is a week of days |
| | **Start datetime** | When the first step starts. It defaults to now |
| | **Time zone** | The zone Start datetime and the steps are read in, picked from the list (grouped by region), such as America/New_York. A new statistic takes the install's (Settings → Modes). Changing it moves the statistic's values to that zone's days |
| | **Period target** | The quota for one whole period, such as 98 parts a week (optional) |
| | **Target per Day** (or Week, Month…) | Period target ÷ Frequency quantity (98 ÷ 7 = 14). Read-only |
| **Audit** | **Created By** / **Last Modified By** | Filled in for you |

The Spatial Twin draws the graph while you fill in the form. Click **Add to table** to save. The first period's steps are created empty, ready for values.

### Open, view and edit

- **Click a row** to open it. Click it again to close it.
- **Edit** on the row (or in the open header) changes the header. **Cancel** leaves the row open.
- The **Graph** radio at the start of a row shows that statistic in the Spatial Twin without opening it.

### Enter values

Open the statistic. The values card under the header has two views. Switch with **Table** | **Enhanced UI** at the top of the card. VBA remembers your choice on this browser.

| View | How it works |
|------|--------------|
| **Table** | One row per step, with the step (e.g. Mon), its Stamp, and a **Value** box. Type in the box, then press **Enter** or click away to save. **Esc** undoes your typing. Filter, Columns and the column headings sort and filter as on every listing. **Add row** adds a step: pick it from the list and enter its value. The **trash** icon at the end of a row deletes that row, after you confirm |
| **Enhanced UI** | Every period in the table, one under the other, each headed with its dates (and Met, Short and Needed when a Period target is set). One box per step, labelled like the graph, with the step's date and time under it. **Enter** saves and moves to the next step, into the next period after the last step. The box with the colored outline is the next empty step. A **dashed** box is a step with no row (for example one you deleted): typing a value adds the row |

Every value box has **up and down arrows**:

- Click an arrow to go up or down one step.
- Hold an arrow to keep going.
- Press an arrow and drag up or down to change the number quickly.
- The Up and Down keys work too. Hold Shift to move ten at a time.

**0 and empty are different.** 0 is a value: it counts toward Met and is drawn at the bottom of the graph. An empty step is a gap: it is not drawn, and the catch-up pace starts after the last filled step.

To **clear** a value, click the **trash** icon at the top right of its box in Enhanced UI (only boxes with a value have one). In Table, empty the Value box and press Enter. The step stays, empty.

To **delete** a row (a step entered by mistake, or a period you do not want), use the trash icon on that row in **Table**. The step and its value are removed. Use **Add row** to put a step back.

In Enhanced UI, "Saved …" and any error (such as a value outside the scale) show in the card header, so the boxes never change size.

**Periods.** With **Dynamic Series**, filling the last step of a period opens the next period: Enhanced UI shows it as a new set of dashed boxes at the bottom. Values typed there belong to that next period, not the first one. With **Single Series**, there is one period only.

While you type in Enhanced UI, the Spatial Twin shows the period you are in and redraws as you type.

Values can also come from a script through the capture API. See the Ops Manual for the endpoint and sign-in.

### Fed from records

A statistic can fill its own values from other records, for example **monthly business miles** from the Vehicle Mileage Logs (§8). Open the statistic, click **Edit**, and fill in the **Source** section:

| Field | What it means |
|-------|---------------|
| **Source record type** | The "Header and lines" type to read, e.g. Vehicle Mileage Logs |
| **Source record** | One record of that type (one vehicle's log), or empty for all of them |
| **Date field** | The field with the date: a lines field, or a field of the record itself (listed under **Record fields**), which every line of that record shares. Each line counts in the step its date falls in |
| **Value field** | The lines field to total per step, e.g. Miles. Empty counts the lines instead |
| **Only lines where** / **equals** | Optional. Only lines where this field matches, e.g. Business use is ticked (`true`). It can be a field of the record, e.g. only lines of records whose Status is `shipped`. Several values separated by commas match any of them: `shipped, delivered` |
| **And only where** / **also equals** (1.0.32; the label was a second "equals" until 1.0.50) | Optional. A second condition; a line counts only when both hold, e.g. Status is `shipped, delivered` **and** Product is the boot |

**Units shipped, ready-made:** choose Source record type **Shipments** and leave Date field and Value field empty. On save they fill in: the Shipped quantities, dated by each shipment's Ship date, only for shipments that are Shipped or Delivered (§9, Shipments). Since 1.0.33 the quantity counted is in the product's **stock unit** (Value field **Shipped (stock unit)**): "1 box" of a product that comes in boxes of 10 counts 10. A line with no product counts the quantity typed. The shipment's own **Units shipped** total counts the same way.

Save. The values appear straight away and update whenever those records change. A step between two steps with data shows 0. While a statistic is fed from records its values card is read-only. Clear Source record type to enter values by hand again.

### Read the graph

The Spatial Twin (right side; on a phone, the **Spatial twin** tab at the bottom) shows the statistic you picked.

| On the graph | Meaning |
|--------------|---------|
| Plain line and dots (text color) | Your values. A blank step leaves a gap |
| Blue line, **T** number | Target per step |
| Orange dashed line and circles | What each remaining step needs to reach the Period target. Shown on the period still being filled in. If it is above Scale High it stays at the top edge with its number |

Under one graph, four boxes show:

- **Quota**: the Period target.
- **Met**: the total so far. A blank step between filled steps counts as 0.
- **Short** (or **Over**): how far you are from the quota.
- **Needed**: the amount per step for the steps that are left.

**1 / 2 / 4 / 8 / 12** shows that many periods at once. **‹ ›** page through them. **Lightbox** opens the graph full screen.

The app draws the statistic; it does not judge it. Reading the trend is up to you.

Page Builder Statistics Cells draw the same graph on visitor pages (§7).

## 7. Page Builder

Sidebar → **Page Builder** (`/page-builder`). Site chrome that used to sit under Settings lives here.

### Tabs (left to right)

| Tab | What you do |
|-----|-------------|
| **Branding** | Name, color, logo, Headline (Brand / Logo / Cycle Strip). Headline is the visitor footer title. Cycle Strip is the six homepage steps (number, label, description, on/off). It is not a record |
| **Canvas** | Compose visitor pages, make Elements, and list Rendering Drivers |
| **Menu** | **Operator** sidebar items, or **Public** header/footer links. Off hides the item and turns the route off. Settings stays on |
| **Sky Animation** | Visitor sky. It stays as first rendered until a full page refresh |

### Canvas

| Sub-tab | What you do |
|---------|-------------|
| **Configuration** | Primary Canvas URL is `/` (slug locked). Its Label is editable and paints on the visitor Home link. Extra canvases are `/p/{slug}`. Plus on an empty Cell lists the Active Elements (icon, record type, name) and places the one you pick. The bar under the Row then shows that Cell's Element by name, with its record type and driver, and how it is displayed there: **Render output** (when the driver has more than one) and, for statistics, **Page** and **Pagination on display**. These settings belong to the Cell: the same Element can be shown differently in another Cell. **+ Add row** starts Off named `__blank__` — rename it before you can turn it On. Remove uses the same confirm as listings. Columns are 1 through 8. The toggle will not drop a column that already has an Element. X on an empty column removes it and lowers the count by one |
| **Elements** | Which records a driver shows: the driver, the selection, and the record or filter. Nothing about display. Select an Element to preview it; when its driver has more than one Render output the preview has a switch, which stores nothing. An Element that is not **Active** paints nothing. An Element a Cell still uses cannot be deleted |
| **Rendering Drivers** | How records of one type are painted. One driver per record type. **Code key** and **Record type** are locked: they are what the product code paints. The Render outputs are in the code too. **Status** Active is required for Canvas use; leaving Active while Elements use the driver asks you to confirm, and their Cells then paint nothing. ID is auto and sits at the bottom. No Primary Org |

A Cell that shows a Pages record chooses a Render output. **HTML block** paints the body. **Record card** paints the page title and body inside a card.

### Drivers and what they paint

| Driver | Render outputs | Shows |
|--------|----------------|-------|
| **Page header** | HTML block, Record card | One Pages record |
| **Statistics header** | Grid 1, 2, 4, 8, 12 | One statistic's graph, with its target line and catch-up pace when it has a Period target |
| **Location** | Location Card, Location with Map | One location |
| **Integration** | Table | Integrations with their vendor and logo |
| **Schedule** | Board | Schedules on a month calendar (this month, then any later months with custom or one-time dates) |
| **Inspections & Reports** | Table | Inspections and reports |
| **Project** | Table, Cards, **Gantt** | Projects. **Gantt** draws each project's tasks on a timeline, as on the staff Projects screen |
| **Transaction** | **Job and money** | One estimate or invoice: the estimate it came from (or the invoice made from it), the vendor bills its lines are matched to, the lines (unit cost, markup, price, actual cost, variance) and Subtotal, Cost, Margin, Margin % |
| **Asset** | **Asset card** | An asset's details, the names of its documents (visitors can't open them), and its latest vehicle mileage log with the latest trips |
| **Organization board** | **Divisions and records** | The seven divisions as columns, each with its hats (and who holds them), records, and, under Distribution, customers |
| **Contact** | Sign-up form | An email sign-up that saves a public Contact |

A visitor page shows whatever its Elements select, to anyone. Before binding **Transaction**, **Asset** or **Organization board** on a public canvas, check that those records may be public.

### Elements: One, Filter, All

An Element picks the records its driver paints: **One** record, **All** records of the type, or **Filter**: only records that match every condition in its Filter. The form offers only what the driver paints: Page header, Statistics header, Location and Transaction take **One**; Organization board takes **Filter** or **All**; Contact (the sign-up form) takes **All**; the others take any of the three. In the Filter, each condition picks one of the record type's own fields (for an Organization board: Name, Status, ID, External ID, Created, Last modified), a comparison and a value. Stored, the Filter is JSON. Example, sample records only:

```json
[{ "field": "external_id", "op": "starts_with", "value": "ba_sample:" }]
```

`field` is a header field, or `name` / `status`. `op` is `eq` (the default), `ne`, `starts_with`, `contains`, `empty` or `not_empty`. Text matches ignore case. An empty Filter matches every record.

### Site menu

Each canvas has a **Site menu** toggle next to **Menu**. Off hides the site's top menu (the Primary canvas rows and the public links) on that canvas's page; Home, the canvas list and the canvas's own sub-menu stay. It is on by default, including on the Demo canvas.

### Row heading

Under a Row's height settings, **Row heading (visitor page)** adds text above the Row's Cells: a **Kicker** (small label), a **Headline**, a **Lead line**, and a **Note** (for example "Staff edit this in Executive → Projects"). Leave all four empty for no heading.

The component gallery is **Glossary → UI Components**, the tab after Org Board. `/ui-components` opens that tab.

Pages and Statistics records stay **Custom Records** (sidebar, above Records Editor). Inspections & Reports stay **Faculty → Communications**. Contacts stay **Distribution → Contacts**. Page Builder binds and paints those records; it is not their listing home. Cycle Strip is edited under Branding, not as a Custom record.

### Row height

Each visitor Row is one screen tall so the next control sits at the bottom, unless **Use** is **Fit content**: then the Row is as tall as what it shows.

| Control | What it changes |
|---------|-----------------|
| **Builder** drag | Height of the Cells on the Page Builder screen only |
| **px** / **viewport %** / **Use** | Height of the Cells on the visitor Page |

Pixels taller than the screen are cut down to that screen. A viewport percent is a share of the screen and is not cut again. Those two choices will not match each other. That is expected.

On a phone, a Row with several columns shows them one under the other. A pixel or viewport height then applies from desktop width up; on a phone each Cell gets a minimum height instead, so stacked Cells never overlap.

**Element configuration** under the Row starts collapsed. It opens and closes, and stays spaced below the bar either way. Statistics Cells set Grid (1, 2, 4, 8, 12), Page, and Pagination on display. Grid 8 is four columns by two rows. The date under each graph is that period’s start.

### The Demo canvas

With **Settings → Modes → Demo with Sample data** on, the visitor page `/p/demo` is a guided tour built from the sample records: Overview, Organization, Projects, Jobs and money, Statistics, Assets, Schedules, Knowledge and Contact. Every section says where staff edit those records. Its Elements use the sample-only Filter, so records you add yourself don't appear there. Open it from Page Builder → Canvas → **Demo**, or from the visitor menu.

Sample records are ordinary records: open the Bracket invoice, the van or the Board rollout project and change them, and the tour shows the change. Turning Demo off deletes every sample record, the van's files and the Demo canvas. Your own records, canvases and Primary stay.

When a Driver or Render output changes, update this chapter and Glossary → Page Builder.

## 8. Assets, documents and mileage

### Assets

Sidebar → **Organization** → **Treasury** → **Records, Assets and Materiel**. Besides Name, Status, Description and Notes, an asset has:

| Field | Use |
|-------|-----|
| **Asset category** | Vehicle, Equipment, Computer, Furniture or Other (edit the list in Records Editor → value set `asset_category`) |
| **VIN / Serial number** | The identifier to search by |
| **Purchase date**, **Purchase price**, **Business use %** | What the tax records need |
| **Current odometer**, **Next service due** | Kept up to date at each check-in |
| **Documents & Photos** | The paperwork (see below) |

### Documents & Photos (Attachments)

An Attachments field holds up to **10 files of up to 20 MB** each: PDF, Word, Excel, CSV, text, ZIP and pictures (including iPhone HEIC). Click **Add files** and pick one or more.

- Pictures show as a small thumbnail; other files show an icon with the name and size.
- Click a file to open it. PDFs and pictures open in the browser; other files download. The download arrow always downloads.
- The **×** removes the file from this record. The stored file is kept for a while, so cancelling the edit loses nothing. A file that no record uses any more (it was removed, or its record was deleted, and no copy of the record has it) is deleted once it is 30 days old (1.0.40; an admin can change the number of days in Settings → Data retention).

Since 1.0.23 the same **Documents & Photos** field is on Transactions, Contacts, Projects, Policies, Hats, Products, Services, Sales, Promotion & Marketing, Inspections & Reports, Staff, Messages, Reviews, Examinations, Certifications & Awards, Knowledge, Events, Locations, Schedules and Vehicle Mileage Logs, and on every organization (vendors, customers, partners, branches, your own), usually at the end of the form.

Admins can add more file types in Records Editor → value set `file_mime`, and add an Attachments field to any other record type (data type **Attachments**).

### Vehicle Mileage Logs

Sidebar → **Custom Records** → **Vehicle Mileage Logs** (moved from Treasury in 1.0.16). Each log links to its vehicle in Treasury → Records, Assets and Materiel. Keep **one log per vehicle per tax year**.

1. Click **New Record**. Fill in the **Log** section: Name (e.g. Ranger 2026 log), **Vehicle** (picks from Records, Assets and Materiel), Tax year and Starting odometer.
2. Open the log and add a line for each trip or day: Date, Start / End odometer (optional), **Miles**, **Business use** (tick for business), **Business** (which organization the trip was for) and **Purpose / destination** (who, where and why, as the tax authority asks).
3. The **Totals** section works itself out on every save: **Total miles**, **Business miles** and **Business use %**.

Monthly odometer readings can go in as lines too, so the log keeps a reading even in a month with few trips.

### Summary fields

Total miles and the other totals are **Summary** fields. An admin can add one to any "Header and lines" type in Records Editor (data type **Summary**): choose the total (sum, count, smallest, largest, average), the lines field, optionally only lines where a field matches, or show it as a percentage of another Summary field.

### Quick entry by an agent or script

An agent can add a trip without opening the screen: `POST /api/records/<log id>/lines` with `{ "data": { "trip_date": "2026-11-19", "trip_miles": 42, "trip_business": true, "trip_purpose": "Client visit" } }`. The totals and any statistic fed from the log update at once. Settings → API lists every endpoint.

## 9. Jobs, estimates, invoices and bills

A job runs: **customer → project → estimate → invoice**, with the parts bought from vendors on **bills**. Each record stays in its own zone and links to the others.

| Record | Where | Links to |
|--------|-------|----------|
| Customer, Vendor | Collaboration (organizations ticked Customer or Vendor; one can be both, §16) | — |
| Project | Organization → Executive → **Projects** | **Customer** |
| Estimate, Invoice, Bill | Organization → Treasury → **Transactions** (Document kind) | **Project**, Counterparty (customer or vendor) |

### Estimate with a bill of materials

1. Treasury → Transactions → **New Record**: Document kind **Estimate**, Counterparty = the customer, **Project** = the job.
2. Open it and add a line per part: Description, Quantity, **Vendor**, **Unit cost** (what the vendor charges you, their tax and shipping included) and, if you like, **Markup %**.
3. **Unit price** works itself out: Unit cost × (1 + Markup %). Type a price instead and yours stays. **Line total** is Quantity × Unit price, unless you type one. **Line cost** is Quantity × Unit cost.
4. The header shows **Subtotal** (the line totals), **Cost total** (the line costs), **Margin** and **Margin %**. **Amount** is Subtotal + Tax.

Values update while you type and again when you save.

### Convert to invoice

When the customer approves, open the estimate and click **Convert to invoice**. VBA copies it into a new draft **Invoice** ("Bracket estimate" becomes "Bracket invoice") and marks the estimate **Converted**. The customer's prices are now fixed on the invoice.

An estimate that came from Wave (it has an External ID) can't be converted in VBA; convert it in Wave.

### The vendor's bill

When you order, enter what the vendor actually charged: Treasury → Transactions → **New Record**, Document kind **Bill**, Classification Disbursement, Counterparty = the vendor, the same **Project**, and the **Amount** (their tax included). Lines are optional.

Then open the **invoice** and, on each line the bill covered, pick it in **Vendor bill**. **Actual cost** (this line's share of the bill) starts at the line cost; change it when the bill differs. **Variance** shows Actual cost − Line cost.

The bill shows **Allocated** (the shares taken so far) and **Remaining**. VBA refuses a save that would take a bill past its total ("PrintParts bill 4471 has 1.50 left to allocate…"), and you can't lower a bill's Amount below what is allocated. One bill can cover lines on several invoices.

### Clone

**Clone** (next to Edit, on any record) makes a "Copy of …" with all its lines, ready to edit: a project for a repeat job, last month's bill, an invoice for a similar order. A copied transaction starts as a draft, and its lines are not linked to any bill.

### Money on a project

An open project shows **Money** above Linked from (1.0.46): four figures, worked out from the records that name the project each time you open it. Nothing is typed in.

| Figure | What it is | Read from |
|---|---|---|
| **In** | What customers were invoiced for this project | The project's invoices, Amount |
| **Out** | What others charged you for this project: postage, boxes, a contractor, labour | The project's bills, Amount |
| **Made** | What it cost to make the goods for this project: the materials taken out of stock, at their cost, and a run's extra costs | The project's production runs, Total cost |
| **Net** | What is left | In less Out less Made |

Under each figure is the number of records it adds up and what it reads. An invoice or a bill counts from the day it is written, paid or not. An estimate counts in nothing.

**Which records make up a figure (1.0.50).** Click **In**, **Out** or **Made**: the block lists the records that figure adds up, largest first, with their record type and amount (the first fifty). Click the figure again to close the list.

**More than one currency (1.0.50).** Amounts in different currencies are not added together. When the project's records are in more than one currency, a line says so and the block shows one set of four figures per currency. A transaction with nothing in **Currency** counts in that field's default (USD unless you changed it in Records Editor), which is what the form fills in. A production run has no currency of its own: its cost counts with the one currency the project's transactions are in, and under **No currency named** when they are in two or more. VBA does not convert between currencies.

**Net is the project's own result, not the profit your accountant reports.** It holds no rent, no software and no tax: nothing that is not on a record naming the project.

**A bill goes into stock or into Out, never both.** When you press **Receive stock** on a bill, a Stock Receipt names that bill: the bill bought stock, and its cost reaches the project as Made when a production run uses that stock. Once that receipt is **Received**, the bill is left out of Out whole, and a line under the figures says which bill, how much and why. While the receipt is still a Draft the stock has not come in, so the bill stays in Out (1.0.50; before, a draft receipt already took the bill out and it counted nowhere). When a vendor's paper holds both materials for stock and postage for the job, enter it as two bills.

To put the right records on a project:

- **An invoice or a bill:** pick the **Project** on the transaction.
- **A bill for boxes or postage:** also pick the shipment in **Cost of shipment**. The shipment then lists its bills under Linked from, with their total.
- **A production run:** pick the **Project** on the run (Organization → Production → Production Runs).

The block appears once the project has an invoice, a bill or a production run. The four words are in the Glossary, section "Money on a project".

### Linked from

Under an open record, **Linked from** lists the records that point to it. On a project: its estimates, invoices and bills, with totals per kind (estimate, invoice, bill), so quoted and actual cost sit side by side, and its production runs with their total cost. On a bill: the invoices whose lines it covers. On a shipment: the bills that name it in Cost of shipment.

A total shows for record types that name an amount field: Transactions (Amount) and Production Runs (Total cost). When the records of a group are in more than one currency, each kind has one total per currency, with the currency beside it (1.0.50). A Custom Record type names its own in Settings → Records Editor → Record Types → the type → **Money**.

### Paying people (1.0.47)

For someone who works for you by the hour, the day or the job and sends no invoice.

**1. The payee.** Collaboration → **Vendor** → the person (tick **Person organization**). Fill in what you know:

| Field | What goes in it |
|---|---|
| **Payee kind** | Contractor, Contractor abroad, Employee or Family employee |
| **Tax form** | The name of the form they gave you, as you type it |
| **Tax form status** | Missing, Not needed or On file. Attach the signed form under Documents & Photos |
| **Rate**, **Rate per** | What you agreed: an amount per Day, Hour or Job. A note for you; a bill's lines hold what was really paid |
| **Paid by** | Bank transfer, Cash, Check or Transfer service |
| **Withhold %** | The share you hold back from each payment. Leave it empty when nothing is withheld |

The four pick lists are yours to change (Settings → Records Editor → Picklist).

**2. The payment is a bill.** Treasury → **Transactions** → **New Record**: Document kind **Bill**, the payee as **Counterparty**, the **Project** when the work was for one (it then counts in the project's Out), **Period from** and **Period to**, and one line per piece of work: what was done, the quantity, the **Unit** (h or day), the rate. A line needs no product.

**3. The voucher.** Open the bill → **Print ▾** → **Payment Voucher**: the payee, the period, the work, the total, and a line for the payee to sign. **Save PDF to Documents & Photos** keeps a copy on the bill.

**4. When it is paid.** Fill in **Paid date** and **Payment reference** (the number the bank or the transfer service gave).

**Withholding.** When the payee has a **Withhold %**, a new bill for them fills in three fields by itself when it is saved:

| Field | What it holds |
|---|---|
| **Withhold %** | The payee's percentage, copied onto the bill. Type another one, or 0, to use that on this bill only |
| **Withheld** | Amount × Withhold % ÷ 100, to the cent. Type another amount and it stays; clear it and it follows the percentage again |
| **Paid out** | Amount less Withheld: what the payee receives |

A bill keeps the percentage it was written with when the payee's changes later. A bill written before the payee had a percentage stays as it is, also when you save it again to mark it paid; type the percentage on that bill if it should have one. With no percentage the three fields stay empty. VBA holds no tax rule and files nothing: the percentage is the one your accountant gave you.

**What each payee was paid in a year:** Transactions → **Totals** (next section) → Group by **Counterparty**; Total **Amount**, **Withheld**, **Paid out**; Only where **Document kind: Bill** and **Paid date: 2026**; Show beside **Payee kind** and **Tax form status**. The table shows who has no form on file.

### Totals on a list (1.0.47)

Every list of records has a **Totals** button beside Filter. It adds up the records of the list by one of their fields.

| In the dialog | What you choose |
|---|---|
| **Group by** | The field that makes the groups: a pick list, a linked record, a text field, a tick, or a date (then also by **year**, **month** or **day**) |
| **Total** | Up to six number or amount fields to add up. With none chosen the table counts the records |
| **Only where** | Conditions the records must all meet: a field and a value. For a date type a year (2026), a month (2026-03), a day (2026-03-15) or a range (2026-01-01..2026-03-31) |
| **Show beside** | When the group is a linked record: up to four fields of that record, shown next to its name |

**Show totals** fills the table: one line per group with the number of records and each total, records with nothing in the group field as **(none)**, and a last line for **All**. **Download (CSV)** saves the table. Your last choice is kept per list in your browser.

Totals count every record of the list, whatever the list's Filter shows: the Filter finds records that match any of its chips, and a total needs conditions that all hold, so the dialog has its own. Amounts in different currencies are added as they stand.

### Shipments

Organization → Production → **Shipments** records what left in boxes for a customer, with the packing details a packing slip needs.

**From an invoice:** open the invoice (Treasury → Transactions) and click **Create shipment**. VBA makes a **Draft** shipment and opens it:

- the invoice's product lines, each with **Ordered** (the invoice quantity), **Shipped before** (on this invoice's earlier shipments), **Shipped** (what is still owed) and **Backordered** (Ordered − Shipped before − Shipped)
- **Customer** from the invoice, **Ship to** its Primary address (the Location with **Primary address** ticked for that customer, or its only Location; §13), **Ship from** your own address, and the invoice's **Project**
- a **Shipment number** (SH-0001, SH-0002 …), given by VBA and never typed or changed

Lines without a product (freight, labour) are left out; if no line has a product, every line with a quantity is shipped. A line ticked **Information only (not shipped)** is never shipped (see below).

**Shipping in parts:** lower **Shipped** on the lines that don't fit, and put each line's **Box** number. Backordered shows what is left. The next **Create shipment** on the invoice offers only that. When every line is on a shipment, VBA says there is nothing left to ship. Shipped before counts the invoice's earlier shipments, whatever their status, and is worked out again each time a shipment is saved.

**Then:** set **Status** as it goes (Draft → Packed → Shipped → Delivered), with **Ship date**, **Carrier**, **Tracking number**, **Boxes**, and on arrival **Delivered date** and **Received by**. Keep the carrier's receipt or a photo of the boxes in **Documents & Photos**. **Ship to** offers only the Customer's Locations.

**Packing slip:** on the shipment, **Print ▾** → Packing Slip → Open PDF, or Save PDF to Documents & Photos to keep the copy that went in the box (§11).

A shipment can also be made by hand (**New Record**). The invoice lists its shipments under **Linked from**, and a Units Shipped statistic can follow them (§4, Fed from records).

**What it cost to send (1.0.46):** enter the carrier's or the box supplier's charge as a bill (Treasury → Transactions, Document kind Bill), pick the **Project**, and pick this shipment in **Cost of shipment**. The shipment lists those bills under **Linked from** with their total, and the project counts them as Out (§9, Money on a project). A shipment has no cost field of its own, so several bills can be for one shipment.

**Shipping takes stock out (1.0.30):** setting a shipment to **Shipped** takes its stocked products out of the **Ship from** Location (§12, Stock going out).

### Invoice what you ship

Put on the invoice what the customer receives: parts sold as parts are lines of parts; an assembled product is one line of that product, and its parts are used up by the production that made it, not by the shipment. Then Create shipment, the packing slip, Units Shipped and stock all count the same thing.

**To show the parts of an assembled product on its invoice,** add a line per part with its quantity at a price of 0 and tick **Information only (not shipped)** on it. The line prints on the invoice; it never goes onto a shipment and never takes stock out. The line of the assembled product carries the price and ships.

### Correcting an invoice after it has shipped

When an invoice turns out to list the wrong things (parts where the assembled product shipped, say), correct the invoice and let the shipment follow it:

1. **Set the shipment's Status back to Draft.** That puts its stock back.
2. **Correct the invoice:** replace the wrong lines with the right ones (for an assembled product, one line at the sum of the part prices, so the total stays the same). If the invoice came from another system (it has an External ID), correct it there and let it come across.
3. **On the shipment, click Take the lines from the invoice again.** Its lines are replaced with what the invoice now owes. Check **Shipped** and the **Box** on each line.
4. **Set the shipment to Shipped again.**

VBA guides you: removing an invoice line that a Shipped or Delivered shipment was made from is refused, with these steps in the message; and a shipment whose lines no longer match its invoice shows a notice at the top with the steps. If the customer already has the invoice, send the corrected one under the same number.

### Formulas and calculated defaults

The calculations above are ordinary fields an admin can add to any record type in **Records Editor**:

- **Formula** field: always calculated, read-only. Uses fields of the same header (or the same line), numbers, `+ - * /`, brackets, comparisons (`= <> < > <= >=`) and `SUM`, `ROUND`, `MIN`, `MAX`, `IF`, `FIRST`. Example: `IF(subtotal > 0, ROUND(margin / subtotal * 100, 1), 0)`. `IF` with two parts (1.0.47), `IF(withheld > 0, amount - withheld)`, leaves the field empty when the condition is false.
- **Calculated default** on a Number or Currency field: the field follows a formula until someone types a different value; clear it to follow again.
- **Taken from the record in** (1.0.47) on a text, number, currency, date, pick list or tick field: pick a lookup of the same record and name a field of the record it links to. The field takes the linked record's value (a bill's Withhold % from its Counterparty) when a new record is saved with it empty, when a linked record is picked (another one only while nobody typed over the value), and when someone clears it. A typed value stays. A record that already exists and is saved with the field left empty is not changed. **Only when** limits it to records where one of their own fields holds a value (Document kind equals bill). A field has either this or a calculated default, not both.
- **Summary** field: totals a lines field on the header (§8).
- **Required**: the field must be filled. The forms ask for it, and from 1.0.28 every save does, including agents and scripts: a new record must fill it, and an existing one can't be saved with it emptied (records saved before it was Required still save).
- **Number automatically** on a header Text field: VBA gives each new record the next number when it is first saved, prefix + the number padded to the digits you choose (Shipments: `SH-`, 4 digits). The number is the record's identity: nobody can type or change it, on screen or through the API. Two people saving at once never get the same number, and a deleted record's number is not used again. Clone takes the next number. Turning it on for a field that already has values keeps them; records saved before without a number stay without one.
- **Show as column in the records list** on header fields of a Header-and-lines type: the list of records shows only those columns (Shipments starts with eight). With none chosen it shows every header field. Each person can still add or hide columns with **Columns**.
- **Show as column in the records list** on the fields of a plain list type (1.0.50): the list opens with the fields that have it, Name first. With none chosen it opens with its first four fields, as before.
- **Only offer records where…** on a Lookup field: e.g. Vendor bill on a stock receipt offers only transactions whose Document kind is Bill. (Until 1.0.52 the Vendor fields used it to offer only organizations of type Vendor; from 1.0.53 they offer every organization, the Vendors first, §16.) Instead of a fixed value, **or equals this record's field** compares with another field of the same record: a lookup on Transactions, Only offer records where `document_kind`, or equals this record's field, offers only records whose Document kind is this record's. **Or only records joined by** (1.0.51) offers the records a bridge joins to the organization or record in this record's field: Ship to on a shipment has **Organizations here** chosen and **or is joined to this record's field** `customer_org_id`, so it offers only the chosen Customer's Locations. Choose it in the field's Edit form (it lists the kinds of bridge the looked-up type has). Until the field it reads is filled in the list says **Pick Customer first**, and changing it clears the pick. A save (on screen or through the API) that holds a record the filter does not offer is refused with the reason.

A statistic can graph money too: in its Source section choose **Read from: Records**, Source record type Transactions, Date field Date, Value field Amount, Only lines where Document kind equals `invoice` - invoiced per month (§4).


## 10. Integrations between installs (1.0.20)

An **Integration** links this install with another system. Today the other system is another VBA install, for example your office install and your public site. Everything lives under **Collaboration → Vendor**: **Credentials**, **Integrations** and **Exchange**.

### Push or pull

| Direction | Mode | What happens |
|---|---|---|
| Send | Push | This install sends changes to the other one, as they happen |
| Receive | Push | The other install sends changes here |
| Send | Pull | The other install asks this one for what changed |
| Receive | Pull | This install asks the other one, every so often (**Every (seconds)**) |

Use **pull** when the install that wants the records has no public address (an office install can pull from a public site; the public site cannot reach the office).

### Set one up

1. On the install that will be **called** (it receives pushes, or answers pulls): make a **Credential** with Auth type **Access token**, then press **Issue token**. Copy the token: it is shown once. Make an **Integration** with the right Direction and Mode, pick that Credential, and add a line per record type.
2. On the install that **calls**: make a Credential with Auth type **Access token** and Configuration `{"token": "<the token>"}` (it is stored encrypted and shows as `••••••`). Make the matching Integration: the other Direction, the same Mode, the other install's address in **Partner address**, that Credential, the same record types.
3. Push: press **Resend all** once on the sender, so what already exists goes across. Pull: the first pull fetches everything that matches.

### Which records go across: filters

Each line of an Integration names one record type and has a **Filter**: conditions that must all be true. No conditions means every record of that type.

- **equals**, **is not**, **contains**, **starts with**, **is empty**, **is not empty**
- **is one of**: a list separated by commas, on any field, IDs included, for example to send four named statistics
- **on or after**, **before**: dates, including **Created** and **Last modified**

On a receiving Integration the filter decides what is kept; anything else is listed in Exchange as *Skipped (filter)*.

### What you see

- **Exchange**: for each record and statistic value that went out or came in, up to three rows (1.0.40), and what happened: OK, Skipped, Pending (will try again) or Error (with the reason).
  - **Create**: the first time the item went across. Once it is OK this row stays as it is.
  - **Update**: the latest change after that. Each new change replaces what this row showed; **Last modified** says when.
  - **Delete**: the item was deleted at the source.
  - Exchange is not a history: it shows the first and the latest exchange of each item, not every one between. **Resend all** and **Pull everything again** add no rows.
- On the Integration: **Last run**, **Last result** (what was sent; for a pull, the window it asked about and how many records were new, so you can see it move forward even when nothing changed), **Last error**, **Run now**, **Resend all** (push) or **Pull everything again** (pull). After five failed sends in a row, or if the other install refuses the token, the Integration switches itself to **Error** and keeps everything waiting. Fix the cause and set it back to **Active**.
- A record that came from an integration says **Kept in step by an integration**: the other install wins, so changes you make here are replaced on the next sync.
- **A delete on the other install never deletes your copy.** The copy says **Deleted at the source on …** and stays. A deleted statistic value stays too.
- Statistic values never land on the wrong day: if someone changed the copy's Frequency or Start, values are refused (Error, "Header settings differ"); **Resend all** on the sender puts the copy right.

### Run an integration on a Schedule (1.0.35)

An integration has two timers, and one rule decides which applies:

- **On a Schedule**, it runs at the Schedule's times. Its own **Every (seconds)** is used only to try again after a run that failed.
- **On no Schedule**, it runs on its own **Every (seconds)**, as before.

Open the Integration: its **Related** box says which applies, and when the next run is. To put it on a Schedule, see §13.

### Tokens

- A token is shown once. To replace it, press **Issue token** again: the old one stops at once, so paste the new one on the other side straight away.
- To stop a token, set its Credential's Status to **Archived**.
- Each token acts as a **System** account (Users → System). It never signs in; what it writes is recorded under its name.
- A script that posts statistic values uses a token too (`Authorization: Bearer …`). Email and password sign-in for scripts was removed in 1.0.20.

### Who may use a Credential

A Credential keeps a secret (an API key, a mailbox password) encrypted. Nobody sees it on screen, administrators included. A Credential has a **Users** list below its details: the people and agents whose scripts may use it.

- **Add someone:** open the Credential, **New Record** in the Users list, pick the person or agent, **Update row**. Remove the line to take it away; it takes effect at once.
- **Last used** on each line shows when that person or agent last used it.
- An agent that is not on the list is refused and told to ask you. Add it only if that agent's work needs the secret.
- An agent's script signs in with the agent's own account, so there is nothing else to set up for it.

## 11. Printing (1.0.27)

Any record can be printed to a PDF: an invoice, an estimate, a packing slip, a production run, a stock receipt, or any other type you give a template.

### Print a record

Open the record and click **Print ▾** (beside Clone). The template that fits the record is chosen; pick another if you like. Then:

- **Open PDF**: opens it in a new tab, to view or print on paper.
- **Download PDF**: saves it to your computer.
- **Save PDF to Documents & Photos**: keeps a copy on the record, for example the packing slip that went in the box.

The Print button only shows on record types that have a template.

### The ready-made templates

| Template | Prints | Used for |
|---|---|---|
| Invoice | Transactions | Document kind Invoice |
| Estimate | Transactions | Document kind Estimate |
| Payment Voucher | Transactions | Document kind Bill (1.0.47): the payee, the period, the work, Total, Withheld and Paid out when something was withheld, and a Received by line |
| Production Run | Production Runs | Every run (1.0.31): materials with Planned and Used, extra costs, totals |
| Stock Receipt | Stock Receipts | Every receipt (1.0.31) |
| Packing Slip | Shipments | Every shipment |

Each has the name, address and logo of the organization that issued it at the top of page 1 (1.0.30: the transaction's **Issuer**, or your Primary Org when it has none; on a packing slip, the organization the **Ship from** Location belongs to), the customer's address, the lines and totals, and Page n of N at the bottom. When the lines run past one page they carry on, with the column headings repeated and "(continued)" at the top. The packing slip ends with a **Received by** signature line on its last page.

Your logo prints when it was uploaded to VBA as PNG or JPEG.

### Make or change a template (1.0.28)

**Records Editor → Print Templates**. The list opens on **All record types**: every template, grouped by record type (1.0.34). Choose one type in **Record type** to see only its templates; each type shows how many it has. The list shows each template's Order, Use when, page, and where it came from:

| Origin | Means |
|---|---|
| **Shipped** | As the release ships it. A later release updates it while it is still unchanged |
| **Edited** | A shipped template changed on this install. Releases leave it alone; **Reset to shipped** puts the release's version back |
| **Own** | Made here with **New Template** or **Duplicate** |

**Edit** opens the maker:

1. **Top bar:** **Prints** (the record type), the name, Order, **Use when** (a field and the value it must have), paper, orientation, margins, font, status, and **Preview with** (a record to try it on).
2. **Blocks** (left): drag one onto the page, or click it to add it where the selection is (after the selected block, or into the selected band).
3. **The page** (middle): header bands at the top, the body, footer bands at the bottom. Click a band's tag or a block to select it; a selected block has ↑ ↓ to move it and ✕ to remove it. **+ Header** and **+ Footer** add a band.
4. **Settings** (right), for what is selected:
   - **A band:** its name, area, and **Shows on**: every page, first page only, every page after the first, last page only, or chosen pages (`1, 3, 5-7`).
   - **Text:** words, with **Insert field…** to drop in `{field}` (and page number, page count, today).
   - **Fields:** which header fields, how many columns, labels.
   - **Organization:** your own or a lookup's organization, and which Location gives the address.
   - **Lines table:** its columns (heading and width each), which lines, and the totals under it.
   - **Signature, Page number, Spacer, Columns:** their few settings.
5. **How it prints** shows which bands land on which page. **Preview PDF** prints the chosen record with the template as it is now, before you save.
6. **Save.** A layout that names a field the type doesn't have is refused with the reason.

**New Template** starts one for the record type chosen; on All record types it asks which type first.

**Duplicate** makes "Copy of …" to change without touching the original. **Archive** stops offering a template (a shipped one comes back if deleted, so archive it instead); **Delete** removes one of your own.

### The template's settings

A template is a record with these settings; the maker sets all of them. (Until 1.0.33 they were also listed as a **Print Templates** tab in Custom Records. That tab is gone: Records Editor → Print Templates is the one place. Ticking **Show as tab** on the Print Templates type brings it back.)

| Field | What it does |
|---|---|
| **Prints** | The record type it is for |
| **Order** | Which comes first in the Print menu |
| **Use when field** / **equals** | When it is the one to use, e.g. `document_kind` equals `invoice`. Several values separated by commas match any of them |
| **Paper**, **Orientation**, **Margins (mm)**, **Font** | The page. Font: Helvetica or Times for Western European text; Hack for other scripts |
| **Layout (JSON)** | The headers, footers and body, as the maker saves it. Agents and exact edits use the JSON (`docs/agents/printing.md`) |
| **Status** | Archived stops offering it |

If you edit a ready-made template, later releases leave your version alone. To stop using one, archive it; deleting a ready-made template brings it back at the next restart.

## 12. Stock (1.0.29 to 1.0.31)

VBA keeps how much of each product you have at each of your Locations, and what it is worth. Every change is written down as a **movement** that is never changed afterwards: stock received, counted, moved, shipped. What is on hand is the sum of the movements, so every figure can be traced to the receipt or count that made it.

Stock comes **in** with receipts and production runs, is **corrected** with counts, goes **out** with shipments and as materials of a run, and **moves** between Locations.

### Set up

1. **Locations:** Environment → Locations. Tick **Holds stock** on each place you keep stock (a workshop, a warehouse, a shop). Your own main Location (the Primary Org's Primary address, §13) is ticked for you on the first start. A Location with stock on hand keeps the tick.
2. **Products:** Organization → Production → Products. Stock is kept for products of **Kind** Product. On each one:
   - **Sold** (on invoices), **Made here**, **Used in production** (a material or part). Filament is Used in production; a boot is Sold and Made here.
   - **Stock unit:** what you count it in (each, g, kg, m, spool …). Once the product has stock, its stock unit stays.
   - **Units:** what else it comes in, and what that equals in the stock unit. Filament counted in g: `spool` = 1000, `kg` = 1000. You can then enter "2 spool" and VBA keeps 2,000 g. On any stock line, the **Unit** list offers only that product's units (1.0.31).
   - **Reorder Levels:** for a Location, the level below which the product shows as **Low**. Nothing is ordered automatically.
   - Each size you stock is its own product (its own SKU, stock and cost).
3. **More units:** Records Editor → Picklist → **Units of measure**.

### Opening stock: count it

Production → **Stock Counts** → **New Record**: a name and the **Location**. Save, then **Fill with this Location's products** lists every product with stock or a reorder level there, with **On hand**. Add lines for anything else. Enter **Counted** (in any of the product's units) and, for a product with no cost yet, **Cost per stock unit (new stock)**. Set **Status** to **Done**: each difference from On hand is written as a correction.

Count again whenever you check the shelves; the count fixes the figures and shows the difference.

### Stock coming in: receipts

Production → **Stock Receipts**: the **Location**, the **Vendor**, the **Vendor bill**, and a line per product with **Quantity**, **Unit** (empty = the stock unit), and **Unit cost** (per that unit). Set **Status** to **Received** to put it into stock.

**From a vendor bill:** open the bill (Treasury → Transactions, Document kind Bill) and click **Receive stock**. VBA makes a Draft receipt of the bill's product lines not yet received, at the bill's prices, at your stock Location. Check it, then set it to Received. Receive part now and the rest later: the next **Receive stock** offers only what is left.

### Stock going out: shipments (1.0.30)

Setting a shipment's **Status** to **Shipped** (or Delivered) takes each line's **Shipped** quantity of a stocked product out of its **Ship from** Location, at the product's average cost.

- **Ship from must hold stock** when the shipment has stocked products; otherwise the save is refused. Lines with a service, or with no product, move nothing, and a shipment of only those needs no stock Location.
- **Stock may go below zero.** Shipping is never blocked; the product shows **Below zero** until the missing receipt or a count is entered.
- **The invoice gets its cost:** each invoice line the shipment fills that has no **Unit cost** gets the average cost, so the invoice's Cost total and Margin calculate. A Unit cost you typed is never changed.
- **Units (1.0.32):** each line has a **Unit** from the product's units. "2 box" of a product that comes in boxes of 10 takes 20 out. An invoice line has a Unit too, Create shipment carries it across, and the invoice's Unit cost is filled per that unit.
- **To change what shipped,** set Status back to Draft (the stock comes back), change the lines, and set Shipped again. While it has taken stock out, a shipment's products and quantities stay; boxes, tracking and dates can still change.
- **Shipments shipped before version 1.0.30** left before stock was kept: they take nothing out, and say so when opened.

### What a product is made of: the Bill of Materials (1.0.31)

On a product ticked **Made here**, the **Bill of Materials** table lists what ONE of it takes: the **Material** (a product ticked Used in production), the **Quantity for one**, and the **Unit** (any of the material's units). A printed part: 180 g of filament. A boot: 2 printed parts and 4 buckles.

- A material can be a made product with a bill of its own. That gives levels: the boot's bill names its parts, each part's bill names its filament.
- A bill can't name its own product, or lead back to it through another bill; VBA refuses it and says which.
- The product's **Stock** section shows the **cost of one** from its bill at today's average costs, and **Used in**: the products whose bills name it.

### Making products: production runs (1.0.31)

Production → **Production Runs** → **New Record**: the **Product** (Made here), the **Quantity made**, its **Unit**, and the **Location** the materials come from and the product goes into. Pick the **Project** (1.0.46) when the goods are for a job: the project then counts the run's Total cost as Made (§9, Money on a project).

1. **Save.** VBA fills the **materials** from the product's Bill of Materials for that quantity: **Planned** is the bill's figure and **Used** starts the same.
2. **Change Used** to what really went in. A failed print uses more filament: raise Used. A material not on the bill: add a line. Change the Quantity made and Planned follows; a Used you changed stays. **Fill from bill of materials** does the filling again.
3. **Extra Costs** (optional): a line per cost with Quantity × Rate, such as 2 h of printer time at $5, or labour, or a fixed amount (Quantity 1).
4. **Set Status to Done.** The materials leave stock at their average cost, and what was made comes in at **(materials + extra costs) ÷ quantity made**. The run shows Materials cost, Extra costs, Total cost and Cost per stock unit: an estimate while the run is open, the real figures once it is Done.

One run per level: print the parts in one run, then assemble the boots in another. A run that uses more parts than VBA has on hand is allowed; the part shows **Below zero** until the missing run or count is entered. To correct a Done run, set its Status back (the materials return and the product leaves), change it, and set Done again.

**Units Produced:** make a statistic whose Source record type is Production Runs and leave Date and Value empty; it counts what Done runs made, by their Finished date. **Print ▾ → Production Run** gives the people making it a sheet of the materials.

### Moving stock between Locations (1.0.30)

Production → **Stock Moves** → **New Record**: **From** and **To** (both hold stock), and a line per product with **Quantity** and **Unit**. Set **Status** to **Moved**: the lines leave From and arrive at To at the same cost, so the product's value does not change. Back to Draft undoes it.

### Posted is posted

A Received receipt, a Done count, a Done run or a Moved move has moved stock: its lines and Locations can't change, and it can't be deleted. To correct it, set its **Status** back (Draft or Counting). That writes the opposite movements; change it and set it again. A **Clone** starts as a Draft.

### Cost

VBA values stock at **average cost**. A receipt at a new price blends into the average: 2,000 g at $0.025 and 1,000 g at $0.027 make 3,000 g at $0.02567. Stock going out takes the average. Value = on hand × average cost.

### See it

- **A product** shows **Stock**: on hand, average cost and value; each Location with its reorder level and flag; and the movements with the receipt, count, move or shipment that made each one.
- Production → **Stock** lists every product at every Location: On hand, Unit, Reorder level, Average cost, Value. Filter by Location, **Below zero** or **Low**, and by Sold, Made here or Used in production. **Export CSV** saves the list.

Flags: **Low** (under the reorder level), **Below zero** (more went out than VBA saw come in: enter the missing receipt, or count), **No cost yet** (stock with no cost entered), **Check cost** (a reversal left the average unclear: count the product with a cost).

### Sorting a list (1.0.43)

Click a column heading to sort the list by that column; click it again to turn the order round. The list sorts by what you see in the column:

- a pick list by the names of its values ("1 - Essential" before "2 - Important");
- a number or an amount by its size (45 before 1200), empty cells first;
- a linked record (an organization, a product, an account) by its name;
- text by its letters, capitals aside, with a number inside it read as a number ("Bill 2" before "Bill 10").

**Filter** finds a record by what its cell shows (1.0.50): a linked record by its name, a date as the list shows it or as `2026-12-05`, a pick list by the name of its value. Before, a linked record was compared by its stored id and never found.

**Columns** adds or removes columns; your choice is kept in your browser. If a list offers two columns of the same name, the record type has two fields with that label: every record has a **Status** (Active, Archived), and the type may have a Status field of its own. Give that field another label (Settings → Records Editor → the type → the field → Label), for example "Plan status".

### One label, one field, in a list (1.0.44)

When you add a field to a record type (Settings → Records Editor → Field → New Field), its label must be one that no other field in the same list of that type has. Every record type already has **Name**, **Status** (Active, Archived) and **External ID**, so a field of your own cannot be labelled Status: call it what it holds, for example "Plan status". The screen tells you which field has the label. Capitals and spaces do not make a new label.

On a Header-and-lines type the header is one list and each table of lines is another, so a line may have a Status of its own beside the header's.

Two fields made before 1.0.44 may still share a label. Records Editor → Field shows **Same label as** beside each of them, with the other field's name. Open one, change its Label and save; the mark goes, and lists, Columns and the Filter can tell the two apart.

A release can also bring a field whose label one of your own fields on that record type already has. From 1.0.50 a line at the top of every page tells administrators: it names the record type, the label and both fields. Give one of them another label, or hide yours; the line goes.

### Pick lists are alphabetical (1.0.31)

Every list you pick from is in order of its names: organizations, Locations, products, contacts, users, record types, fields, and the values of a picklist ("Other" last). A picklist whose values follow a process or a sequence keeps its own order instead: a Status (Draft, Packed, Shipped, Delivered), a Priority, units of time. For a picklist you made, Records Editor → Picklist → the picklist → **Keep this order** says which it is.

**Quote and Estimate** were the same thing, so Document kind now offers Estimate only. Transactions saved as Quote before stay as they are and still convert to an invoice.

### Changing a pick list (1.0.32)

Records Editor → **Picklist** → **Expand** a picklist. Each value has a **Label** (what people see) and a **Developer value** (what records store, and what scripts send).

- **The picklist's own label and description:** type them and **Save name**.
- **A value:** click **Edit** beside it.
  - Change the **Label** freely: nothing on the records changes.
  - Untick **Offered in lists** to hide a value. Records that hold it keep it and show it as "(no longer offered)".
  - Change the **Developer value** to rename it. VBA shows how many records and lines use it and, when you save, rewrites every one. Scripts that send the old value must be changed too.
  - **Rules follow too (1.0.33).** The same line says how many rules name the value: a statistic's filter, a lookup or summary field's filter, and on your own record types the stock posting values, the statistics feed, buttons and the kinds its Money counts (1.0.46). A rename rewrites them, and a statistic whose filter changed is recomputed, so its graph stays as it was.
- **Delete** a value you added (the button beside it): if records use it or a rule names it, choose the value that replaces it; VBA rewrites them.

**Values that come with VBA (1.0.34).** They have **Edit** too. You can change the **Label** and untick **Offered in lists**; both are kept when VBA is upgraded, and the value shows "comes with VBA, changed here" (the form says what the release calls it). Their **Developer value** cannot be changed and they cannot be deleted, because shipped buttons, posting rules and scripts name them: hide one you do not use. A picklist that comes with VBA keeps its own name and order.

**Record types and fields that come with VBA (1.0.55).** What you change on one in Records Editor is kept when VBA is upgraded:

| On | Kept through an upgrade |
|---|---|
| A record type | Label, description, **Show as tab**, its place in the order, hidden or shown |
| A field | Label, **Required**, default value, its place in the order, hidden or shown, shown as a list column |

Everything else about a shipped type or field follows the release. Set a value back to what VBA shipped and it follows the release again. A field a release retires is hidden even if you had chosen to show it. Changes made before the upgrade to 1.0.55 are put back once by that upgrade: set them again afterwards.

### Your own record types (1.0.30, buttons 1.0.32)

An admin can give a **Custom Record type** (Header and lines) the same abilities in **Records Editor**, on the record type:

- **More tables of lines:** add a table with a label and a key. Then, on a lines field (Fields → the field), choose its **Lines table**.
- **Records of this type move stock:** choose how (in, out, move, count), the Status field and the value that moves stock, the Location, and the Product and Quantity fields on the lines.
- **Ready feed for statistics:** a statistic that names this type with Date and Value left empty takes it.
- **Buttons on an open record** (1.0.32): a button sets one field and saves. Give it a label ("Mark received"), the field it sets (Status) and the value (received), and optionally when to show it (only while Status is draft). With "Records of this type move stock", one click posts the record.
- **Money** (1.0.46): tick "Records of this type have an amount" and choose the **Amount field**; Linked from then totals it. Choose a **Kind field** to get one total per kind. To have the records count on a project (or on any record that shows Money), write under **Counts as In**, **Out** or **Made** the kinds that count (commas = any), or `*` for every record. A record counts in one figure only. Tick "An open record of this type shows Money" to get the In, Out, Made, Net block on records of this type.
- On a Picklist field of units: **This is the unit of a quantity** ties it to a Product field and a Quantity field, so it offers that product's units and VBA keeps the quantity in the stock unit.

Built-in types (Shipments, Stock Receipts …) show what VBA set for them; those are not changed here.

## 13. Related records and Schedules (1.0.35)

### The Related box

Some records belong together without one of them holding a field for the other: a Schedule and the integrations it runs, an Event and where it happens, a Knowledge record and the Events it is about. VBA keeps these as **bridges**. A bridge joins two records and can carry something of its own (an integration's Timing on a Schedule).

An open record shows its bridges in a **Related** box under its details, one list per kind of bridge. The same bridge shows from both ends: an integration on a Schedule is listed on the Schedule ("Integrations on this schedule") and on the Integration ("On these schedules").

- **Add:** press the **+ Add** line of the list, pick from the records offered (alphabetical; one that is bridged already is not offered again), then **Add**.
- **Remove:** **Remove** on the row. The bridge goes; both records stay.
- A list can have any number of rows, and a record can be on any number of lists.
- **Clone** copies a record without its bridges: the copy starts with empty lists.

The kinds of bridge that come with VBA:

| On | Lists |
|---|---|
| A Schedule | Integrations on this schedule, Events on this schedule, Locations, Knowledge |
| An Integration | On these schedules |
| An Event | Schedules, Organizations (1.0.52), Locations, Knowledge |
| A Location | Organizations here (1.0.51), Schedules here, Events here, Knowledge |
| An organization | Locations (1.0.51), Events (1.0.52) |
| A Knowledge record | Locations, Events, Schedules |

### A Location and the organizations that use it (1.0.51)

One Location is one place. It is joined to every organization that uses it: a building shared by a customer and a vendor is one Location with both under **Organizations here**.

1. **From the Location:** Environment → Locations → the Location. In **Related**, under **Organizations here**, press **+ Add an organization**, pick it, tick **Primary address** if this is that organization's main address, press **Add**.
2. **From the organization:** open it (Organization → Configuration → Organizations for your own businesses; Collaboration → Vendor, Customer, Partner or Branch for the others). Under its form, **Related** lists its **Locations**. **+ Add a Location** offers the Locations it does not use yet.
3. **Primary address** is the tick on the row. An organization has one: turning it on for one of its Locations turns it off on its others. A shared Location can be the Primary address of one organization and not of the other.

What to expect:

- The **Locations** list has an **Organizations** column with the names. After you change a Location's organizations, reload the list to see the column follow.
- An organization's Primary address is what is printed as its address, what a new shipment's **Ship to** starts with, and, for your Primary Org, what the visitor footer shows and where stock goes by default. An organization with one Location and no tick uses that one.
- **Ship to** on a shipment offers the Locations joined to its Customer.
- **Remove** takes the Location off the organization; the Location and the organization both stay.
- A Location made before 1.0.51 was joined to its organization by the upgrade, with its Primary address tick.

### What a Schedule's times are

- **Recurring:** from **Starts at**, then every **Interval count** × **Interval unit** ("every 1 day from 1 November, 23:00"). Days, weeks, months and years follow the calendar in the install's time zone: 23:00 stays 23:00 when the clocks change, and a monthly Schedule that starts on the 31st falls on the last day of a shorter month. With **Starts at** empty, the count starts when the Schedule was made.
- **One-time:** **Occurs at**.
- **Custom:** each of its **Custom times**.

The Related box on a Schedule shows its **Next time**.

### Put an integration on a Schedule

1. Open the Schedule: Environment → Schedule → the Schedule.
2. In **Related**, under **Integrations on this schedule**, press **+ Add an integration**, pick it, choose its **Timing**, press **Add**.
3. **Timing** places the run against each of the Schedule's times: **at the time**, or a number of minutes **before** or **after** it. Change it on the row at any time.

What to expect:

- The row says when the integration next runs.
- Only an **Active** Schedule runs anything, and only an **Active** integration runs.
- A Schedule's past times do not run for an integration you add today: its first run is the next time.
- An integration can be on several Schedules; it runs at each one's times.
- If the server was stopped over a time, the latest missed time runs once when it starts again.
- A run that fails is tried again every **Every (seconds)** until a run succeeds (the Integration's **Last error** says what went wrong, and its Related box says it is trying again). After five failed calls in a row the integration stops with status **Error**: fix the cause, then set it back to **Active**.
- **Remove** it from every Schedule and it runs on its own **Every (seconds)** again.

Locations and Knowledge on a Schedule are bridges you can see from both ends; they change nothing by themselves.

### An Event, its organizations and its times (1.0.52)

An Event is something that happens: a meeting, a function, a conference. It is one record, joined to who takes part, where it is, and when it happens.

**Who takes part**

1. Open the Event: Environment → Event → the Event.
2. In **Related**, under **Organizations**, press **+ Add an organization**, pick it, choose its **Role** (**Hosting**, **Attending**, or **Not said**), press **Add**.
3. Change the Role on the row at any time. **Remove** takes the organization off the Event; both stay.

The same join shows on the organization: its Related box lists its **Events**, with the Role on each row, and **+ Add an event** joins one from there.

**On the list (1.0.54)**

The Events list (Environment → Event) shows each Event's **Schedules**, **Organizations** and **Locations** by name, and **Next time**: the next time it happens, from its own Occurs at or from an Active Schedule it is on, whichever comes first. The time is written year first (2026-12-08 06:00) so that sorting the column gives time order; empty means no time to come. The Schedules list has **Integrations**, **Locations** and **Next time**; the Knowledge list has **Locations**, **Events** and **Schedules**. **Columns** hides the ones you do not want. After changing a join, reload the list.

**When it happens**

- An Event's own **Occurs at** is one time.
- To make an Event repeat, put it on a Schedule: in the Event's **Related** box, under **Schedules**, press **+ Add a schedule**, pick it, choose its **Timing**, press **Add**. The Event then happens at each of the Schedule's times. A weekly meeting is one Event on a weekly Schedule.
- **Timing** places the Event against each of the Schedule's times: **at the time**, or a number of minutes **before** or **after** it.
- An Event can be on several Schedules, and still have its own Occurs at: it happens at all of those times.

What to expect:

- The Event's **Schedules** list says when the Event next happens, from which Schedule, and the two times after that. The Schedule's **Events on this schedule** list says when each Event next happens.
- **No record is made for each time.** The repeating Event stays one record in the Events list. Change the Schedule and every time to come moves with it.
- Only an **Active** Schedule gives times. The row of one that is not Active says so.
- The Events list and the calendars show an Event by its own Occurs at only; they do not show the times a Schedule gives it yet.
- Nothing can be noted against one time of a repeating Event (who came on the 14th). For that, make a separate Event with its own Occurs at.

## 14. What is hidden, and why (1.0.36)

Some fields are not on any screen. **Records Editor → Retired** lists every one of them and says why. Nothing is changed from this tab; it is for checking, mostly before and after an upgrade.

| List | What it means |
|---|---|
| **Retired, waiting to be removed** | Something replaced it. **Use now** says what. **Still used by** says which part of VBA still reads or writes it, or "Nothing. Ready to remove." **Records holding a value** counts the records on your install that still hold something in it |
| **Kept off the screens on purpose** | Working fields VBA fills in itself. They are not leftovers |
| **Hidden on this install** | Fields someone hid here. Show one again from the **Field** tab |
| **Removed by a release** | Gone for good, with what to use |
| **Upgrade steps** | Work a release does once on your install: **Done** or **Not run yet**. The line above the list says the oldest version an install can upgrade from (1.0.43). The steps of the releases up to 1.0.43 are no longer part of VBA (1.0.45). 1.0.46 has one: layouts you saved for Production Runs or Transactions get the two fields that release added. 1.0.47 has one: layouts you saved for Transactions get its six new fields. 1.0.49 has one: lines stored with no lines group get their record type's first group. 1.0.50 has one: layouts you saved for Statistics say "also equals" for the second condition |

What happens to a retired field:

- While something in VBA still uses it, it stays, and the list says what.
- Once nothing uses it, a save may no longer set a new value in it. A record that already holds a value keeps it and still saves.
- A later release removes it. On the first start of that release the values your records still hold are saved to a file on the server (`.data/removed`), then taken out of the records. The admin who upgrades keeps that file until the upgrade has been checked (Ops Manual §5.2.34).

If a count is not zero and you want what is in those records, copy it into the field named under **Use now** before the release that removes it.


## 15. Data retention (1.0.40)

**Settings → Data retention** is for admins. It answers three questions: what does this install keep that grows, how long or how much of each is kept, and how much space does everything take. Since 1.0.41 it is also where backups are set up and started.

### The limits

| Limit | Starts at | What it does |
|---|---|---|
| **Backup time limit** | 120 minutes | A backup VBA runs that has not finished after this many minutes is stopped and counts as one that failed, so a backup that hangs cannot hold back the ones after it (1.0.42) |
| **Backups kept** | 1 | A backup run that succeeds deletes older backups, so this many stay. With 1, each run replaces the last backup. To keep one, copy it somewhere else |
| **Files no record uses** | 30 days | An uploaded file or picture that no record names any more is deleted once it is this many days old. A file from before the install began to check (the upgrade to 1.0.40) is counted from that day |
| **Mail log** | 90 days | A mail log row is deleted after this many days |
| **Request log** | 30 days | A request log row is deleted after this many days |
| **Server log** | 10 MB | The server's text log is kept to this size |
| **Used sign-in links** | 30 days | A password-reset or email-confirmation link is deleted this many days after it was used or ran out |

Change a number and press **Save**. The new limit counts from the next clean-up. A clean-up runs a little after the server starts and once a day; **Clean up now** runs one at once and says what it deleted.

Not on the list, on purpose: your records. Transactions, stock movements, messages and statistic values are never deleted by a limit. Exchange needs no limit (section 10): it keeps the first and the latest exchange of each item.

### Backups (1.0.41)

VBA makes a backup by itself: the database, the settings files and the uploaded files, in the backup folder on the server.

- **Backup schedule** says when. It is one of your Schedules; a new install comes with **Daily backup** chosen, every day at 02:00. Under it the screen says when the next backup is.
- To move the time, open that Schedule (Schedules) and change **Starts at** or the interval. To use another Schedule, pick it and press **Save**. **None: by hand only** stops VBA making backups by itself. Only Active Schedules are in the list, and a Schedule set to another Status makes no backup: the screen then says so.
- **Back up now** makes one at once. The screen shows "A backup is running" and, when it has ended, the backup in the list.
- **The last backup VBA ran** is shown with its time, what started it (the schedule or the button), its name and its size. A backup that failed is shown in red with the reason; nothing of it is kept, and the backup before it is still there. It is tried again at the schedule's next time, or at once with Back up now.
- The list under it holds the backups there are. With **Backups kept** at 1 there is one: each backup replaces the last. **To keep a backup, have its folder copied somewhere else.**
- The Schedule backups run on cannot be deleted. Choose another, or None, first.

**When a backup fails (1.0.42).** You do not have to look: VBA tells the administrators.

- **A line at the top of every page** says "The last backup failed", when, and what started it, with a link to this screen. It stays until a backup succeeds: put right what the reason names, then press **Back up now**. Another line shows when a backup schedule is chosen that will make no backup (it was deleted, is not Active, or has no time to come). Only administrators see these lines.
- **A mail** goes to every active administrator when a backup on the schedule fails, if a system mailbox is set (Settings → E-Mail Delivery). It says which schedule, when, why, and when it is tried again. Under the failed backup the screen says how many addresses it was mailed to, or that no one was told and why. A backup you started with Back up now is not mailed: you see how it ended.
- **Choose who gets that mail (1.0.43).** Under the backup schedule, "Who is told by mail when a backup on the schedule fails": leave **Every active administrator** ticked, or untick it; under **Also tell**, type other addresses with commas between them (a shared mailbox, someone with no account), then **Save**. The screen says in red when that leaves nobody to tell.
- **A link in the mail (1.0.43).** In Settings → Modes, set **Address of this install** to the address you open VBA at (press **Use this address**, then **Save**). The mail then has a button that opens this screen.
- **A backup that takes too long is stopped** at the Backup time limit and shown as failed, with that as the reason.

**Other things told at the top of every page (1.0.49).** Administrators also see a line when:

- **An Integration has stopped.** The line names it and its last error. An Integration with Status **Error** does not run again until you set its Status back to Active (Collaboration → Vendor → Integrations): put right what the error names first.
- **Two fields of one record type have the same label** (1.0.50), one that came with a release and one of your own. See "One label, one field, in a list".
- **Mail is not going.** The line says how many messages in a row could not be sent, the newest reason, and to whom. People who asked for a sign-in link did not get it. Put right what the reason names (Settings → E-Mail Delivery). The line goes when a message is sent again, or when the failed rows leave the Mail log by its limit.

**Check the address of this install (1.0.49).** Settings → Modes → Address of this install → **Check**: VBA calls the address and tells you what answered.

| The line says | What it means |
|---|---|
| This install answered at that address | The address is right |
| A Versa - Business Admin install answered, but it is not this one | The address belongs to another install: correct it |
| Something answered, but not this install | Another site or a proxy's sign-in page is at that address: correct it, or let the proxy pass `/api/health` |
| The server got no answer | Either the address is wrong, or this server cannot reach its own public address (common behind a router). Open the address in a browser: if VBA opens, the address is right |

A newly saved address is checked at once, and it is saved whatever the answer. Once it is set, every link in mail starts with it: the welcome mail, a password reset, an e-mail confirmation, and the mail about a failed backup.

**On the Schedule itself.** Open the Schedule (Environment → Schedule → Schedules): its Related box starts with **Used by**, the number of things that follow this Schedule: Backups (with when the next one is), and how many Integrations, Events and Knowledge. Look there before you change its times or its Status. Other records show the same line when something can follow them (a Location: its Schedules, Events and Knowledge).

**Used by counts records that point at it too (1.0.49).** The number includes every record that names this one in a lookup field (the same records the **Linked from** box lists): a Schedule three Integrations follow and two Events name shows 5. The list of such a record type has a **Used by** column, so you see which Schedules or Locations are in use without opening each.

### What the install holds

- **On disk** lists the backup folder, the server log, uploaded files, uploaded pictures and the removed-values folder: where each is on the server, how many files, and the size. It also says how many uploaded files no record uses.
- **Database** shows the database's size, then each table and each record type, largest first. This is where you see which kind of record takes the space.

### Mail log

Every message VBA sent or could not send: when, to whom, the subject, and **Sent** or **Not sent** with the reason. The text of a message is not kept, because it carries a sign-in link or a temporary password.

### Request log

Every call to VBA's API: when, the method and address, how it was answered, who called, and from where. "Who" is a signed-in user's name, **Access token of** a Credential (an Integration or a script), or **Not signed in**. **Show older** loads the next hundred rows.

**Answer (1.0.49)** is the HTTP status of the answer: 200 and 201 mean it was done, 400 that what was sent was refused (the caller got the reason), 401 and 403 that the caller was not signed in or not allowed, 404 that the address or record does not exist, 500 a fault in VBA. **No answer** means the caller went away before VBA answered. Refusals and faults are in red. A call shows in the list once it has been answered. Rows from before 1.0.49 have no answer.

## 16. An organization and its lists (1.0.53)

*This section is written in the new manual format (1.0.55): one picture, the numbered statements the picture makes, a table where there is a list, then the steps. The other sections follow once the format is agreed.*

```mermaid
flowchart LR
  P["Your Primary Org<br/>(everything is seen from it;<br/>in no list)"]
  subgraph Lists["Collaboration: one tab per list"]
    V["Vendor"]
    C["Customer"]
    R["Partner"]
    B["Branch"]
  end
  O1["Acme Supplies<br/>ticked Vendor and Customer"]
  O2["Northwind<br/>ticked Customer"]
  O3["A new organization<br/>no tick yet"]
  O1 --> V
  O1 --> C
  O2 --> C
  T["A saved bill from<br/>the new organization"] -. "ticks Vendor on it" .-> O3
  P --- Lists
```

*Diagram, not a screen. The organization names are examples.*

**What the picture says**

1. Everyone you deal with is an **organization**: a business, or a person (tick **Person organization**).
2. What an organization is to you is said by four ticks on it: **Branch**, **Customer**, **Partner**, **Vendor**.
3. One organization can have any of them at once. A supplier you also sell to is ticked Vendor and Customer, and is still one record: change it in either tab and both show the change.
4. **Collaboration** has a tab per list. Each shows the organizations ticked for it.
5. Using an organization puts it in the list: saving a record that uses it as a customer or a vendor ticks that list on it.
6. Your **Primary Org** is the organization everything is seen from. It is in none of the lists and cannot be ticked.
7. An organization with no tick is one of your own businesses, or one you have not placed yet. **Organization → Configuration → Organizations** lists every organization, with a column for each tick.

**What ticks a list when you save**

| You save | With an organization as | It is ticked |
|---|---|---|
| A bill | Counterparty | Vendor |
| A line of a transaction | Vendor | Vendor |
| A stock receipt | Vendor | Vendor |
| An invoice or an estimate | Counterparty | Customer |
| A Project | Customer | Customer |
| A shipment | Customer | Customer |

**Putting an organization in a list**

1. **Make it in the list:** Collaboration → the list → **New Record**. The form starts with that list ticked.
2. **Tick it:** open the organization and tick the list. Tick several if it belongs in several.
3. **Use it:** pick the organization on one of the records in the table above and save.

**Taking an organization off a list**

1. Open the organization.
2. Untick the list and save.

**Delete** in a list deletes the organization itself, from every list.

**What to expect**

- The pickers in the table above show the list's organizations first, under **Customers** or **Vendors**, then **Other organizations**, then the Primary Org on its own (it takes no tick). Any organization can be picked.
- A tick you turned off comes back when a record that uses the organization in that list is saved again.
- A **Branch** also has a **Parent organization**; the Branch tab shows the branches of your Primary Org.
- An organization from before 1.0.53 is ticked for the list its **Organization type** named. That field is gone.
