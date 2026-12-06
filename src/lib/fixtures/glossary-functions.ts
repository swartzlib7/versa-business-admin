/**
 * Glossary sections and entries for the functions VBA gained from 1.0.14 to 1.0.47 (1.0.48,
 * OI-67): records and fields, jobs and money, paying people, stock, making products, shipments,
 * printing, statistics, integrations, related records and Schedules, keeping and upgrading.
 *
 * Each entry says what the word means on the screens, in plain words, as the User Manual does.
 * A release that brings a word people will meet adds its entry here in the same change.
 * `glossary-terms.ts` places these among the other sections.
 */

type Section = { id: string; name: string; description: string };
type Entry = { id: string; sectionId: string; name: string; definition: string };

const section = (id: string, name: string, description: string): Section => ({ id, name, description });
/** The entries of one section; an entry's id is the section and the word. */
const entries = (sectionId: string, rows: Array<[name: string, definition: string]>): Entry[] =>
  rows.map(([name, definition]) => ({
    id: `e-${sectionId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
    sectionId,
    name,
    definition,
  }));

/** Shown before "Money on a project". */
export const FUNCTION_SECTIONS_BEFORE_MONEY: Section[] = [
  section("records", "Records and fields", "What a record type is made of, and what its fields and lists can do."),
  section("jobs", "Jobs, invoices and bills", "The records of a job: a project, its estimate, its invoice, and the bills for what was bought."),
];

/** Shown after "Money on a project". */
export const FUNCTION_SECTIONS_AFTER_MONEY: Section[] = [
  section("paying", "Paying people", "People paid for their work who send no invoice: who they are, what was paid, and what was withheld."),
  section("stock", "Stock", "How much of each product is at each Location, what it is worth, and what changed it."),
  section("making", "Making products", "What a product is made of, and the runs that make it."),
  section("shipments", "Shipments", "What left for a customer, in which boxes, and what is still owed."),
  section("printing", "Printing", "Records printed to PDF with a print template."),
  section("statistics", "Statistics", "One thing counted over time, with one graph."),
  section("integrations", "Integrations", "Records kept in step between this install and another system."),
  section("related", "Related records and Schedules", "Records that belong together through a bridge, and the times things run at."),
  section("keeping", "Keeping and upgrading", "What an install keeps, for how long, how it is backed up, and what a new release does to it."),
];

export const FUNCTION_ENTRIES: Entry[] = [
  ...entries("records", [
    ["Record type", "A kind of record with its own fields and its own list: Projects, Transactions, Shipments. Built-in types come with VBA. Records Editor → Record Types lists them all."],
    ["Custom Record type", "A record type made on this install in Records Editor. It can have lines, buttons, a statistics feed, stock posting and a Money rule, like a built-in type."],
    ["Header", "The fields a record has once: its name, its dates, its totals. On a type with lines, the header is the form above them."],
    ["Lines", "The rows under a record's header: the parts on an invoice, the products on a shipment. Each line has its own fields. A type can have more than one table of lines: a Production Run has Materials and Extra Costs."],
    ["Field", "One piece of information on a record or on a line. It has a label, which people read, and an API name, which scripts and agents use."],
    ["Pick list", "A field that offers a fixed list of values. The lists are in Records Editor → Picklist: rename a value, stop offering it, add your own, or delete one and say what replaces it."],
    ["Developer value", "What a record stores for a pick list value, and what a script sends. The label is what people see. Renaming a label changes nothing on the records."],
    ["Lookup", "A field that links the record to another record or to an organization: a transaction's Project, a shipment's Customer. \"Only offer records where\" narrows what it offers."],
    ["Summary", "A header field that adds up, counts or averages one field of the lines: an invoice's Subtotal. It is worked out when the record is saved and cannot be typed."],
    ["Formula", "A field worked out from other fields of the same record or line each time it is saved: Margin is Subtotal less Cost total. It cannot be typed."],
    ["Calculated default", "A number or an amount that follows a calculation until someone types another value. Clearing it makes it follow again. Unit price on an estimate line is one."],
    ["Taken from", "A field that takes its value from the record a lookup of the same record names: a bill's Withhold % from its Counterparty. It is taken when a new record is saved, when a linked record is picked, and when the field is cleared. A typed value stays."],
    ["Number automatically", "A text field VBA numbers itself when a record is first saved: SH-0001, SH-0002. Nobody can type or change the number, and a deleted record's number is not used again."],
    ["Required", "A field that must be filled. Every save checks it: the forms, scripts and agents."],
    ["Layout", "Which fields a form shows, in what order and under which headings. Saved per record type in Records Editor → Layouts. A type with no saved layout shows every field."],
    ["Columns", "The button on a list that adds or hides its columns. Your choice is kept in your browser."],
    ["Filter", "The button on a list that narrows it. Each condition you add is a chip, and the list shows the records that meet any of them."],
    ["Totals", "The button on a list that adds up its records: grouped by one field, with the number fields you choose, for the records that meet every condition you set. The table can be downloaded."],
    ["Linked from", "On an open record, the records that point to it through a lookup, grouped by type, with a total where the type names an amount. A project lists its estimates, invoices, bills and production runs."],
    ["Button", "A button on an open record that its type declares. It sets one field to a value and saves (Mark received), or runs an action (Create shipment)."],
    ["Clone", "Makes a copy of a record with all its lines, as a draft, ready to edit."],
    ["Documents & Photos", "The files kept on a record or an organization: a signed form, a carrier's receipt, the PDF that was sent."],
  ]),
  ...entries("jobs", [
    ["Project", "A job. It names its Customer, and the estimates, invoices, bills, shipments and production runs for the job name it."],
    ["Transaction", "A record of money: an estimate, an invoice, a bill, or a plain transaction. Its Document kind says which. Organization → Treasury → Transactions."],
    ["Document kind", "What a transaction is: Estimate, Invoice, Bill or Transaction. It decides which print template fits and how the transaction counts on a project."],
    ["Estimate", "What we offer a customer before the work: lines with a quantity and a price, and for each part the vendor's cost and a markup."],
    ["Invoice", "What a customer is charged. Made from an estimate with Convert to invoice, or entered directly."],
    ["Bill", "What someone else charges us: a vendor for parts, a carrier for postage, a person for their work."],
    ["Counterparty", "The other side of a transaction: the customer on an estimate or invoice, the vendor or payee on a bill."],
    ["Issuer", "Our organization that the document is from. It prints at the top of the page. When a transaction has none, the Primary Org prints."],
    ["Convert to invoice", "The button on an estimate that copies it into a new draft invoice and marks the estimate Converted."],
    ["Unit cost", "On a line, what one unit costs us: the vendor's price, their tax and shipping included."],
    ["Markup %", "On an estimate line, what is added to the Unit cost to make the Unit price. A typed Unit price stays."],
    ["Cost total", "On a transaction, the total of what its lines cost us."],
    ["Margin", "Subtotal less Cost total: what the lines bring in above what they cost. Margin % is the Margin as a share of the Subtotal."],
    ["Vendor bill", "On an invoice line, the bill that covered what the line cost. Picking it lets the line show its Actual cost."],
    ["Actual cost", "On an invoice line, this line's share of the bill that covered it. Variance is Actual cost less the Line cost that was estimated."],
    ["Allocated", "On a bill, how much of it invoice lines have taken as their Actual cost. Remaining is what is left. A save that takes a bill past its Amount is refused."],
    ["Cost of shipment", "On a bill for boxes or postage, the shipment it was for. The shipment lists its bills under Linked from."],
  ]),
  ...entries("paying", [
    ["Payee", "A person or business we pay. It is an organization, usually ticked Vendor, with Person organization ticked for a person."],
    ["Payee kind", "What the payee is to us: Contractor, Contractor abroad, Employee or Family employee. The list can be changed."],
    ["Tax form", "The name of the form the payee gave us, as typed. Tax form status says whether it is Missing, Not needed or On file. The signed form goes in Documents & Photos."],
    ["Rate", "What was agreed with the payee, per Day, Hour or Job. It is a note: a bill's lines hold what was really paid."],
    ["Payment reference", "The number the bank or the transfer service gave for a payment, on the bill it paid."],
    ["Period", "Period from and Period to on a bill: the days of work the payment covers."],
    ["Withhold %", "The share held back from each payment to a payee. Entered on the payee, copied onto each new bill for them, and changeable on one bill. VBA holds no tax rule: the percentage is the one you enter."],
    ["Withheld", "On a bill, the amount held back: Amount times Withhold %, to the cent. A typed amount stays."],
    ["Paid out", "On a bill, Amount less Withheld: what the payee receives."],
    ["Payment Voucher", "The print template for a bill when the payee sent no invoice: who was paid, for which period and work, how much, and a line for them to sign."],
  ]),
  ...entries("stock", [
    ["Stock", "How much of each product is at each Location that holds stock, and what it is worth. Production → Stock lists it."],
    ["Movement", "One change to stock, written down once and never changed: received, counted, moved, shipped, used or made. What is on hand is the sum of the movements."],
    ["Holds stock", "The tick on a Location where stock is kept: a workshop, a warehouse, a shop."],
    ["On hand", "How much of a product is at a Location now, in its stock unit."],
    ["Stock unit", "What a product is counted in: each, g, kg, m. Once the product has stock, its stock unit stays."],
    ["Units", "What else a product comes in, and what that equals in its stock unit: a spool of 1,000 g. Enter \"2 spool\" and VBA keeps 2,000 g."],
    ["Stock Receipt", "Stock coming in from a vendor: the Location, and a line per product with a quantity and a cost. Setting it to Received puts it into stock."],
    ["Receive stock", "The button on a vendor's bill that makes a draft Stock Receipt of the bill's products not yet received."],
    ["Stock Count", "What was counted on the shelves at a Location. Setting it to Done writes each difference from On hand as a correction."],
    ["Stock Move", "Stock taken from one Location to another, at the same cost."],
    ["Average cost", "What one stock unit of a product cost, averaged over what came in. Stock going out takes the average. Value is On hand times average cost."],
    ["Reorder level", "For a product at a Location, the amount below which it shows as Low. Nothing is ordered automatically."],
    ["Low", "A product under its reorder level at a Location."],
    ["Below zero", "More went out than VBA saw come in. Enter the missing receipt, or count the product."],
    ["Posted", "A record that has moved stock: a Received receipt, a Done count or run, a Moved move, a Shipped shipment. Its lines and Locations cannot change. Set its Status back to undo the movements, change it, and set it again."],
  ]),
  ...entries("making", [
    ["Made here", "The tick on a product we make. Sold is the tick on a product that goes on invoices, and Used in production the tick on a material or a part."],
    ["Bill of Materials", "On a product made here, what one of it takes: each material, the quantity for one, and the unit. A material can be a made product with a bill of its own."],
    ["Production Run", "One making of a product: how many, where, and the materials used. Setting it to Done takes the materials out of stock and puts what was made in."],
    ["Planned", "On a run's material line, what the Bill of Materials says the quantity made takes. Used is what really went in."],
    ["Extra Costs", "On a run, costs that are not materials: machine time, labour, a fixed amount. Each is a quantity times a rate."],
    ["Total cost", "On a run, the materials at their average cost plus the extra costs. Cost per stock unit is the Total cost divided by the quantity made."],
  ]),
  ...entries("shipments", [
    ["Shipment", "What left for a customer: the products, the boxes, the carrier and the tracking number. Made from an invoice with Create shipment, or by hand."],
    ["Create shipment", "The button on an invoice that makes a draft shipment of what the invoice still owes."],
    ["Ordered", "On a shipment line, the quantity on the invoice. Shipped before is what earlier shipments of that invoice took. Shipped is what this shipment takes."],
    ["Backordered", "On a shipment line, what is still owed after this shipment: Ordered less Shipped before less Shipped."],
    ["Ship from", "The Location the goods leave from. Setting the shipment to Shipped takes its stocked products out of that Location."],
    ["Ship to", "The customer's Location the goods go to."],
    ["Packing Slip", "The print template for a shipment: what is in the boxes, with a Received by line."],
    ["Information only", "The tick on an invoice line that prints on the invoice but is never shipped: the parts of an assembled product, listed at no charge."],
  ]),
  ...entries("printing", [
    ["Print template", "How records of one type print to PDF: the page, the letterhead, the fields, the lines and the totals. Records Editor → Print Templates."],
    ["Use when", "On a print template, the field and value a record must hold for the template to fit it: Document kind is Invoice. The template that fits is chosen when you print."],
    ["Band", "A part of a print template that repeats at the top or the bottom of pages: on the first page, on the pages after it, on every page, or on the last."],
    ["Block", "One piece of a print template: a text, an organization's name and address, a group of fields, the lines, a signature line."],
    ["Reset to shipped", "On a print template that came with VBA and was changed here: puts it back as the release has it."],
    ["Save PDF to Documents & Photos", "Prints the record and keeps the PDF on it, so the copy that was sent stays with the record."],
  ]),
  ...entries("statistics", [
    ["Statistic", "One thing counted over time: parts made a day, letters out a week. It has a header with its settings, a value per step, and one graph."],
    ["Frequency", "How often a statistic is counted: by the hour, day, week or month. Frequency quantity is the number of steps in one period: 7 days make a week."],
    ["Scale", "The lowest and highest value expected in one step. They set the left side of the graph, and a value outside them is refused."],
    ["Period target", "The quota for one whole period of a statistic. The target per step is the period target divided by the number of steps."],
    ["Fed from records", "A statistic that takes its values from records instead of being typed: a date field says which step, a value field says how much, and a filter says which records count."],
    ["Ready feed", "What a record type gives a statistic that names it with Date and Value left empty: Shipments give Units Shipped, Production Runs give Units Produced."],
  ]),
  ...entries("integrations", [
    ["Integration", "A link that keeps records in step between this install and another system, record type by record type. Collaboration → Vendor → Integrations."],
    ["Push", "The sending side sends each change as it happens. Pull: the receiving side asks every so often for what changed. Use pull when the install that wants the records has no public address."],
    ["Credential", "A secret kept for one system: an access token, an API key, a mailbox password. It is stored encrypted and never shown. Its Users list says whose scripts may use it."],
    ["Access token", "What a script or another install sends to be let in. It is shown once when issued. Issuing a new one stops the old one at once."],
    ["Exchange", "For each record that went out or came in: the first time, the latest change, and a delete, each with what happened. It is not a history of every exchange."],
    ["External ID", "The id a record has in the system it came from."],
    ["Kept in step by an integration", "A record that came from an integration. The other system wins: a change made here is replaced at the next sync."],
  ]),
  ...entries("related", [
    ["Bridge", "A record that joins two records which belong together without either holding a field for the other: a Schedule and an Integration, an Event and a Location. It can carry something of its own, such as an integration's Timing."],
    ["Related", "The box on an open record that lists its bridges, one list per kind. The same bridge shows from both ends."],
    ["Schedule", "A set of times: recurring from a start at an interval, one time, or a list of times. An Active Schedule runs the integrations and the backup that are on it."],
    ["Timing", "For an integration on a Schedule, when it runs against each of the Schedule's times: at the time, or a number of minutes before or after."],
    ["Used by", "The line on an open Schedule that says what follows it: backups, integrations, events. Look there before changing its times."],
  ]),
  ...entries("keeping", [
    ["Data retention", "Settings → Data retention: what this install keeps that grows, the limit on each, and how much space everything takes."],
    ["Limit", "How long or how much of one thing is kept: mail log rows for 90 days, the server log to 10 MB. Your records are never deleted by a limit."],
    ["Backup", "A copy of the database, the settings files and the uploaded files in the backup folder on the server. VBA makes one at the times of the backup schedule, and at once with Back up now."],
    ["Backups kept", "How many backups stay in the backup folder. With 1, each backup replaces the last. To keep one, copy its folder somewhere else."],
    ["Request log", "Every call to VBA's API: when, which address, and who called."],
    ["Mail log", "Every message VBA sent or could not send: when, to whom, the subject, and the reason when it was not sent. The text is not kept."],
    ["Demo mode", "How a new install starts: with a sample pack of records to look around in. Turning it off in Settings → Modes deletes the sample pack."],
    ["Upgrade step", "Work a release does once on an install at its first start, such as putting a new field on the layouts you saved. Records Editor → Retired lists each as Done or Not run yet."],
    ["Oldest version to upgrade from", "The oldest version of VBA an install can be on to take the newest release. An older install upgrades to that version first."],
    ["Retired", "A field or value that something replaced. It is hidden, says what to use now, and a later release removes it. Records Editor → Retired lists them."],
    ["Comes with VBA", "A record type, field, pick list value or print template the release brought. You can change its label; what scripts and shipped rules name stays."],
  ]),
];
