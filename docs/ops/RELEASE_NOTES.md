# Versa - Business Admin — Release notes

**Product:** Versa - Business Admin (VBA)  
**Current:** 1.0.56 (2026-12-19)

Health check: `GET /api/health` returns this version from `package.json`.

## 1.0.56: the pages for agents hold the product's own rules, and a Python script gets a helper

**No migration**, no upgrade step, no new libraries. Catalog seed pack `1.0.55-r1`, unchanged. The screens, the API and the data are those of 1.0.55. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.54.

Until now an agent on a Versa AGi machine learned how to call VBA from a skill that ships with Versa AGi, written against an older VBA. From this release the rules ship with VBA and are checked against this version. An agent reads them in the copy it runs.

- **A helper for Python scripts: `scripts/agents/vba_client.py`.** Until now each agent wrote the sign-in again, with its proof of work, its session and its own reading of an error. A script now imports one file:
  - `connect()` signs in as the agent, from `VBA_URL`, `VBA_EMAIL` and `VBA_PASSWORD` in its environment.
  - `call(method, path, body)` sends one call and gives the answer's data. A refusal is one error with VBA's own code and sentence. A session that has ended is signed in once more.
  - `secret(credential)` reads a Credential's secret by its name or its id, for an agent on the Credential's Users list. The printed form of what it returns hides the value.
  - It keeps nothing: no file is written and none is searched for. It follows no redirect, so the password and the session go only to the address in `VBA_URL`.
  - It needs Python 3.8 or newer on the machine where the script runs, and no library. VBA itself does not use Python.
  - How to use it: `docs/agents/sign-in.md`, "In Python: the helper". An agent that wrote its own sign-in can replace it with this one.
- **How to call the API is in `docs/agents/README.md`.** "Find the routes" and "Rules for every call": what an answer looks like, who may call what, fields and values, pick lists and Status, calculated fields, records that belong to an integration, bridges and lists, secrets, sample records.
- **Signing in from a script is complete in `docs/agents/sign-in.md`.** What the script needs, the steps, and a table of what each answer means and what to do. A challenge is good for five minutes. A session lasts seven days.
- **Running an install is in `docs/agents/operations.md` as lists:** health, backup, logs, restart, the upgrade step by step, and what never to do.
- **`AGENTS.md` is for the people and agents who use an install.** It says what to read first, what a first run shows, the standing rules, and what Versa AGi's two skills hold on a Versa AGi machine. It no longer carries rules for people who change VBA's code.
- **Proposing a change stands on its own page, `docs/agents/extending.md`.** It works from the capability page, the API, these notes and the Ops Manual. No published page points at a document this copy does not have.
- **The install on a Versa AGi machine is Ops Manual §2.0.** The steps are §2.1 to §2.6, with the database migration and the seed in §2.4.
- **Corrected in the pages:**
  - `docs/agents/capabilities.md` is current, and "Not built yet" no longer lists four things that are built.
  - `docs/agents/integrations.md`: every signed-in user sees a Credential record with its secret hidden. Only reading the secret needs a place on the Credential's Users list.
  - The lines that called the User Manual "planned": §4 and §7 to §16 are written.
- **Left for later:**
  - The helper does not upload files and does not change a password. There is no Node form of it.
  - Three routes are not in the route list of `GET /api`: setting a new password, and the two for the site's music (OI-99).
  - The install chapter of the Ops Manual still names port 3200 and an old version in places (OI-102).

## 1.0.55 — a release no longer puts back what you changed on a shipped record type or field

**No migration**, no upgrade step, no new libraries. Catalog seed pack `1.0.55-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.53.

Until now every new release took each record type and field that ships with VBA back to the release's own: a tab you had turned off came back, a field you had renamed or hidden went back. From this release your changes stay.

- **On a shipped record type, these stay yours:** its label, its description, **Show as tab**, its place in the order, and whether it is hidden (Records Editor).
- **On a shipped field, these stay yours:** its label, **Required**, its default value, its place in the order, whether it is hidden, and whether it shows as a list column.
- **Everything else follows the release:** what kind of field it is, its formula, its summary, its filters and numbering. A fix to those reaches you.
- **Put it back and it follows the release again.** Set a label back to the shipped wording (or a tab back on) and the next release may change it.
- **A field a release retires is hidden** even where you had chosen to show it; its label stays yours.
- **Changes made before this release are not marked.** The first start of 1.0.55 still takes shipped types and fields from the release, once more. Look over Show as tab, labels and hidden fields after the upgrade and set again what you want; from then on they stay.
- **The site header on a light theme is solid.** On Light and Dusk it no longer turns grey while a dark slide passes under it. On the dark themes it stays see-through.
- **The Request log is complete when you open it.** Settings → Data retention → Request log (and `GET /api/logs/requests`) could miss the calls of the last seconds when it was read at the moment the server was writing them. It now waits for that write.
- **Scripts and agents:** a shipped type or field you changed carries `edited`, the list of the attributes that are yours (`GET /api/catalog/record-types/{type}`).
- **Left for later:** a shipped field's rules (formula, summary, lookup filter) changed on an install still go back with a release (OI-93).

## 1.0.54 — the Environment lists show what each record is joined to, and when it next happens

**No migration**, no upgrade step, no new libraries. Catalog seed pack `1.0.54-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.52.

Until now you had to open an Event to see its organizations, its Schedules and when it next happens. The lists now say so.

- **The Events list** (Environment → Event) has four new columns: **Schedules**, **Organizations**, **Locations** (the names the Event is joined to in its Related box) and **Next time**.
- **Next time** is the next time the Event happens: its own Occurs at, or a time of an Active Schedule it is on, whichever comes first. It is written year first (2026-12-08 06:00, in the install's time zone) so that sorting the column puts the list in time order. Empty means no time to come.
- **The Schedules list** has **Integrations**, **Locations** and **Next time** (empty for a Schedule that is not Active: it gives no times).
- **The Knowledge list** has **Locations**, **Events** and **Schedules**.
- **Columns** on each list hides the ones you do not want. A choice of columns you made on these three lists before the upgrade starts again, once. After you change a join in a Related box, reload the list to see its column follow.
- **Scripts and agents:** `GET /api/records/next-times?type=event` (or `schedule`) answers the next time of every record of the type at once. For every time of one Event use `GET /api/records/{event id}/occurrences`, as before.
- **Left for later:** the lists at the other end of a join do not have a column yet (an organization's Locations and Events, a Location's Events); a public Schedule board does not name the Events on its Schedules (OI-91, a decision for the Primary User: Event names would show on a public page).

## 1.0.53 — an organization can be a customer and a vendor: four ticks in place of one type

**One migration** (`0036_primary_org_flag`: it sets the Primary Org flag on an install that never had it, and changes no table), one upgrade step (`organization-lists-1-0-53`), no new libraries. Run `npm run db:migrate` before the first start, as for every upgrade: without it this release cannot find the install's stored catalog, and says so in the log. Catalog seed pack `1.0.53-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.51.

Until now an organization had one **Organization type**, so a vendor you also invoice was listed under Vendor only, and could not be picked as a Project's Customer. From this release an organization is in every list it is ticked for.

- **Four ticks on every organization: Branch, Customer, Partner, Vendor**, in any combination. Open an organization (Organization → Configuration → Organizations, or any Collaboration list) and tick the lists it belongs in. **Organization type** is gone from the form.
- **Collaboration shows each list by its tick.** Vendor, Customer, Partner and Branch each list the organizations ticked for it. An organization ticked Customer and Vendor is in both. An organization made from a list is ticked for that list. Untick the list on the organization to take it off that list; **Delete** deletes the organization from every list.
- **Organization → Configuration → Organizations lists every organization**, with a column for each of the four ticks. An organization with no tick is one of your own, or one you have not placed yet.
- **Using an organization puts it in the list.** Save a Project with an organization as its **Customer**, an invoice or an estimate to it, or a shipment to it, and it is ticked Customer. Save a bill from it, a line with it as **Vendor**, or a stock receipt from it, and it is ticked Vendor. Nothing is refused for being in the wrong list any more.
- **The pickers offer the list first.** Customer on a Project and a shipment, Vendor on a line and a stock receipt, and Counterparty on a transaction (by its Document kind) show that list's organizations first, then **Other organizations**. Picking one of the others ticks the list on it when the record is saved.
- **The Primary Org is in none of the lists**: they are seen from it. Ticking one on it is refused.
- **Your organizations are carried over.** At the first start, every organization is ticked for the list its Organization type named. Nothing to do by hand.
- **Records Editor:** a Lookup field to an organization has **Uses the organization as**: choose a list and the field behaves like the ones above. Settings → Records Editor → Retired lists Organization type with what to use.
- **Scripts and agents:** `org_type` is retired. A save that sends it answers `400 RETIRED_FIELD` and says what to send: the ticks in `data`, for example `{ "name": "Acme", "data": { "is_customer": true, "is_vendor": true } }` (`is_branch`, `is_customer`, `is_partner`, `is_vendor`; true or false). `GET /api/organizations?list=customer` lists one list; the `org_type` filter answers `400 RETIRED_FIELD`. Organizations no longer carry `org_type`; the Primary Org is the one with `is_primary: true`. A lookup field takes `organization_list` (`"customer"`, or `{ "by_field": "document_kind", "lists": { "bill": "vendor" } }`). `scripts/migrate_agi_org.mjs` and `npm run db:seed` follow.
- **A settings save answers once it is stored.** Saving System settings, Branding or Public content (and uploading brand music) answered a moment before the database held the change. They now answer after it does. Nothing to do by hand.
- **Left for later:** the Organization type column and its pick list are removed by a later release (OI-86); a list can be taken off an organization only by unticking it on the organization's form, not from the list itself (OI-87); a tick turned off by hand comes back when a record that uses the organization in that list is saved again (OI-88).

## 1.0.52 — an Event has its organizations, and a Schedule gives it its times

**No migration**, no upgrade step, no new libraries. Catalog seed pack `1.0.52-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.50.

An Event could already be joined to a Location, to Knowledge and to a Schedule. This release adds the organizations that take part, and makes the join to a Schedule do something.

- **Organizations, on an Event.** Open an Event (Environment → Event): its **Related** box has **Organizations**. **+ Add an organization** joins one; each row has a **Role**: **Hosting**, **Attending**, or **Not said**. Any number of organizations, each joined once.
- **Events, on an organization.** Open an organization (Organization → Configuration → Organizations, or Collaboration → Vendor, Customer, Partner, Branch): its **Related** box now has **Events** next to **Locations**, with the same Role on each row.
- **An Event on a Schedule happens at the Schedule's times.** Join a weekly Schedule to an Event and the Event happens every week. No Event record is made for each time: the times are worked out from the Schedule when they are asked for, so one Event stays one record, and a change to the Schedule moves every time to come at once.
- **Timing on the join.** Each Schedule row of an Event has a **Timing** in minutes, as an integration on a Schedule has: 0 is at the Schedule's time, -30 is half an hour before, 15 a quarter of an hour after.
- **The Related box says when.** On the Event, the **Schedules** group says when the Event next happens, from which Schedule, and the two times after that. On the Schedule, **Events on this schedule** says when each Event next happens.
- **Occurs at still counts.** An Event's own **Occurs at** is one more time it happens. An Event on no Schedule happens once, at its Occurs at, as before.
- **A Schedule that is not Active gives no times**, as it runs no integration. Its row says so.
- **Scripts and agents:** `GET /api/records/{event id}/occurrences?from=&to=&limit=` (new) answers the times an Event happens, earliest first: `from` is now when left out, `to` is 90 days later, `limit` is 1 to 500 (100 when left out) and `meta.more` says the window holds more. Each time is `{ at, schedule_id, schedule_name }`. A record that is not an Event answers `400 NOT_AN_EVENT`. Join an organization with `POST /api/records/{event id}/relations` `{ "kind": "event_organization", "organization_id": "<id>", "data": { "role": "hosting" } }` (or `attending`, or leave `role` out); put an Event on a Schedule with `{ "kind": "event_schedule", "record_id": "<schedule id>", "data": { "offset_minutes": -30 } }`. A role outside the list is refused with the values to send.
- **Left for later:** the Events list and the calendars do not show the times a Schedule gives an Event yet, and nothing can be recorded against one time of a repeating Event (who came on the 14th), because the times are not records (OI-85).

## 1.0.51 — a Location is used by any number of organizations

**No migration**, one upgrade step (`location-organizations-1-0-51`), no new libraries. Catalog seed pack `1.0.51-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.49.

Until now a Location had one **Organization** field, so a building shared by a customer and a vendor had to be entered twice. From this release one Location is joined to each organization that uses it.

- **Organizations here, on a Location.** Open a Location (Environment → Locations): its **Related** box has **Organizations here**. **+ Add an organization** joins it to one more; **Remove** takes one away. The Location's own **Organization** field is gone from the form.
- **Locations, on an organization.** Open an organization (Organization → Configuration → Organizations, or Collaboration → Vendor, Customer, Partner, Branch): under its form there is now a **Related** box with its **Locations**. **+ Add a Location** offers the Locations it does not use yet.
- **Primary address is a tick on the join, one per organization.** Each row of those two lists has a **Primary address** tick. Turning it on for one of an organization's Locations turns it off on its others. A shared Location can be the Primary address of one organization and not of another. The Location's own **Primary address** field is gone from the form.
- **What uses a Primary address is unchanged:** the visitor footer (the Primary Org's), the address printed for an organization, the Ship to a new shipment starts with, and where stock goes by default. Each now reads the tick on the join. An organization with one Location and no tick uses that Location, as before.
- **Ship to offers the Customer's Locations, by the join.** A Location shared with the Customer is offered; one the Customer is not joined to is refused, as before.
- **The Locations list has an Organizations column** with the names of the organizations each Location is used by.
- **Your Locations are carried over.** At the first start, every Location is joined to the organization its Organization field named (or, with none chosen, to the organization its record belongs to), with Primary address where it had that tick. Nothing to do by hand.
- **Records Editor:** a Lookup field's filter can offer the records joined by a bridge (**Or only records joined by**), as Ship to now does. Settings → Records Editor → Retired lists the two retired Location fields with what to use.
- **Scripts and agents:** a Location's `organization_id` and `is_primary` are retired: a save that sets a new value answers `400 RETIRED_FIELD` and says what to send. Send `"relations": [{ "organization_id": "<id>", "relation_kind": "location_organization", "data": { "primary": true } }]` on the Location (the list replaces all of the Location's bridges), or add one bridge with `POST /api/records/{location id}/relations` or `POST /api/organizations/{id}/relations` (new, with `GET`). A Location's organizations are in its `relations`, in `GET /api/records?type=location` too. `lookup_filter` takes `{ "bridge": "<kind>", "from_field": "<field>" }`. `scripts/migrate_agi_org.mjs` joins a Location to every organization that used the address.
- **Left for later:** a public Contacts Cell that shows a Location names the first organization the Location was given (OI-82); an integration between installs does not carry a record's bridges, so a Location arrives without its organizations (OI-83); the two retired fields and their stored values are removed by a later release (OI-84).

## 1.0.50 — more gaps closed: a list chooses its columns, the Filter finds what a cell shows, and money keeps currencies apart

**No migration**, one upgrade step (`saved-layouts-1-0-50`), no new libraries. Catalog seed pack `1.0.50-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.48.

Nine open items from earlier releases. None is a new feature.

- **A plain list type says which columns its list opens with.** Settings → Records Editor → Field → a field of a list type → **Show as column in the records list**. With the tick on any field, the list opens with those fields, Name first. With none on, it opens with its first four, as before. Until now the tick was offered on Header-and-lines types only, and over the API it was stored on a list type and did nothing. No shipped list type has the tick on, so no list changes by itself. Each person can still add or hide columns with **Columns**.
- **The list Filter finds what the cell shows.** For a linked record, typing its name now finds it (before, the Filter compared with the stored id and found nothing). A date is found as it is shown as well as how it is stored. A pick list was already found by the names of its values. How several conditions combine is unchanged.
- **Amounts in different currencies are not added together.** A project with an invoice in one currency and a bill in another showed one In, one Out and a Net that mixed them. **Money** now shows one set of four figures per currency, and says so in a line above them. **Linked from** gives one total per kind and currency when a group holds more than one. A transaction with no currency filled in counts in the Currency field's default (USD on a new install), which is what the form fills in. With one currency, both blocks look as before.
- **A Money figure lists its records.** Click **In**, **Out** or **Made**: the block lists the records that figure adds up, largest first, with their record type and amount (the first fifty). Click the figure again to close the list. A bill that was left out is in none of the lists; the line under the figures names it.
- **A bill is left out of Out only once its Stock Receipt is Received.** Receive stock makes the receipt as a Draft, and the cost is in stock only when the receipt is Received. Between the two the bill counted nowhere. Now the bill stays in Out while the receipt is a Draft, and leaves it when the receipt is Received (from then its cost reaches the project as Made, when a production run uses the stock).
- **A statistic's second condition is labelled "also equals".** Statistics shipped two fields labelled "equals", so Columns and the Filter of the Statistics list offered two entries of one name. The form reads "And only where … also equals …". Layouts you saved for Statistics get the new label by the upgrade step; a label you typed yourself is left as it is.
- **You are told when a release brings a label one of your own fields already has.** A release can add a field to a shipped type with a label your own field on that type already carries ("Rate"). A line at the top of every page (administrators) now names the record type, the label and both fields, and links to Records Editor → Field. It goes when one of the two has another label or is hidden.
- **A record type under a division that does not exist is refused.** `POST /api/catalog/record-types` with a `parent_kind` and `parent_api_name` that Records Editor does not offer answered 201, and the type showed on no screen. It now answers `400 INVALID_PARENT`. `GET /api/catalog/record-types` → `parents` lists the ones to choose from.
- **Two allowances for installs older than 1.0.43 are gone.** The site pack no longer reads a list of pages it offered before 1.0.19, and a stored statistic with no Time zone is no longer read with the install's time zone standing in: every statistic has had one since 1.0.21. A statistic that still has none is not refreshed from records, and the server log says which and to open and save it.
- **Scripts and agents:** `GET /api/records/{id}/money` adds `records` (what each figure adds up), `currencies` and `by_currency` (one set of figures per currency; with more than one currency read `by_currency`, because `in`, `out`, `made` and `net` then add different currencies as they stand). `GET /api/records/{id}/linked`: each record has `currency`, each total `currency` ("" while the group has one). A record type's money rule takes `currency_field` (Transactions ship `currency`). `GET /api/alerts` can hold `same-label`. `400 INVALID_PARENT` on `POST /api/catalog/record-types`.
- **Left for later:** the Totals dialog on a list still adds a number field as it stands, so group by Currency there when a list holds more than one (OI-80); screens that show a statistic before it is first saved still take the install's time zone (OI-81).

## 1.0.49 — gaps closed: pick lists are checked, more is told at the top of the page, and reads cost less

**One migration** (`0035_request_log_status`), one upgrade step (`line-groups-1-0-49`), no new libraries. Catalog seed pack `1.0.49-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.47.

Nine open items from earlier releases, none of them a new feature. Each was a place where VBA accepted, hid or repeated something it should not have.

- **A pick list field holds a value of its pick list.** Over the API a save stored any text in a pick list field: `document_kind: "banana"`, or a Status the list does not have. The record then showed an empty field and matched no rule. Now such a save is refused with `400 NOT_IN_PICK_LIST`, and the message names the field, the values of the list, and, when you sent a label ("Bill"), the developer value to send (`bill`). This holds for every pick list field of a record and of its lines, Multi-picklists entry by entry. A value the list has but no longer offers is still accepted. A record that already holds a value outside its list keeps it and still saves; only a new or changed value is checked. The screens were never affected: they only offer the list.
- **Status accepts Active and Archived on every record type**, also on a type whose own Status list is a process (a shipment's Draft, Packed, Shipped, Delivered): every screen can archive a record, and a new record starts Active when nothing else is said. Other texts are refused.
- **Two more things are told at the top of every page** (administrators): an **Integration that stopped with an error** (it names the Integration and its last error, and links to Collaboration → Vendor → Integrations), and **mail that could not be sent** (how many messages in a row, the newest reason, a link to the Mail log). The mail line goes when a message is sent again, or when the failed rows leave the Mail log by its limit. Before, only backups were told there.
- **"Used by" also counts the records that point at a record** through a lookup field (the Linked from box), not only bridges and the backup setting. And a list has a **Used by** column for record types something can follow (Schedules, Integrations …), so you see the number without opening each record.
- **The address of this install can be checked.** Settings → Modes → Address of this install → **Check**: VBA calls the address and says what answered: this install, something else (another install, a proxy's page), or nothing. A newly saved address is checked at once. "Nothing answered" is not always a fault, because many servers cannot reach their own public address from inside their network; the line says so, and the address is never refused.
- **Every link in mail starts with that address once it is set**: a welcome, a password reset and an e-mail confirmation, as well as the mail VBA sends by itself. Before, those three took the address from the request, so behind a proxy they could name an address nobody can open. Recommended: set the address. While it is empty, they still use the address the request came to.
- **The request log says how each call was answered.** Settings → Data retention → Request log has an **Answer** column: the HTTP status (200, 400, 404 …), or "No answer" when the caller went away first. A call is now written down when its answer has gone, also one refused before it reached its route. Rows from before this release have no answer.
- **Exchange: five values and three fields nothing used are retired.** Origin Agent, User and Integration, Status Sync done and Sync failed, and the fields Replicate, Source organization and Target organization came from an older module; the integration engine never read or wrote them. They are hidden and marked retired (Records Editor → Retired says what to use); a later release removes them.
- **Reads and saves do less.** Every record read ran two database statements that changed nothing (setting the lines group on lines that had none, and comparing every record type with its table row); they are gone. A save sets the lines group itself, an upgrade step sets it once on the lines already stored, and the record types are compared only when one changed. A public page no longer looks for the footer's Location to repair on every view. A save that feeds statistics reads only the fields those statistics use, not every record of the type whole.
- **A form rule belongs to its record type.** The rules that hide an Element's Record type and a Schedule's interval box went by the field's name alone, so a field with the same developer name on another record type (a Print Template also has `target_record_type`) would be hidden or changed in a form that showed it. No screen was seen to do so; the rules now apply to Elements and Schedules only, so a later field of such a name is safe.
- **Scripts and agents:** `400 NOT_IN_PICK_LIST` on `POST /api/records` and `PATCH /api/records/{id}`. `GET /api/records/used-by?type=` (new): the Used by number of every record of a type. `POST /api/settings/install-address/check` (new, admin): `{ address, result, detail }`, result `this_install`, `other` or `no_answer`. `GET /api/logs/requests` rows have `status`. `GET /api/alerts` can hold `integration-stopped` and `mail-not-sent`.
- **Left for later:** one field holds both a record's Active or Archived and a type's own Status (OI-78); E-Mail Delivery has no "send a test message" (OI-79); the three start-up passes that still read every record of some types at each start (OI-37, the rest); a save still reads its type's records to refresh statistics, now only their needed fields (OI-46 (a), the rest).

## 1.0.48 — the Glossary covers what VBA does now

**No migration, no upgrade step**, no new libraries. Catalog seed pack `1.0.48-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.46.

The Glossary explained the zones, the divisions and the Page Builder words. It had nothing on stock, shipments, jobs, printing, integrations or data retention: everything built since it was first filled.

- **Eleven new sections, 113 entries**, each a word you meet on a screen, said in plain words: **Records and fields** (record type, header, lines, pick list, lookup, summary, formula, calculated default, Taken from, Totals, Linked from …), **Jobs, invoices and bills** (estimate, invoice, bill, Counterparty, Markup %, Margin, Allocated …), **Paying people**, **Stock** (movement, on hand, average cost, reorder level, Posted …), **Making products** (Bill of Materials, Production Run, Extra Costs), **Shipments**, **Printing**, **Statistics**, **Integrations**, **Related records and Schedules**, and **Keeping and upgrading** (data retention, backup, upgrade step, Retired).
- **Where they are:** Glossary → Glossary of terms. "Money on a project" (1.0.46) now stands between Jobs and Paying people.
- **An upgraded install has them at once.** The Glossary's sections and entries come with the release; nothing is copied into your database.
- **Known, not new:** a section or an entry you add or change on the Glossary screen is not kept after the page is reloaded (OI-77). The shipped ones are always there.

## 1.0.47 — paying people: who they are, a voucher, what was withheld, and totals per payee

**No migration**, one upgrade step (`saved-layouts-1-0-47`), no new libraries. Catalog seed pack `1.0.47-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.45.

Someone who works for you by the hour or the job often sends no invoice. You could enter a bill for them, but the organization had nowhere to say what kind of payee they are or whether their tax form is on file, the bill could not say which weeks it paid or the bank's reference, there was no paper to hand them, and nothing added up what each payee was paid in a year.

- **Payee facts on an organization** (new fields, on every organization's form): **Payee kind** (Contractor, Contractor abroad, Employee, Family employee), **Tax form** (the form's name, as you type it), **Tax form status** (Missing, Not needed, On file), **Rate** and **Rate per** (Day, Hour, Job), **Paid by** (Bank transfer, Cash, Check, Transfer service) and **Withhold %**. The four pick lists are yours to change in Records Editor → Picklist. The signed form itself goes in the organization's Documents & Photos.
- **A payment is a bill.** Treasury → Transactions → New Record, Document kind **Bill**, the payee as **Counterparty**, and one line per piece of work: what was done, the quantity, the **Unit** (h, and now **day**) and the rate. A line needs no product. New fields on a Transaction: **Payment reference** (the bank's or the transfer service's number), **Period from** and **Period to**.
- **Payment Voucher** (new print template, offered on every bill): the payee and their address, the project, the period, the paid date and the payment reference, the lines (Work, Qty, Unit, Rate, Amount), the Total, and a **Received by** signature line. Print it when the payee sent no invoice; **Save PDF to Documents & Photos** keeps it on the bill.
- **Withholding, by what you enter.** Give a payee a **Withhold %** and each new bill for them takes it: the bill's own **Withhold %** is filled from the payee, **Withheld** is worked out from it (Amount × % ÷ 100, to the cent), and **Paid out** is Amount less Withheld. Type another Withheld and it stays; clear it and it follows the percentage again. Type another percentage on one bill, or 0, and that bill uses it. A bill keeps the percentage it was written with when the payee's changes later, and a bill written before the payee had a percentage does not pick one up when it is saved again (type the percentage on that bill if it should have one). With no percentage, the three fields stay empty and the voucher prints only the Total. VBA holds no tax rule, works out no payroll and files nothing: the percentage is yours, from your accountant.
- **Totals on a list** (new, on every list of records): the **Totals** button beside Filter opens a dialog. **Group by** a field (Counterparty, Document kind, Project, a date by year, month or day), choose what to **Total** (Amount, Withheld, Paid out; with none chosen it counts the records), narrow it with **Only where** (Document kind is Bill, Paid date is 2026; every condition must hold), and, when the group is a linked record, **Show beside** fields of that record (the payee's kind and tax form status). The table ends with a line for All, and **Download (CSV)** saves it. The dialog remembers your last choice per list, in your browser. Totals count every record of the list, whatever the list's own Filter shows.
- **For the year-end list of payees:** Transactions → Totals → Group by Counterparty; Total Amount, Withheld, Paid out; Only where Document kind: Bill and Paid date: the year; Show beside Payee kind and Tax form status.
- **Your own record types can use the same pieces.** Records Editor → Field → a text, number, currency, date, pick list or tick field → **Taken from the record in**: pick a lookup of the same record, name the field of the linked record, and optionally a condition ("only when Document kind equals bill"). The field takes the value when a new record is saved, when a linked record is picked, and when someone clears the field. A typed value stays, and a record that already exists is not changed by a later save. A lookup to a user (Created By) is not offered: nothing can be taken from it.
- **Formulas:** `IF(condition, value)` with no third part gives an empty field when the condition is false (before, the third part was required). This is what keeps Withheld and Paid out empty on a bill with no percentage.
- **Layouts you saved get the six new Transaction fields.** The first start runs one step: a detail or edit layout you saved for Transactions gets Payment reference, Period from and Period to after Paid date, and Withhold %, Withheld and Paid out after Amount. A field you already placed stays where it is. The log says "Upgrade step saved-layouts-1-0-47: N saved layout(s) ..." when it changed any. Organizations need no step: their form shows every field the release has.
- **Scripts and agents:** `GET /api/records/totals?type=&group_by=&per=&total=&where=&show=` (new; with no `group_by` it lists the fields that can be used; `400 INVALID_TOTALS` says what is wrong). `POST /api/catalog/fields` and `PATCH /api/catalog/fields/{object}/{api_name}` take `taken_from: { lookup_field, field, when? }` (`400 INVALID_TAKEN_FROM`). New fields: `organization.payee_kind`, `tax_form`, `tax_form_status`, `pay_rate`, `pay_rate_per`, `paid_by`, `withhold_pct`; `treasury_transaction.payment_reference`, `period_from`, `period_to`, `withhold_pct`, `withheld`, `paid_out`. New value `day` in the units.
- **Left for later:** the payee fields show on every organization, not only on people and vendors (OI-73); a flag when a payee passes a yearly amount (OI-74); logging time day by day and turning it into a payment (OI-75); a condition on a linked record's field in the Totals dialog, which the API already takes (OI-76); totals add amounts in different currencies as they stand (OI-69).

## 1.0.46 — a project shows what came in, what it cost and what is left

**No migration** when coming from 1.0.45, one upgrade step (`saved-layouts-1-0-46`), no new libraries. Catalog seed pack `1.0.46-r1`. Your install must be on 1.0.43 or newer. Upgrade steps are in the Ops Manual, §5.2.44.

A project listed its estimates, invoices and bills under **Linked from**, one total per kind, and left the sum to you. A bill for boxes or postage could not say which shipment it was for, and a production run could not be put on a project, so what it cost to make the goods never reached the project.

- **Money on a project.** An open project shows four figures above Linked from: **In** (its invoices), **Out** (its bills), **Made** (the Total cost of its production runs) and **Net** (In less Out less Made). Each figure says how many records it adds up and what it reads. Nothing is typed in and nothing is stored: the figures are worked out from the records that name the project each time it opens. An invoice or a bill counts from the day it is written, paid or not. An estimate counts in nothing.
- **Net is the project's own result.** It is not the profit your accountant reports: it holds no rent, no software and no tax, nothing that is not on a record naming the project.
- **A bill goes into stock or into Out, never both.** A bill that a Stock Receipt names (Receive stock) bought stock. Its cost reaches the project as Made when a production run uses that stock, so the bill is left out of Out whole, and the block says which bill, how much and why. Materials for stock and postage for the job on one vendor's paper are entered as two bills.
- **Project on a Production Run** (new field). Pick the project the goods were made for; the project lists the run under Linked from with its Total cost, and counts it as Made.
- **Cost of shipment on a Transaction** (new field). On a bill for boxes or postage, pick the shipment it was for. The shipment lists its bills under Linked from with their total; the bill still names the project, which is where it counts as Out. One shipment can have several bills.
- **Linked from totals the field a type names as its amount.** Transactions: Amount, per Document kind, as before. Production Runs: Total cost (new). A type that names no amount field shows no total.
- **A Custom Record type can take part.** Settings → Records Editor → Record Types → the type → **Money**: choose its amount field, optionally the field that tells its kinds apart, and what counts as In, Out or Made (a list of kinds, or `*` for every record). Tick "An open record of this type shows Money" to get the block on a type of your own. Built-in types show what the release set. When a kind is renamed in its pick list, or deleted with a replacement, the rule follows it; a kind replaced by one that already counts in another figure counts in that figure from then on.
- **Layouts you saved get the two new fields.** A saved layout lists its own fields, so a field a release adds would not show on it. The first start runs one step: a detail or edit layout you saved for Production Runs gets Project after Location, and one for Transactions gets Cost of shipment after Project. A field you already placed stays where it is. The log says "Upgrade step saved-layouts-1-0-46: N saved layout(s) ..." when it changed any. Move or hide the field in Records Editor → Layouts as you like.
- **Fixed: a record type's settings offered no fields.** Opening a Custom Record type in Settings → Records Editor → Record Types, the pick lists of its settings (Status field, Location, the field a button sets, the Date field of a statistics feed) were empty until the Field tab had been opened once in the same visit. They now offer the type's fields straight away. This has been so since 1.0.30.
- **Glossary:** a new section, "Money on a project", with In, Out, Made and Net in plain words.
- **Scripts and agents:** `GET /api/records/{id}/money` answers `{ in, out, made, net, counted, sources, left_out }` for a record whose type shows Money, and `data: null` for any other. `GET /api/catalog/record-types/{api_name}` carries `type.money` and `type.shows_money`; `PATCH` takes them for a Custom Record type (`400 INVALID_MONEY` says what is wrong). New fields: `production_run.project_id`, `treasury_transaction.shipment_id`.
- **Left for later:** amounts in different currencies are added as they stand (OI-69); the four figures are not yet links to the records they add up (OI-70); a bill is left out of Out as soon as a draft Stock Receipt names it, before the stock is received (OI-71).

## 1.0.45 — the oldest version to upgrade from is 1.0.43

**Your install must be on 1.0.43 or 1.0.44 to take this release.** One migration (`0034`, it deletes one marker row). No upgrade step, no new libraries. Catalog seed pack `1.0.45-r1`. Upgrade steps are in the Ops Manual, §5.2.43.

Since 1.0.37 an install as old as 1.0.17 could go to the newest version in one upgrade. Every release paid for that: the one-time repairs for those old installs (fifteen upgrade steps and the code behind them) stayed in VBA, and each release was tested on installs from five old versions. The oldest version is now 1.0.43, and what only older installs needed is gone.

- **On 1.0.43 or 1.0.44: nothing to do but the usual upgrade.** Nothing stored changes, and the first start runs no upgrade step.
- **On anything older: upgrade to 1.0.43 first.** Install release 1.0.43 with the usual steps, start it once, then upgrade to this release. `npm run db:migrate` checks this before it changes anything: on an older install it prints "This install was last run on a release older than 1.0.43 ... Nothing was changed" and stops.
- **An install whose 1.0.43 upgrade did not finish is refused too.** If one of the upgrade steps failed on 1.0.43 or 1.0.44, it was tried again at every start. This release no longer has it, so `npm run db:migrate` names the unfinished step and stops, with nothing changed. Start 1.0.43 again and read `.data/logs/server.log`: the line "Upgrade step ... failed" says why.
- **A new install still gets its daily backup.** The schedule "Daily backup" (every day at 02:00) was made by an upgrade step; it is now part of setting up a new install. On an install that has a backup schedule, or chose none, nothing changes.
- **Settings → Records Editor → Retired → Upgrade steps** says "None." and names 1.0.43 as the oldest version. "Removed by a release" is unchanged.
- **Files in `.data/removed/`** (values saved when 1.0.36 to 1.0.40 removed fields) are yours to delete once you have checked them. Nothing writes there now.
- **Scripts and agents:** `GET /api/catalog/retired` answers `steps: []` and `oldest_upgrade_from: "1.0.43"`; a step no longer carries `past_the_floor`.
- **Left for later:** two places still allow for installs older than 1.0.43 (OI-68).

## 1.0.44 — in one list, a label names one field

**No migration** when coming from 1.0.43, no upgrade step, no new libraries. Catalog seed pack `1.0.44-r1`. Upgrade steps are in the Ops Manual, §5.2.42.

A record type could be given two fields with one label, for example a Status field of its own beside the Status every record has. The list, **Columns** and the **Filter** then showed two entries nobody could tell apart. 1.0.43 stopped the list opening with both columns; this release stops the second field being made.

- **A label in use is refused.** Adding a field, in Settings → Records Editor → Field or with `POST /api/catalog/fields`, is refused when another field in the same list of that record type already has the label. The screen and the API say which field has it ("Monthly Plan already has a field labelled "Status" (status)"); give yours a label for what it holds ("Plan status"). The same holds when a field is renamed, moved between header and lines, or brought back from hidden.
- **What a list is.** The header fields of a type are one list; each table of its lines is another. A header Status and a line Status on one type are fine, as on Projects. Capitals and spaces do not make a new label: "status" is "Status". A hidden field's label is free.
- **Fields you already have stay.** Nothing is renamed for you. Records Editor → Field marks each field that shares its label with **Same label as** and the other field's name; rename one of the two there (the field → Label) and the mark goes. Until then both can still be edited.
- **Scripts and agents:** the refusal is `400 LABEL_TAKEN`, and nothing is stored. `GET /api` says so on both addresses.
- **Left for later:** Statistics ships two fields labelled "equals", one for each of its two filters (OI-64); a release that adds a field whose label one of your own fields already has is not caught (OI-65).

## 1.0.43 — you choose who is told of a failed backup, and the mail links to the screen

**No migration** when coming from 1.0.42, no upgrade step, no new libraries. Catalog seed pack `1.0.43-r1`. Upgrade steps are in the Ops Manual, §5.2.41.

1.0.42 mailed a failed backup to every active administrator, and the mail named the screen in words. Both are now settings.

- **Who is told.** Settings → Data retention → Backups has a new part, "Who is told by mail when a backup on the schedule fails": a tick for every active administrator (on, as before, until you turn it off) and **Also tell**, for other addresses with commas between them: an operations mailbox, or a person who has no account. At most 20. An address that is in both gets one mail. With the tick off and no address, nobody is mailed; the screen says so in red, and the line at the top of every page still shows.
- **A link in the mail.** New setting **Address of this install** in Settings → Modes: where people open this install, for example `https://admin.example.com`. **Use this address** fills in the address your browser is at. When it is set, the mail carries a button and a line that open Settings → Data retention. VBA cannot know the address by itself (a backup fails with nobody signed in), so until it is set the mail names the screen in words, as before.
- **The screen says what will happen:** how many administrators have an address now, in red when no system mailbox is set, and whether the mail will carry a link. Under a failed backup it says how many addresses it was mailed to, of how many.
- **Scripts and agents:** `PUT /api/settings/retention { "backup_tell": { "admins": true, "addresses": ["ops@example.com"] } }`; `PUT /api/settings/system { "install_address": "https://admin.example.com" }`. A `PUT /api/settings/retention` that is refused for one of its parts now stores none of them.
- **Left for later:** the address is not tried, so a wrong one gives a dead link; welcome and password-reset mail still take the address from the request (OI-58).

Also in this release, two faults in lists:

- **A column sorts by what it shows.** A click on a column heading sorted by the stored value behind the cell: a pick list by its developer values, so "2 - Important" could list above "1 - Essential"; a number as text, so 1200 came before 45; a linked record by its id. Now a pick list sorts by its labels, a number by its size, a linked record by its name, and text reads "Bill 2" before "Bill 10". Every list, no setting.
- **No second column because of a label.** A record type with a field of its own labelled like one of the list's columns (a Custom type with its own "Status" beside the record's Status) opened its list with both. The list now opens with the record's own. The field is still there and can be added with **Columns**; give it a label of its own (Records Editor → the type → the field → Label), or the two cannot be told apart.
- **Left for later:** whether a label the type already uses is refused (OI-60); a setting for the columns of a plain list type (OI-61); a record type is accepted under a division that does not exist (OI-62); the Filter does not find a linked record by its name (OI-63).

## 1.0.42 — a failed backup is told, a hung one is stopped, and a record says what uses it

**No migration** when coming from 1.0.41, no upgrade step, no new libraries. Catalog seed pack `1.0.42-r1`. Upgrade steps are in the Ops Manual, §5.2.40.

1.0.41 made backups run by themselves. A backup that failed at 02:00 was then known only to whoever opened Settings → Data retention. This release closes that, and two things beside it.

- **A failed backup is mailed.** When a run on the schedule fails, every active administrator gets a mail from the system mailbox (Settings → E-Mail Delivery): which schedule, when, why, that nothing was kept, and when it is tried again. One mail per failed run. With no system mailbox set, no mail can go; the screen and the server log say so. A run started with Back up now is not mailed: the person who pressed it sees how it ended.
- **A line at the top of every page**, for administrators: "The last backup failed (when, by what). This line stays until a backup succeeds.", with a link to Settings → Data retention. A second line shows while a backup schedule is chosen that will run nothing (it was deleted, is not Active, or has no time to come). The lines go by themselves when their cause does. `GET /api/alerts` gives the same list.
- **A backup that hangs is stopped.** New limit **Backup time limit** (Settings → Data retention, 120 minutes on every install until changed): a backup VBA runs that has not finished by then is stopped, with the `pg_dump` or `tar` it was waiting for, and counts as a run that failed (so it is mailed and shown like one). Before, a hung run held back every later backup until the server was restarted. A change to the limit reaches a run that is under way. `npm run backup` by hand has no limit.
- **Used by**, on a record's own page. The Related box now starts with how many things follow the record, so a change can be weighed first. A Schedule shows the Integrations and Events on it, the Knowledge about it, and **Backups** when backups run on it, with when the next one is and a link to where that is set. A Location shows its Schedules, Events and Knowledge. `GET /api/records/{id}/relations` answers `used_by`.
- **Left for later:** other things that fail unattended on the line at the top (OI-54); choosing who is mailed, and a link in the mail (OI-55); counting field links in Used by, and a Used by column in the list (OI-56).

## 1.0.41 — VBA runs backups itself

**No migration** when coming from 1.0.40. No new libraries. Catalog seed pack `1.0.41-r1`. **Back up first and copy that backup somewhere else:** from this release a backup runs every night and replaces the one before it. Upgrade steps are in the Ops Manual, §5.2.39.

Until now a backup was made only when someone ran `npm run backup` on the server. Now VBA makes them.

- **A backup every night, out of the box.** Every install, new or upgraded, gets the Schedule **Daily backup** (every day at 02:00, the install's time zone), chosen as the **Backup schedule** in Settings → Data retention. The first backup runs at the next 02:00.
- **The schedule is one of your Schedules.** Move the time by changing that Schedule's Starts at or interval. Pick another Active Schedule on the screen, or **None: by hand only**. The screen says when the next backup is, or why none runs (the Schedule is not Active, or has no time to come). A time missed while the server was stopped runs once at the next start. The Schedule backups run on cannot be deleted while it is chosen.
- **Back up now.** A button on the same screen (and `POST /api/settings/backup`) makes a backup at once. One backup runs at a time, as a process of its own, so a large database does not hold up the app.
- **How the last backup went** is on the screen: when, started by the schedule or the button, the backup's name and size, or, in red, the reason it failed. The same lines go to the server log. The backups in the folder are listed with their time and size.
- **A run that fails keeps nothing.** It deletes no older backup, removes what it had written and says which part failed in one line. Before, a failed run left its folder behind; run every night, those would have piled up. A folder a killed run left is removed by the next run.
- **Backups kept** (1 on every install until changed) counts for every run alike: the schedule's, the button's and `npm run backup`. To keep a backup, copy its folder somewhere else.
- **For operators:** a cron job or timer for `npm run backup` is no longer needed. The server needs `pg_dump` on its PATH.
- **Left for later:** telling someone when a backup failed (OI-51), showing on the Schedule's own page that backups run on it (OI-52), stopping a run that hangs (OI-53).

## 1.0.40 — data retention: a limit on everything that accumulates, and Exchange as one row per operation

**Two migrations** (0032: an index for an item's Exchange rows; 0033: the tables `mail_log` and `request_log`). No new libraries. Catalog seed pack `1.0.40-r1`. **Back up first** with the 1.0.39 `npm run backup`, and copy that backup somewhere else: the first start deletes Exchange rows for good, and from this release a backup run deletes the backup before it. Upgrade steps are in the Ops Manual, section 5.2.38.

Before this release nothing an install kept was ever trimmed. Now each thing that accumulates has a limit, and one screen shows the limits, where each thing lives on disk and how big it is.

- **Settings → Data retention** (new section, admins).
  - **Limits**, each a whole number you can change, each taking effect from the next run:

    | Limit | New install | What it does |
    |---|---|---|
    | Backups kept | 1 | A backup run that succeeds deletes older backups so this many stay |
    | Files no record uses | 30 days | An uploaded file or picture no record names is deleted once it is this old |
    | Mail log | 90 days | A mail log row is deleted after this long |
    | Request log | 30 days | A request log row is deleted after this long |
    | Server log | 10 MB | The server's text log is kept to this size |
    | Used sign-in links | 30 days | A password-reset or email-confirmation link is deleted this long after it was used or ran out |

  - **On disk:** the backup folder, the uploads folders, the server log and the removed-values folder, each with its full path, number of files and size.
  - **Database:** its size, then every table and every record type, largest first.
  - **Clean up now** deletes what has passed its limit at once. Otherwise that happens two minutes after the server starts and once a day.
- **A backup run replaces the last backup.** `npm run backup` now deletes older backups in the backup folder after a run that succeeded, down to Backups kept. A run that failed deletes nothing. To keep a backup, copy it somewhere else. `--keep 3` keeps three for one run. The backup folder can be set with `VBA_BACKUPS_DIR` (default `backups` in the app folder, as before).
- **Uploaded files no record uses are deleted.** Until now a file stayed on disk for good once uploaded: deleting its record, or taking it off the form, left it there (a clone shares its source's files, so VBA could not delete on the spot). Now a file whose id is written nowhere in the database is deleted once it is older than the limit. **Nothing is deleted at the upgrade:** a file from before the install began to check (its first start of 1.0.40) is counted from that day, so what earlier years left behind goes 30 days after the upgrade, unless you change the limit. Until then the screen says how many such files there are.
- **The server's text log is a file VBA owns:** `.data/logs/server.log`, each line with its time, kept to the Server log limit (the current file and `server.log.1`). What the server prints still goes where it went before as well.
- **Two new logs**, under Settings → Data retention:
  - **Mail log:** every message VBA sent or could not send, with the recipient, the subject and the result. The message text is not kept: it carries a sign-in link or a temporary password.
  - **Request log:** every call to an `/api` address (not the health check), with the time, the method, the address without its query, who called (the signed-in user, or the Credential whose access token was presented) and from where. It does not say how the call was answered (OI-50).
- **Exchange keeps one row per item and operation, not one per exchange.** For each item on an Integration there is a **Create** row (the first exchange), an **Update** row (rewritten by every later exchange) and a **Delete** row. So the list grows with the number of items exchanged, not with the number of changes, and needs no limit.
  - **The first start deletes the rows between an item's first and its newest, for good** (by the Primary User's word). On a test install 1,479 rows became 1,344.
  - What you can no longer see: the versions between an item's first and newest exchange, and a refusal once that item has been exchanged again. When two installs talked is in the request log.
  - The Action pick list is Create, Update, Delete. "Create or update" is removed.
  - **Resend all** and **Pull everything again** rewrite rows; they add none.
  - Nothing changes in what two installs send each other, so a 1.0.40 install exchanges with an older one.
  - A receive or a pull now reads only the rows of the items it is handling. Before, it read every finished row of the Integration each time.
  - Fixed on the way: several saves of one record at the same moment could each queue their own row for it (eight saves made up to seven). Writes to an Integration's queue now take turns, and one row is left.
- **Fixed: Settings and Page Builder opened directly on a later section** (a bookmark, a reload) threw a page error before showing it. Both now open cleanly on any section.
- **For agents and scripts:** `GET`, `PUT` and `POST /api/settings/retention`, `GET /api/logs/mail`, `GET /api/logs/requests` (all admin). `docs/agents/capabilities.md` has them.
- **Left for later:** Exchange fields and values nothing uses (OI-48), backups on a schedule or from the screen (OI-49), the answer's status in the request log (OI-50).

## 1.0.39 — the third clean-up: open addresses nothing called, and what only they kept

**Two migrations** (0030: the `departments` table and a user's `department_id` column are dropped; 0031: an index on the Integrations' waiting queue rows). No new libraries. Catalog seed pack `1.0.39-r1`. **Back up first** with `npm run backup`: the migration drops a table, and the first start takes stored values out of records and users. Upgrade steps are in the Ops Manual, section 5.2.37.

Nothing a screen shows changes, but for one correction on the public pages (below).

- **Eight open addresses are removed.** No screen of VBA called any of them, and no other Versa product does. Each now answers 404.
  - `GET /api/public/home-content` and `GET /api/public/staff`. The staff address listed every user's name, role and type to anyone, with no sign-in.
  - `GET /api/public/services`, `/api/public/knowledge-articles`, `/api/public/metrics`, `/api/public/support-tickets` and `/api/public/system-landscape`. On an install these always answered an empty list: nothing was stored behind them.
  - `GET /api/public/business`. It gave one organization's name, slogan, description, contact email, phone and address to anyone, with no sign-in (removed by the Primary User's word, 2026-11-30). The public pages still show the business profile; they read it on the server.
  - If something of yours called one of them: public pages are built in Page Builder, and records and users are read through `GET /api/records` and `GET /api/users` (signed in).
  - Still open: `GET /api/public/products` (the Products page) and `POST /api/public/subscribe` (the sign-up form).
- **Fifteen fields are removed.** They were retired and hidden; the removed addresses, or nothing at all, were what still read them.
  - Statistics: Value, Unit, Category, Scale, Series (a statistic's values are its lines).
  - Pages: Homepage slot. Projects: Owner (text). The Project Gantt board shows the Owner field only.
  - Users: Bio, Department and the typed department text. A user's `department_id` column goes with the `departments` table, which only the install seed before 0.7.136 filled.
  - Schedules: Integration and Location (bridges since 1.0.35; the values were carried over then).
  - Shipments: a line's typed Unit (retired in 1.0.32; a line's unit is one of its product's units).
  - Elements: Render Option. Rendering Drivers: Shape. Both were retired in 1.0.38.
- **Seven pick lists are removed:** Stat scale, Public HTML slot and Driver bind shape (their one field went), and Customer kind, Partner kind, Policy scope and Vendor category (no field used them). A field you made on your install that uses one of them keeps it.
- **What your install held is saved first.**
  - `npm run db:migrate` writes any departments, and which user was in which, to `.data/removed/removed-1.0.39-departments-<time>.json` before the migration drops them. It prints a line when it saved something.
  - The first start writes the other values to `.data/removed/removed-1.0.39-<time>.json` (one entry per value, with the record's or user's id and name) and then takes them out.
- **A save that names a removed field is refused** with 400 `UNKNOWN_FIELD`, the release that removed it and what to use. This now includes the Users API: `bio`, `department` and `department_id`, at the top level or inside `data`. Before, the Users API stored them.
- **One thing stays retired:** the Quote value (saved transactions still show it). No field is retired any more.
- **A new check, `node scripts/unused-exports.mjs`,** lists exported names nothing uses. The 25 it found are deleted. A change must leave it and `node scripts/unused-files.mjs` reporting none.
- **Saving a record no longer slows down as records and statistics grow** (OI-44). After a save, each statistic the record's type feeds is worked out again. Three things in that were wasteful, and are fixed; the values a statistic gets are the same.
  - Each statistic searched for the period of every line from scratch, with time-zone arithmetic at each try. It now keeps the period starts it has worked out, and reads each date once.
  - Each statistic read all the records of the type again. One save now reads them once for all its statistics.
  - After writing, every value changed in the last five seconds was told to the Integrations one at a time, each reading the Integrations and the statistic again. Now exactly the values this save changed are told, with one read for all of them.
  - The values a statistic writes go to the database a thousand at a time, not one statement each. It matters when a date is far from the others (a mistyped year): every statistic fed by the type fills the empty steps up to it.
  - Measured on a test install with about 500 transactions and 15 statistics fed by them: a save that changes no value 2.7 seconds before, 0.13 now; a save that changes a value in each statistic about 0.6 seconds; a transaction dated six years ahead 17.6 seconds before, 0.8 now. With 4,235 transactions a save takes about 0.4 seconds.
- **An Integration's queue is looked up through an index** (migration 0031, OI-46). Every save on an install with a push Integration asks whether a row for the item is already waiting. Exchange rows are kept for good, and that question read all of them: 49 ms a look-up at 200,000 rows, 0.04 ms with the index. The index holds only the rows still waiting, so it stays small.
- **The public pages show the Primary Org's profile** (OI-45). The name, slogan, tagline and logo the public pages and footer are given came from whichever organization the database returned first; once the Primary Org had been edited that was usually another one. They now come from the Primary Org.
- **Still open, as OI-46:** when a statistic is fed by a record type, a save of that type reads all its records once (about 0.4 seconds at 4,000 records, a second at about 12,000). Each changed value is still queued for a push Integration as its own Exchange row.
- **Removed from the code:** the eight routes, the homepage composition behind the first (`demo-content.ts`), the old statistics card values, the staff, services and facet lists in both stores with their fixtures and types, the departments table from the schema, and the routines only those used.

## 1.0.38 — Page Builder: each layer holds only what is its own

**No migration** (`npm run db:migrate` applies none). No new libraries. Catalog seed pack `1.0.38-r1`. **Back up first** with `npm run backup`: the first start takes stored values out of Elements and rewrites the stored canvases. Upgrade steps are in the Ops Manual, section 5.2.36.

Pages paint as before, with one exception named below (an Element that is not Active).

- **Three layers, no overlap** (the Primary User's design, 2026-11-30):
  - A **Rendering Driver** says how records are painted: its Render outputs and whether it pages. All of it is in the driver's code.
  - An **Element** says which records: its driver, a selection (one record, a filter, or all) and the record or filter.
  - A **Cell** places one Element and holds how it is displayed there: the Render output and, for a driver that pages, Page and Pagination on display. This stays on the page; it is not a saved record of its own.
- **A Cell no longer stores a copy of its Element.** It stored the driver, record type and record as they were when the Element was placed, and never refreshed them.
  - The Cell's column under a Row now shows the Element's name, its record type and its driver's name, read from the Element. Before, it showed the code key and the record's id.
  - The Render outputs offered are those of the Element's driver today.
- **One control for the Render output on every Cell:** a list named Render output. Before, it was "Render option" buttons, or "Grid" for statistics. The statistics outputs read Grid 1 to Grid 12.
- **Moving an Element to another Cell takes its Page and Pagination setting along.** Before, only the Render output moved.
- **An Element that is not Active paints nothing,** like a driver that is not Active. Before, an Archived Element that a Cell had already placed kept painting. Add element lists the Active Elements whose driver is Active. If you archived an Element and still rely on it showing, set it to Active.
- **An Element's preview has a Render output switch** (Canvas → Elements, select an Element whose driver has more than one output). It stores nothing: each Cell picks its own.
- **Render Option on an Element is retired.** It was never on the form; a save filled it in and only the Element's preview read it. A save that sets it is refused (400 `RETIRED_FIELD`).
- **Five Element fields are removed:** Target kind, Record mode, Input map, Page size and Page, with the pick lists Pairing target kind and Pairing record mode. They were retired in 1.0.36 and nothing read them. The first start saves their values to `.data/removed/removed-1.0.38-<time>.json` and takes them out of the Elements.
- **A Rendering Driver's Record type is locked.** It could be edited and nothing followed the edit: an Element takes its type from the driver's code. One edited on your install is set back at the first start.
- **A Rendering Driver's Shape is retired.** Every driver said Header and nothing painted by it. There is one driver per record type.
- **Names:** the record type `driver_pairing` is labelled **Elements** (was Configuration), as its tab is. Messages say Element, not pairing.
- **API:**
  - A canvas saved with the old Cell and Row keys (`kind`, `recordType`, `recordId`, `driver`, `recordMode`, `recordIds`) is accepted; they are not stored.
  - An Element saved with a removed field is refused with what to use.
  - Making a Rendering Driver record takes the record type only (`compatible_record_type`); `bind_shape` is no longer read. A type no released driver paints answers 400 `INVALID_DRIVER`.
- **Removed from the code:** the Row and Cell record keys and what read them, the record browser of the Cell column (unused since Elements), the stamps an Element save made, Shape in the driver registry, the guess of a record type for an Element stored without one, and the clean-up of sample Elements from 1.0.15.
- **For developers and agents:** the three layers are in `docs/ops/WORKING_WITH_VBA.md` §3.

## 1.0.37 — the oldest version to upgrade from, and old upgrade code removed

**Migration 0029** (`npm run db:migrate`). No new libraries. Catalog seed pack `1.0.37-r1`. **Back up first** with `npm run backup`: the migration drops three tables. Upgrade steps are in the Ops Manual, section 5.2.35.

Nothing on the screens changes. This release states which versions can upgrade, and removes the code that kept repairing what very old versions stored.

- **An install on 1.0.17 or newer upgrades to this release in one jump.** An older install upgrades to 1.0.17 first, is started once, and then upgrades to this release.
  - `npm run db:migrate` checks this before it changes anything. On an older install it stops, says which version the install is on and what to do, and changes nothing.
  - Records Editor → Retired → Upgrade steps shows the version.
- **Names from before 1.0.0 are rewritten once, where your install still stores them.** Until now they were translated every time they were read and never written back.
  - Record types: `environment_stat` is `statistics`, `public_html` is `page`, `communication_report` is `inspection_report`.
  - Home page rows and their menu links: `metrics` is `statistics`, `support` is `inspections-reports`, `contact` is `contacts`.
  - Canvas Cells that still name a driver from before Elements (1.0.3), such as `html-block` or `stat-graph`, now name today's driver and the Render output that paints the same.
  - An install that never held an old name is not changed.
- **A request must use today's record type names.** `GET /api/records?type=environment_stat` finds nothing, and a record made under `public_html` is refused. Until now the old names were quietly accepted. Use `statistics`, `page` and `inspection_report`.
- **Layouts you saved before 1.0.23 get the fields added since, once.** Statistics: Scale Name, Period target, Target per step, the Source section, Time zone. Every type with Documents & Photos: a Documents section. Until now they were added each time the layout was read and never saved. A field you already placed, even with Visible off, is left alone.
- **Three database tables are dropped:** `projects`, `products` and `parties`. Projects and products have been records since 0.7. The migration first copies any row of the two old tables that is not a record yet, with the same id. `parties` was never used.
- **Work that no longer runs at every start:**
  - moving Elements and Cells off old driver names, and deleting old driver records;
  - merging duplicate Elements (a save has refused a duplicate since 1.0.3);
  - copying the catalog row from before 1.0.0 to the Primary Org's row;
  - copying the old `projects` and `products` tables into records.
- **Fixed:**
  - Two catalog changes saved in quick succession (two layouts, a field and its layout) could reach the database in the wrong order, so the older one was stored last. Catalog writes now go one at a time.
  - `npm run db:seed` deleted five accounts by email address on every run (accounts that releases before 0.7.145 created). It no longer deletes anything.
- **Removed from the code:** `name-aliases.ts` and about seventy calls of it, the old driver name table, the Element de-duplication, the five layout additions made on read, the copy from the old tables, and the `contacts-cards` paint kind.
- **For developers and agents:** old stored data is never repaired on read: a release that needs it adds an upgrade step.

## 1.0.36 — retiring and removing: the first clean-up

**Migration 0028** (`npm run db:migrate`). No new libraries. Catalog seed pack `1.0.36-r1`. **Back up first** with `npm run backup`: this release takes stored values out of records. Upgrade steps are in the Ops Manual, section 5.2.34.

Until now a field that was replaced was hidden and stayed for good. From this release, a field is hidden first and removed by a later release, and nothing stays hidden without saying why.

- **Records Editor → Retired** (new tab) lists everything that is hidden and why:
  - **Retired, waiting to be removed:** what to use now, what in VBA still uses it, and how many records on your install still hold a value.
  - **Kept off the screens on purpose:** working fields VBA fills in itself.
  - **Hidden on this install:** fields someone hid here.
  - **Removed by a release.**
  - **Upgrade steps**, and whether your install has run each.
  - The same list over the API: `GET /api/catalog/retired`.
- **Removed in this release**, because nothing read or wrote them:
  - **Policies:** Scope, Owner (text), Summary, Line title, Line notes. A policy has **Owner** and, on its lines, **Title** and **Body**.
  - **Projects:** Milestone title, Milestone date. A project's lines are its tasks.
  - **Inspections & Reports:** Ticket subject, Ticket status, Ticket notes.
  - **Rendering Drivers:** seven recipe and input fields.
  - **The Cycle Strip record type.** It had been retired and held no records. The Cycle Strip on the home page is unchanged (Page Builder → Branding).
  - **The Page Element record type** ("Elements", the legacy palette) and its two pick lists, Element driver and Element kind. It was an early list of what a canvas Cell could show, from before Elements; nothing filled or read it, and its driver list still named the Cycle Strip. Elements (Page Builder → Canvas → Elements) are unchanged.
  - **One pick list value:** Homepage slot "Contacts".
- **What happens to values your records still held.** On the first start they are saved to a file, `.data/removed/removed-1.0.36-<time>.json` (the record's id and name with each value), and then taken out of the records. The start-up log says how many. No file is written when nothing was held. Delete the file once you have checked the upgrade.
- **A save that sets a removed field is refused**, like any field the record type does not have; the message says it was removed in 1.0.36 and what to use.
- **A retired field that nothing uses refuses new values**, now on a record's lines too. A shipment line's old free-text **Unit** (`line_unit`, replaced by `line_uom` in 1.0.32) answers `400 RETIRED_FIELD`. A line that already holds one keeps it and still saves. Clone leaves it behind.
- **Retired but still here**, each with its reason in the list: a Schedule's Integration and Location (removed by the next clean-up), a shipment line's Unit, the five hidden Driver Pairing fields, the old Statistics value fields, a Project's Owner (text), a Page's Homepage slot, a User's Bio and Department, and the Quote pick list value.
- **Upgrade work runs once.** The repairs earlier releases made at every start are now upgrade steps: each runs once per install and is recorded. One of them scanned every statistic at every start until now.
- **Four unused database tables are dropped** (`value_set`, `value_set_item`, `field_definition`, `layout_definition`). Nothing read them. `npm run db:seed` no longer fills them.
- **Canvas drivers, checked one by one.** Every driver was placed on a page with every Render output and every Selection it offers. Eleven drivers can be placed and all eleven paint. What the check found, now fixed:
  - **Statistics** offered Selection **Filter**, which painted "Statistic unavailable". A Statistics Element shows one statistic, so it now offers **One** only.
  - **An Element's Filter** let you pick a field only for Pages, Statistics, Inspections, Contacts and Locations. It now lists the fields of the Element's own record type (Projects, Schedules, Integrations, Assets and the rest), and for an Organization board the fields every record has.
  - **Add element** (Plus on a Cell) and the **Elements** list showed api names and ids (`executive_project`, `rd-project-header`, a record id). They now show the record type's label, the driver's name and the record's name, or "Every record".
  - **An Organization board Element made over the API** without `target_record_type` was saved and painted nothing. The save now stamps the type, and one already saved that way paints.
  - **An Element's form** offered every Selection for every driver, and the save changed one the driver cannot paint without saying so. The form now offers only the Selections the driver paints.
  - **Selection One with no record** was accepted when the record was sent as `*`. It is now refused with "Record is required".
  - The hint on Canvas → Configuration said Plus picks a Rendering Driver. It lists Elements.
- **Canvas driver code that could not be reached is removed:** a Cycle Strip driver, a Glossary and Org Board embed driver and two Inspections line drivers. No install could place them (no Rendering Driver record is made for them); two had nothing to paint them. The old "feature cell" kind that named them, an unused bind dialog and the old driver input map controls went with them. A test now fails when the driver list holds a driver that cannot be placed or a Render output nothing paints.
- **Removed from the code:** 14 source files nothing used, and the routines nothing called. A new check, `node scripts/unused-files.mjs`, lists source files nothing imports.
- **For developers and agents:** a hidden field that ships must say `retired` or `internal`; a test fails otherwise.

## 1.0.35 — records bridged to each other, and an integration on a Schedule

**Migration 0027** (`npm run db:migrate`). No new libraries. Catalog seed pack `1.0.35-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.33.

- **A Related box on records.** An open record shows the records it is bridged to, one list per kind of bridge, and you add and remove them there. The bridges (bridging records) join two records without either one holding a field for the other, so a Schedule can have many integrations and an integration can be on many Schedules. Seven kinds come with VBA: an integration on a Schedule, and the pairs of the Environment (Event and Schedule, Schedule and Location, Event and Location, Knowledge and Location, Knowledge and Event, Knowledge and Schedule). The same list shows from either end.
- **An integration on a Schedule runs at the Schedule's times.** Open a Schedule (Environment → Schedule) and use **Add an integration** in its Related box. From then on that integration runs when the Schedule says, and its own **Every (seconds)** is used only to try again after a run that failed. An integration on no Schedule runs on Every (seconds), as before. The Related box on the Integration says which of the two applies and when the next run is.
- **Timing.** Each integration on a Schedule has a **Timing**: at the time, or a number of minutes before or after it. "Ledger export at the time, Audit report 15 minutes after" is two integrations on one Schedule.
- **Schedules have Starts at.** A Recurring Schedule counts from **Starts at** ("every 1 day from 1 November, 23:00"). Days, weeks, months and years follow the calendar in the install's time zone, so 23:00 stays 23:00 when the clocks change, and the 31st falls on the last day of a shorter month. With Starts at empty, the count starts when the Schedule was made; the Related box says so.
- **What a Schedule does not do.** Only an **Active** Schedule runs anything. A Schedule's past times never run for an integration added later. After the server was stopped, the latest missed time runs once at the start. 
- **A run that fails is tried again.** An integration on a Schedule whose run failed runs again every **Every (seconds)** until a run succeeds; its Related box says so. After five failed calls in a row it stops with status **Error**, as an integration on no Schedule does. A failure from before it was put on the Schedule is not tried again: it waits for the Schedule's next time.
- **A Schedule's Integration and Location fields are retired.** A Schedule had one of each, and nothing read them. Both are now bridges (many of each). On the first start the values your Schedules hold are carried over to bridges. **Check this after upgrading:** an integration that was named on a Schedule now runs at that Schedule's times, not every few seconds. The start-up log names those Schedules. To put one back on its own timer, remove it from the Schedule.
- **Retired fields refuse new values.** A save that sets `integration_id` or `location_id` on a Schedule answers `400 RETIRED_FIELD` and says what to do instead. Before, a retired field took the value and did nothing with it.
- **Fixed: Preview with in the print template maker stopped at 300 records.** It listed only the 300 oldest records of the type, so an install with more invoices than that could not preview a template with a recent one. It now lists them all.
- **Removed:** the rule "That integration already has a schedule" (an integration can be on several), the read-only Relations panel (the Related box replaces it), and the Records Editor address `?record=<id>` that only that panel's links used.
- **Over the API:** `GET /api/catalog/relation-kinds` lists the kinds of bridge. `GET /api/records/<id>/relations` adds `groups` (per kind: heading, the bridge's own fields, a note, the rows). `POST /api/records/<id>/relations` with `{ "kind", "record_id", "data" }` adds a bridge from either end. `PATCH /api/relations/<id>` with `{ "data": { "offset_minutes": 15 } }` changes its Timing; `DELETE /api/relations/<id>` removes it. A record save that sends `relations` keeps the bridges it lists as they are, and is refused when a bridge joins the wrong two types.

## 1.0.34 — print templates in one place, every pick list value can be edited

No migrations. No new libraries. Catalog seed pack `1.0.34-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.32.

- **Print templates are in one place.** Records Editor → **Print Templates** is where templates are made and changed. The **Print Templates** tab in Custom Records, which listed the same templates as raw fields with the layout as JSON, is gone. To have it back, tick **Show as tab** on the Print Templates type in Records Editor → Type.
- **Every template at once.** The **Record type** list on Records Editor → Print Templates opens on **All record types**: one list of every template, grouped by record type, with a **Record type** column. Each type in the list shows how many templates it has ("Shipments (1)"), so the Packing Slip, the Production Run and the Stock Receipt are found without trying each type. **New Template** asks which record type it prints. The maker shows **Prints** (the record type) beside the template's name.
- **Fixed: a link to one record type's templates opened another type.** `…/records-editor?tab=print&type=<type>` always opened Transactions. It opens the type named.
- **Every pick list value can be edited.** Records Editor → Picklist → **Expand**: each value has **Edit**, also the values that come with VBA. For those you can change the **Label** and untick **Offered in lists**; both are kept when VBA is upgraded, and the value is marked "comes with VBA, changed here". Their **Developer value** stays, because shipped buttons, posting rules and scripts name it.
- **One list of values.** A picklist showed its values twice (a table, then "Existing options" with a × on each). It shows them once; **Delete** is a button on each value you added.
- **Fixed: a deleted value that comes with VBA came back at the next start**, after its records had been moved to the replacement. Such a value is no longer deleted; hide it instead (the message says how).
- **Over the API:** `GET /api/print-templates` without `type` lists every template. `PATCH /api/catalog/value-sets/<name>` with `label` or `active` works on a value that comes with VBA (`edited: true`, and `shipped_label` on GET); `new_api_value` and `sort_order` on such a value, and `DELETE` of it, answer `400 SYSTEM_VALUE`.

## 1.0.33 — Units Shipped in the stock unit, renamed values followed into rules, home slides on light themes

No migrations. No new libraries. Catalog seed pack `1.0.33-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.31.

- **Units Shipped counts the product's stock unit.** A shipment line of "1 box" of a product that comes in boxes of 10 now counts 10, in the Units Shipped statistic and in the shipment's own **Units shipped** total. Before, both counted the typed quantity (1). A line that has no stock-unit quantity counts its typed Shipped as before: lines saved before 1.0.32, and lines with no product. Statistics already fed from shipment lines are moved over on the first start and recomputed; where no line was shipped in another unit, no value changes.
- **A renamed pick list value is followed into the rules that name it.** Renaming a developer value (or deleting a value with a replacement) rewrote the records; it now also rewrites every rule that names the value: a statistic's filters, a lookup field's filter, a summary field's filter, and on Custom Record types the stock posting values, the statistics feed filter and buttons. Records Editor → Picklist shows how many rules name a value before you change it, and a statistic whose filter changed is recomputed, so its graph stays as it was.
- **Deleting a value that only rules name asks for a replacement.** Before, a value no record held was deleted even when a filter or a button still named it.
- **Home slides on the Light and Dusk themes.** The Versa AGi home slides are designed for a dark background; on a light theme their pale text was washed out. On a light theme each slide now keeps a dark panel behind it. Dark themes are unchanged. An install whose "Versa AGi styles" page was not edited receives this on the first start.
- **Fixed: a brand-new install's main Location did not hold stock until the second start.** The step that ticks **Holds stock** on the Primary Org's main Location ran alongside the step that creates that Location, and found none. It now waits for it, so a new install can receive and ship stock at once.
- **Fixed: deleting a value the picklist does not have.** With a replacement it rewrote the records that held that text and then answered 404. It now answers 404 first and changes nothing.
- **The site pack no longer carries a time zone.** The install time zone is written from each host on its first start; `npm run site:export` now leaves it out of the pack.
- **Over the API:** `GET /api/catalog/value-sets/<name>?usage=<value>` adds `rules`; a rename and a delete with a replacement answer `meta.rules`; `DELETE` of a value that rules name answers `409 REPLACEMENT_REQUIRED`. The Shipments feed's Value field is `line_stock_qty`.

## 1.0.32 — the open gaps: pick lists you can edit, units on invoices and shipments, your own buttons

No migrations. No new libraries. Catalog seed pack `1.0.32-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.29.

- **Pick lists can be edited.** A value has a **label** (what people see) and a **developer value** (what records store). Records Editor → Picklist → a picklist now lets you change the picklist's own label and description, a value's label, and whether a value is still offered. You can also **rename a developer value**: VBA shows how many records and lines use it, and rewrites every one. What ships with VBA stays as the release has it; picklists and values you added are yours to change.
- **Fixed: deleting a used value.** Deleting a picklist value with a replacement only looked at records held in memory, so on a database install the value stayed on its records. It now counts and rewrites the stored records and lines.
- **A hidden value still reads right.** A record that holds a value no longer offered (a transaction saved as Quote) shows its label, on screen and in print, and its form keeps it as "Quote (no longer offered)".
- **Units on invoice and shipment lines.** Transaction lines and shipment lines get a **Unit** tied to the product: "2 box" of a product that comes in boxes of 10 is 20 in stock. Create shipment carries the unit across; shipping takes the right quantity out; the invoice's Unit cost is filled per its own unit (the cost of a box, not of one). Receive stock keeps the bill line's unit. The old free-text Unit on shipment lines is hidden; lines saved before still ship by their Shipped quantity.
- **Buttons you declare.** A Custom Record type can have its own buttons on an open record: each sets one field and saves ("Mark received" sets Status to received), shown only while a field has a value if you like. Records Editor → the record type → **Buttons on an open record**. Clone and Convert to invoice are now declared the same way as the other buttons.
- **Statistics take a second filter.** A statistic fed from records has **And only where … equals …**: both conditions must hold ("Shipped or Delivered" and "this product").
- **Printed money.** Formula fields that are amounts of money (Line cost, Margin, a run's extra cost) print with the currency sign, and so do totals of them (a receipt's Total cost). Records Editor → a Formula field → **An amount of money** marks your own.
- **An invoice with shipments is not deleted.** The message names them; delete them first.
- **Fixed: a setting changed just after a restart could be lost.** The first visit to a page after a start made VBA read its catalog (record types, fields, picklists, layouts) from the database again and lay it over what was in memory, so a change saved a moment earlier could disappear. The catalog is now read once per start.
- **Fixed: a lookup field to a record type nobody had opened yet.** Adding a lookup to Locations or Products was refused as an unknown type until someone had opened that tab once. Found by upgrading a 1.0.20 backup straight to this version, which is now a tested path (Ops Manual, section 5.2.30).
- **Over the API:** `PATCH /api/catalog/value-sets/<name>` edits a picklist or one value (`api_value`, `label`, `active`, `new_api_value`); `GET …?usage=<value>` counts where a value is used and `?all=1` lists hidden values too; `POST /api/records/<id>/action` presses a button; `PATCH /api/catalog/record-types/<name>` takes `actions`; statistics take `source_filter_field_2` and `source_filter_value_2`; fields take `is_money`.

## 1.0.31 — Bills of Materials, production runs, alphabetical pick lists

No migrations. No new libraries. Catalog seed pack `1.0.31-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.28.

The third stock release.

- **Bill of Materials.** A product ticked **Made here** has a new table, **Bill of Materials**: each material, the quantity for one, and its unit ("180 g" of filament for one printed part). A material can itself be a made product with its own bill, so a boot's bill names its parts and each printed part's bill names its filament. A bill can't lead back to its own product. The product's Stock section shows **what one costs** from its bill at today's average costs, and **Used in**: the products whose bills name it.
- **Production Runs** (Production → Production Runs, numbered PR-0001): what was made, how many, where. The run's **materials are filled in from the bill** for the quantity made: **Planned** is the bill's figure, **Used** starts the same, and you change Used to what really went in (a failed print uses more). Change the quantity and Planned follows; a Used you changed is kept. **Fill from bill of materials** does it again on demand. An **Extra Costs** table takes machine time, labour or a fixed amount.
- **Done moves the stock.** Setting a run to **Done** takes the materials out of stock at their average cost and puts what was made in, at **(materials + extra costs) ÷ quantity made**. The run shows Materials cost, Extra costs, Total cost and Cost per stock unit: an estimate while it is open, the real figures once Done. Setting it back undoes it. One run per level: print the parts in one run, assemble in another. A run that uses more parts than you have is allowed; the part shows **Below zero**.
- **Units Produced.** A statistic that names Production Runs, with Date and Value left empty, counts what Done runs made by their Finished date (as Units Shipped does for shipments).
- **Unit lists offer the product's own units.** On a receipt, count, move, run or bill line, the Unit list now shows only that product's stock unit and its Units, and changes when you pick another product.
- **Two more print templates:** **Production Run** (materials with Planned and Used, extra costs, totals) and **Stock Receipt**.
- **Quote is gone; Estimate stays.** They were the same thing under two names. Quote no longer appears in Document kind, and its print template is archived where nothing uses it. Transactions already saved as Quote stay as they are and still convert to an invoice.
- **Pick lists are alphabetical.** Every list you pick from is now in order of its names: organizations, Locations, products, contacts and other records, users, record types, fields, pages, and the values of a picklist. The exception is a picklist whose values follow a process or a sequence (Status: Draft, Packed, Shipped, Delivered; Priority; units of time): it keeps its own order. A picklist of your own says which it is in Records Editor → Picklist: **Keep this order**. "Other" is listed last.
- **Over the API:** `POST /api/records/<run id>/fill-materials`; `GET /api/stock/products/<id>` adds `bom` (cost of one) and `used_in`, and `?part=units` answers just the product's units; `PATCH /api/catalog/value-sets/<name>` with `keeps_order`. Recipe: `docs/agents/stock.md`.

## 1.0.30 — shipments take stock out, Stock Moves, and four gaps closed

**One migration: run `npm run db:migrate`** (`0026_stock_posting_skip`). No new libraries. Catalog seed pack `1.0.30-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.27.

The second stock release. Bills of materials and production runs follow in 1.0.31.

- **Shipping takes stock out.** Setting a shipment to **Shipped** (or Delivered) takes each line's Shipped quantity of a stocked product out of its **Ship from** Location, at the product's average cost. Setting it back to Draft or Packed puts the stock back. Lines without a stocked product (a service, freight, a text-only line) move nothing, and a shipment of only such lines needs no stock Location. A shipment that would take stock out of a Location that doesn't hold stock is refused (`NO_STOCK_LOCATION`). Stock may go below zero; the product then shows **Below zero**. While a shipment has taken stock out, the products and quantities on its lines stay as they are; boxes, descriptions, tracking and dates can still change.
- **Shipments shipped before this version take nothing out.** The upgrade lists every shipment already Shipped or Delivered, and they never touch stock, whatever is saved on them later. Each says so when opened.
- **The invoice gets its cost.** When a shipment made from an invoice ships, each invoice line it fills that has no **Unit cost** gets the product's average cost, so the invoice's Cost total and Margin calculate. A Unit cost already there is never changed.
- **Stock Moves** (Production → Stock Moves, numbered SM-0001): stock from one Location to another. Status **Moved** takes the lines out of From and into To at the same cost; back to Draft undoes it.
- **Information only lines on an invoice.** A new tick on each line of a Transaction, **Information only (not shipped)**: the line prints on the document but never goes onto a shipment. Use it to list the parts of an assembled product at no charge beside the product that carries the price and ships.
- **Correcting an invoice that has shipments.** An invoice line that a Shipped or Delivered shipment was made from can't be removed; the message names the shipment and gives the steps. A shipment whose lines no longer match its invoice shows a notice with the steps, and has a new button, **Take the lines from the invoice again** (while it is a Draft or Packed). User Manual, "Correcting an invoice after it has shipped".
- **Printed documents show who issued them.** Invoices, estimates and quotes now print the transaction's **Issuer** at the top (name, address, logo), not always your Primary Org; a transaction with no Issuer prints the Primary Org as before. The packing slip prints the organization its Ship from Location belongs to. The shipped templates are updated on installs that have not edited them; in an edited template, set the top block's Organization to Issuer and tick **Your organization when it is empty**. A Location's **Address line 1** and **Address line 2** now print too (before, only its Address field did).
- **Records Editor sets what a Custom Record type does.** On a Header-and-lines Custom Record type: **More tables of lines**, **Records of this type move stock** (in, out, move or count, with its Status, Location, Product and Quantity fields) and a **Ready feed for statistics**. On a lines field: **Lines table**; on a Picklist field: **This is the unit of a quantity**. Built-in types show what VBA set for them.
- **Two faults fixed in Records Editor.** A Custom Record type made there could not hold records on a database install ("is not registered"); it can now, and deleting a Custom Record type that still has records is refused (delete the records first, or retire the type). Editing a field's Formula, Calculated default, lookup filter, Summary or Number automatically changed nothing, because the form never sent them; it does now.
- **Buttons come from the record type.** Create shipment, Receive stock, Fill with this Location's products and the new Take the lines button are declared on their record types (`actions`), and what an action says after it ran now stays on screen.
- **Over the API:** `POST /api/records/<shipment id>/lines-from-invoice`, `GET /api/records/<id>/notices`; `PATCH /api/catalog/record-types/<name>` takes `line_groups`, `stock_posting` and `statistic_feed` on Custom Record types. Recipes: `docs/agents/stock.md`, `docs/agents/shipments.md`.

## 1.0.29 — stock: the ledger, units, receipts and counts

**One migration: run `npm run db:migrate`** (`0025_stock_ledger`). No new libraries. Catalog seed pack `1.0.29-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.26.

The first of three stock releases. This one keeps stock per product per Location and brings it in; shipments taking stock out and moving stock between Locations follow in 1.0.30, bills of materials and production runs in 1.0.31.

- **Stock per product per Location, kept as a ledger.** Every change to stock is a movement that is never changed or deleted; on hand is their sum. A Location keeps stock when **Holds stock** is ticked on it. On the first start, your own organization's main Location gets the tick, so a business with one place can start at once.
- **Products say what they are for and how they are counted.** New on a product: **Sold**, **Made here**, **Used in production**, and **Stock unit** (each, g, kg, m, spool and more; the list is in Records Editor → Picklist → Units of measure). Stock is kept for products of Kind Product. Each size you stock is its own product.
- **Units that convert.** A product's **Units** table says what else it comes in: "spool = 1,000 g". Receipts and counts can then be entered in any of them ("2 spool", "1.5 kg") and are kept in the stock unit. A unit the product does not have is refused with the units it does have. Once a product has stock, its stock unit stays.
- **Reorder levels.** A product's **Reorder Levels** table gives a level per Location; below it the product shows as **Low**.
- **Stock Receipts** (Production → Stock Receipts, numbered SR-0001): stock coming in at a Location, each line a product, quantity, unit and unit cost. Setting Status to **Received** puts the lines into stock. A vendor bill has a **Receive stock** button that makes a Draft receipt of its product lines not yet received, at the bill's prices.
- **Stock Counts** (Production → Stock Counts, SC-0001): what was counted at a Location. **Fill with this Location's products** lists what VBA has there with **On hand**; enter **Counted** and set Status to **Done**, and each difference is written as a correction. The first count at a Location is how you enter its opening stock (with a cost per stock unit for products that have none yet).
- **Value at average cost.** Each receipt blends its cost into the product's average; stock going out takes the average. On hand × average cost is the stock value.
- **Posted means posted.** A Received receipt or a Done count cannot have its lines or Location changed, and cannot be deleted. Set its Status back first: that writes the opposite movements, and you can change it and set it again. A copy (Clone) starts as a Draft. A product with stock movements, or a Location with stock on hand, is not deleted.
- **See it.** A product shows its **Stock**: on hand, average cost and value, each Location with its reorder level and flag, and its movements with the documents that made them. Production → **Stock** lists every product at every Location, filters by Location, **Below zero** or **Low**, and exports CSV.
- **Several tables of lines on one record.** A product now has its variants, its Units and its Reorder Levels as three separate tables. Any Header-and-lines type can have more tables of lines (the record type's `line_groups`, a field's **Line group**); a save through the API sends each line with its `line_group`.
- **Over the API:** `GET /api/stock`, `GET /api/stock/movements`, `GET /api/stock/products/<id>`, `POST /api/records/<bill id>/receipt`, `POST /api/records/<count id>/fill-products`. Recipe: `docs/agents/stock.md`.

## 1.0.28 — the print template maker; Required fields on every save

No migrations. No new libraries. Catalog seed pack stays `1.0.27-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.25.

- **Make and change print templates on screen.** Records Editor → **Print Templates**: choose a record type and see its templates with their Order, Use when, page and where each came from (**Shipped**, **Edited** on this install, or your **Own**). **New Template**, **Edit**, **Duplicate**, **Archive** (shipped ones) or **Delete** (your own), and **Reset to shipped** for a shipped template you changed.
- **The maker:** blocks on the left (Text, Fields, Organization, Lines table, Signature, Page number, Columns, Divider, Spacer) to drag onto the page or click to add; the page in the middle with its header bands, body and footer bands; the settings of whatever you click on the right. A band's **Shows on** (every page, first page, every page after the first, last page, or chosen pages) is set there, and **How it prints** shows which band lands on which page. **Preview PDF** prints a real record with the template before you save it. The layout's JSON is there too, for exact edits.
- **Required fields are checked on every save.** The forms always asked for them; saves through the API did not, so an agent or script could leave them empty. Now a save that leaves a Required field empty answers `400 REQUIRED_FIELD` naming it (and the line, for lines fields). A new record must fill them; an existing record is refused only when the save empties one it had, so records saved before still save. A Required field with a default value takes it on a new record. Fields VBA works out (Summary, Formula, read-only, Number automatically) are not asked for, and Configuration (page elements) asks for the Record or the Filter only when its Selection uses it, as on screen.

## 1.0.27 — printing to PDF; one map of what VBA can do

**Run `npm ci` before the build**: this release adds a library (pdfkit, which makes the PDFs). No migrations. Catalog seed pack `1.0.27-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.24.

- **Print any record to PDF.** An open record has a **Print** menu: choose the template (the one that fits the record is chosen), then **Open PDF**, **Download PDF**, or **Save PDF to Documents & Photos**. The PDF is made by VBA itself, so it is the same for staff and for agents, and installs need no browser on the server.
- **Ready-made templates:** **Invoice**, **Estimate** and **Quote** for Transactions (chosen by Document kind) and **Packing Slip** for Shipments: your letterhead and logo, the customer's address, the lines with money or quantities, totals, notes, and on the packing slip Ship to, Ship from, carrier and tracking, Units shipped and a **Received by** signature on the last page.
- **Long documents continue properly.** The lines table carries on to the next page with its column headings repeated, pages after the first get a "(continued)" header instead of the letterhead, and every page says **Page n of N**.
- **Print templates are records** (Custom Records → **Print Templates**): which record type they print, **Use when** (e.g. Document kind = invoice), paper (Letter, A4, Legal), orientation, margins, font, and a layout of header and footer bands and body blocks. Each band shows on every page, the first page, every page after the first, the last page, or chosen pages. Any record type can have templates. Until the template maker arrives (1.0.28), a layout is changed by editing its JSON or through the API; a layout that names a field the type does not have is refused with the reason.
- **Shipped templates stay yours once edited.** A later release updates a shipped template only while it is unchanged on the install. To stop using one, set its Status to Archived.
- **Over the API:** `GET /api/records/<id>/print` returns the PDF, `POST /api/records/<id>/print` keeps it on the record, and `GET /api/records/<id>/print-templates` lists the choices.
- **One map of everything VBA can do, for agents.** `docs/agents/capabilities.md` lists every record type, field behaviour, save rule, record action and capability, with its route or screen and a link to the recipe and the design document, plus what is not built yet. `AGENTS.md`, the agent recipes and `GET /api` (`docs.capabilities`) point to it first, so an agent finds what exists before it builds something again. Every release updates it.

## 1.0.26 — Shipments

**One migration: run `npm run db:migrate`** (`0024_record_number_counter`). Catalog seed pack `1.0.26-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.23.

- **Shipments under Production.** A new tab, Production → **Shipments**, records what left in boxes for a customer: Shipment number, Status (Draft, Packed, Shipped, Delivered), Customer, **Ship to** (only that customer's Locations), Ship from, Invoice, Project, Ship date, Carrier, Tracking number, Boxes, Delivered date, Received by, packing notes and **Documents & Photos** (the carrier's receipt, a photo of the boxes). Each line is a product: SKU / variant, Description, Unit, **Ordered**, **Shipped before**, **Shipped**, **Backordered** and **Box**. **Units shipped** totals the Shipped column.
- **Create shipment from an invoice.** An invoice (Treasury → Transactions, Document kind Invoice) has a **Create shipment** button. It makes a Draft shipment of what the invoice still owes and opens it: the product lines with their quantities, the invoice's customer, its Primary address as Ship to, your own address as Ship from, and the project. Ship part now and the rest later: change Shipped on a line, and the next **Create shipment** offers only what is left, with Shipped before filled in. When everything is on a shipment, it says so. Invoices from an integration (Wave) can be shipped too. The invoice lists its shipments under **Linked from**. Over the API: `POST /api/records/<invoice id>/shipment`.
- **Units Shipped feeds itself.** A statistic whose Source record type is Shipments, with Date field and Value field left empty, takes the ready feed on save: the Shipped quantities, dated by each shipment's Ship date, counted when the shipment is Shipped or Delivered. A Draft or Packed shipment does not count until it is marked Shipped.
- **Numbers given automatically.** Shipments are numbered SH-0001, SH-0002 and so on when they are first saved. The number is the shipment's identity: it is read-only on screen, and a save through the API that types or changes it is refused (`400 NUMBER_IS_AUTOMATIC`); an update that leaves it out keeps it. Clone takes the next number. Any header Text field can do the same: Records Editor → the field → **Number automatically**, with a prefix and number of digits. The number is taken in the same database step that saves the record, so two people saving at the same moment never get the same number, a save that fails uses none up, and a deleted record's number is not given again. Numbering starts after the highest number already in use.
- **A statistic filter can match several values.** In **Only lines where … equals**, values separated by commas match any of them (`shipped, delivered`).
- **The records list of a Header-and-lines type can show chosen columns.** Turn on **Show as column in the records list** for header fields in Records Editor, and the list shows only those. Shipments start with Name, Shipment number, Status, Customer, Ship to, Ship date, Units shipped and Tracking number. A type with none chosen lists every header field, as before.
- **A new record with no Status takes the Status field's default.** Before, a record created without a status was always Active. Shipments start as Draft, and a Policy created through the API without a status is now Draft, as on screen. A Status sent inside `data` now counts when none is sent beside it.

## 1.0.25 — lookups that follow another field; statistics dated by the record

No migrations. Catalog seed pack stays `1.0.23-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.22.

- **A lookup can offer only the records that match another field of the same record.** In Records Editor, a Lookup field's **Only offer records where** now has **or equals this record's field**: a Ship to lookup on Locations can offer only the chosen Customer's Locations. The list says "Pick Customer first" until the Customer is set, and changing the Customer clears Ship to. On a line, the field is read from the same line.
- **Saves hold only records a lookup offers.** A lookup with a filter (the fixed ones such as Vendor = organizations of type Vendor, or the new kind) is now checked when it is saved, on screen and through the API: a record the filter does not offer is refused with `400 LOOKUP_NOT_OFFERED` and the reason. Only a lookup that changed, or whose Customer (the field it follows) changed, is checked, so records saved before still save.
- **A statistic fed from lines can be dated and filtered by the record's own fields.** The Date field and Only lines where now also list the record's fields (under **Record fields**), which every line of the record shares: units shipped per month from shipment lines, dated by the shipment's Ship date and counted only when its Status is Shipped.

## 1.0.24 — only fields the type has are saved

No migrations. Catalog seed pack stays `1.0.23-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.21.

- **A save that sends a field the type does not have is refused.** Before, a script or agent that sent a misspelt field (`trackng_number`), a field of another type, or one that was never added got `200`, and the value was stored where no form, listing or report shows it. Now the save answers `400 UNKNOWN_FIELD`, names the fields it does not know, suggests the nearest real one ("did you mean `tracking_number`?") and lists the type's fields. Nothing is saved. This covers creating and updating records, adding lines, attaching files, and creating and updating organizations.
- **A field sent beside `data` instead of inside it is refused.** `{"name": "Acme", "phone": "555"}` used to save the name and drop the phone without a word. It now answers `400 FIELD_OUTSIDE_DATA` with where to put it.
- **Nothing changes for the screens or for data already stored.** Hidden fields still save. A value a record already holds under a name that is not a field (some integrations write these) is kept when the record is edited; only new or changed values are checked. An unknown field sent empty is dropped instead of refused.
- Not checked: copies made by Clone and Convert to invoice (they copy what is stored), records received through an Integration (the sender may have fields this install does not), and the sample pack.

## 1.0.23 — files on every business record

No migrations. Catalog seed pack `1.0.23-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.20.

- **Documents & Photos on every business record.** Until now only Assets could hold files. Transactions, Contacts, Projects, Policies, Hats, Products, Services, Sales, Promotion & Marketing, Inspections & Reports, Staff, Messages, Reviews, Examinations, Certifications & Awards, Knowledge, Events, Locations, Schedules and Vehicle Mileage Logs now have a **Documents & Photos** field, and so does every organization: vendors, customers, partners, branches and your own. Up to 10 files of 20 MB each, as on Assets. A form whose layout was saved before gets a **Documents** section at the end; untick the field there to keep it off.
- **Attach files over the API in one call.** `POST /api/records/<id>/files` (or `/api/organizations/<id>/files`) takes one or more files and adds them to the record; `DELETE …/files/<file id>` takes one off. Before, a script had to upload, read the record, merge the list and save it, and a save that sent only the new file replaced the others.
- **Attachments are checked when saved.** A file that is not stored on this install, text that is not a list of files, or more than 10 files is refused with the reason. The file's name, type and size always come from the stored file. Before, all of these were accepted and the form then showed nothing.
- A record type with no Attachments field answers the one-call upload with how to add one, instead of a save that looked fine and stored nothing visible.
- **The Time zone list on Settings follows the theme.** In Slate, Dark and Architect, Settings → Modes → Time zone opened as a white list with light text. It now opens in the theme's colours, like a statistic's Time zone, which was not affected.

## 1.0.22 — values sent as lists; time zone pickers

No migrations. Catalog seed pack stays `1.0.21-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.19.

- **A Filter saved through the API as a JSON list no longer breaks an Integration.** Record values are text. A caller that sent a Filter as a list (`"flow_filter": [{…}]`) instead of as text (`"flow_filter": "[{…}]"`) had it stored as a list, and every record that reached that line failed with `(e ?? "").trim is not a function`. Values sent as lists, numbers or true/false are now stored as their JSON text, and lines already stored that way read as text, so an affected Integration works again after the upgrade with no re-save.
- **The add-lines call keeps a list too.** `POST /api/records/<id>/lines` turned a list into the text `[object Object]`. A Filter saved that way could not be read, so it let every record through. It now stores the list's JSON text. A Filter already saved as `[object Object]` has to be set again.
- **Time zone pickers list every zone.** Settings → Modes → Time zone and a statistic's Time zone are now drop-downs grouped by region (America, Europe, …). Before, the list only offered names matching what was already in the field, so it looked empty.

## 1.0.21 — time zones for statistics

No migrations. Catalog seed pack `1.0.21-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.18. **Coming from 1.0.17 or older: set the data key before the first start (Ops Manual 5.2.15).**

- **A statistic's days no longer depend on the server's time zone.** Before, a Start datetime such as 12 Nov 2026 00:00 was read in the zone the server process ran in, so the same statistic fell on different hours on an Eastern install and a UTC install, and an Integration between them refused every value ("Header settings differ"). Moving an install to another host could also shift its graphs.
- **Install time zone** (Settings → Modes → **Time zone**). The first start of 1.0.21 writes the host's zone there once; from then on it does not follow the server. Health shows it as `time_zone` (and the server's own zone as `process_time_zone`). **If the server runs in a different zone from the business (many cloud servers run in UTC), check this setting after the upgrade.**
- **Time zone on each statistic** (Frequency section, after Start datetime). A new statistic takes the install zone. The upgrade gives every existing statistic the install zone, which is the zone its values were stamped in, so no graph moves. Start datetime and every step are read in the statistic's own zone, on the server and on every screen, whatever zone the viewer is in.
- **Days, weeks and months step by the calendar** in that zone, so a daily statistic keeps one step per day across the clock change in March and November. Hours, minutes and seconds are fixed lengths of time.
- **Integrations carry the zone.** A statistic travels with its Time zone and the copy takes it (the source wins), so the copy's steps fall on the source's days. If a value is still refused, the message names both zones. To repair copies made by 1.0.20, upgrade both installs and use **Resend all** on the sender.

## 1.0.20 — integrations and access tokens

Three migrations (`0021`–`0023`): run `npm run db:migrate` as on every upgrade. Catalog seed pack `1.0.20-r3`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.17. **Coming from 1.0.17 or older: set the data key before the first start (Ops Manual 5.2.15).**

- **Breaking: HTTP Basic sign-in is gone.** Scripts that post statistic values with an email and password (`curl -u …`) get `401` with a message pointing here. Give them an access token instead (below). Basic skipped the sign-in check that slows password guessing, so it had to go.
- **Access tokens.** A Credential with Auth type **Access token** has an **Issue token** button. The token is shown once, with a Copy button; VBA keeps only a fingerprint of it. Issuing again ends the old token at once; setting the Credential to Archived stops it. Each token acts as its own **System** account (Users → System), which never signs in. A token works only where its Integration allows: the record types on its lines, and only the records its filters let through. Ten bad tokens in a minute from one address wait a minute.
- **Integrations between two VBA installs.** Collaboration → Vendor → **Integrations** now runs:
  - **Direction** (send or receive) and **Mode** (push or pull), so records can go either way, started from either side. Your LAN install can **pull** from versa-agi.com without a public address.
  - **One line per record type**, each with a **Filter** built from that type's fields: equals, is not, contains, starts with, is empty, **is one of** (a comma-separated list, on any field, IDs too), **on or after** and **before** (dates, including Created and Last modified).
  - Statistics go across with their values. A value can never land on the wrong day: if the two sides' statistic settings differ, the value is refused and the reason shown.
  - **A delete at the source never deletes your copy.** The copy says "Deleted at the source on …" and stays; a deleted value stays too, marked.
  - A received copy says it is kept in step by an integration: the source wins, so edits there are replaced on the next sync.
  - **Run now**, **Resend all** (push) and **Pull everything again** (pull) on the Integration. **Every (seconds)** sets how often it runs; **Last run**, **Last result** and **Last error** show how it went. Last result says what was sent, or for a pull which window it covered (from the last successful run's edge to the partner's "now", in the partner's clock) and how many records were new: the window rolls forward even when nothing changed.
  - Changes VBA makes itself go across too: a vendor bill re-totalled because an invoice line now uses it, an estimate marked Converted. Five failed sends in a row, or a refused token, set it to **Error** and keep everything queued.
- **Credentials can be used by named people and agents.** A Credential now has a **Users** list. A person or agent on it, signed in with their own account, can fetch the secret from a script (`GET /api/credentials/<id>/secret`), so an agent's script uses the stored vendor key instead of a copy pasted into the script. Anyone not on the list, administrators included, is refused and told to ask the Primary User. Screens still show the secret to no one. Each use sets **Last used** on that person's line.
- **Exchange** (Collaboration → Vendor → Exchange) lists every record and value that went out or came in, and what happened to it: ok, skipped (filter), pending (will retry) or error (with the reason). An Integration's Exchange rows are also under "Linked from" on the Integration.
- **The old Integrations page is gone.** It showed example data, not your records. Anything found in its table, or in the old integration lines on vendors, is now an Integration record with status Standby and a note saying where it came from.
- **Public access templates.** `deploy/nginx/vba.conf` and `deploy/caddy/Caddyfile`: HTTPS, the headers VBA needs, 25 MB uploads, `www` redirect, the app on 127.0.0.1 only. Ops Manual section 2.9.
- Element filters (Page Builder) gain the same three conditions: is one of, on or after, before.
- **The default site follows the website of 25 November.** Platforms (`/p/platforms`) opens with "Why choose Versa when ChatGPT, Claude and Copilot exist?", compares five companies (SpaceXSI and Meta added), and gains the part-by-part chart, the voice band and the counted check grid; its search title and description follow. Analysis: the Model providers chart (OpenClaw 74, Hermes 43, Versa AGi 8). Story: the platforms card. Home: Public Access gains "Who it is for" (four cards), slide headings fit a phone, and the Landscape slide's second link goes to the short answer (`/p/platforms#why`). An existing install takes these at the first start where the page is unedited; an edited page stays as it is.
- An upgrade that skips 1.0.19 still receives the Versa page canvases: the site export no longer adds each release's items to the list an install without a ledger treats as already offered.

## 1.0.19

No new migration; still run `npm run db:migrate`. Catalog seed pack stays `1.0.16-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.16. **Coming from 1.0.17 or older: set the data key before the first start (Ops Manual 5.2.15).** Release this after the Versa AGi release that ships the Installer and Runner: the comparison pages name them as available.

- **The Versa pages are part of the default site.** Seven pages, each a canvas: **The Versa story** (`/p/story`), the three chapters **The communicator** (`/p/communicator`), **The ecosystem** (`/p/ecosystem`) and **The network** (`/p/network`), the two comparisons **Analysis** (`/p/analysis`, now OpenClaw, Hermes Agent and Versa AGi on a counted scorecard) and **Versa and the AI platforms** (`/p/platforms`), and **The founder** (`/p/vision`). They link to each other and stay inside your site; only the manuals link to versavoice.ai. The founder photo ships with VBA.
- **The menu lists the story page and the founder page.** The other five are one step from the story page. Analysis is no longer in the menu.
- **Four home slides follow the website.** Technical Overview is a short overview of the three layers with one link to the story; Capabilities has the new sandboxing text; the Founder slide links to the founder page; Landscape shows the counted chart and links to both comparisons.
- **Existing installs get all of this at start-up.** New pages and canvases are added once; a canvas you delete stays deleted. A page or a canvas setting you changed is kept, and the server log names it. Before, only pages you already had were updated.
- **Pages follow your theme button.** A full HTML page with its own light and dark design now follows the site's theme (Light and Dusk show its light design; Slate, Dark and Architect its dark one). Before, it followed the visitor's computer setting.
- **Links to a section of a page work** (for example the story page's "The founder" button).
- **Up to 12 canvases** (was 4).
- **Backups leave the data key out.** `npm run backup` copies `.env.local` without its `VBA_DATA_KEY` line, so a backup never carries the key to its own secrets. Keep the key apart.
- A canvas that is not in the menu shows "Home > its name" in the bar under the header when you are on it, instead of a lone "-".

## 1.0.18 — security fix

**Upgrade every install.** No migration; still run `npm run db:migrate`. Catalog seed pack stays `1.0.16-r1`. Upgrade steps are in the Ops Manual, section 5.2.15. **Before the first start, set the data key** (`VBA_DATA_KEY` in `.env.local`, commands in 5.2.15) and keep a copy apart from the server and its backups.

- **Fixed: any signed-in user could read stored passwords.** Up to 1.0.17 a Credential's Configuration (for example the system mailbox password) was stored as plain text and sent in full to every signed-in user, member or administrator, through the records API. Secret fields are now **encrypted in the database** and **never sent by the API**, to anyone.
- **What you see:** in a Credential's Configuration, passwords, tokens and keys show as `••••••`; the rest (host, port, user name) shows as before. To change a password, type the new one in place of `••••••`. Saving the form with `••••••` left in keeps the stored password. A clone of a Credential does not copy its secrets.
- **The first start encrypts** every Credential stored before 1.0.18. Nothing to do by hand; the server log says how many.
- **The key** lives in `.data/data-key` (created on first start, readable only by the app's user), or in the optional `VBA_DATA_KEY` setting (64 hexadecimal characters). `npm run backup` does not copy it: **keep a copy of the key apart from your backups.** Without it, stored credentials cannot be read and must be typed in again (system mail stops until then).
- Scripts and agents that read a Credential through the API now get `••••••` for its secrets. VBA's own mail sender reads the real value on the server.

## 1.0.17 — security fix

**Upgrade every install, public ones first.** No migration; still run `npm run db:migrate`. Catalog seed pack stays `1.0.16-r1`. Upgrade steps are in the Ops Manual, section 5.2.14.

- **Fixed: sign-in sessions could be forged.** Up to 1.0.16 the session cookie was plain encoded text that the server trusted as written, so anyone who wrote their own cookie with an administrator role was treated as an administrator by the API and the staff screens. Sessions are now signed with a secret only the server holds, carry an expiry, and are checked on every request; a cookie that is unsigned, altered or expired is refused.
- **Everyone signs in again once** after the upgrade: sessions made by earlier versions are no longer accepted.
- The secret lives in `.data/session-secret` (created on first start, readable only by the app's user), or in the optional `VBA_SESSION_SECRET` setting. Keep `.data` in place across upgrades; losing the secret only signs everyone out.
- The request gate moved from `src/middleware.ts` to `src/proxy.ts` (the Next.js 16 name). It now runs in the server's own runtime and checks the signature too.

## 1.0.16

No new migration; still run `npm run db:migrate` as on every upgrade. Catalog seed pack is `1.0.16-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.13.

- **The Demo canvas (`/p/demo`) is a guided tour** of what VBA does, one section per capability: an opening section, the **Organization board** (divisions, hats and who holds them, records), **Projects** as a Gantt chart, **Jobs and money** (estimate → invoice → vendor bill, lines, margin), **Statistics** (target and catch-up pace, and one statistic filled from the mileage log), **Assets and mileage** (a van with its documents and trips), **Schedules**, **Knowledge** and **Contact**. Each section says where staff edit it.
- New per-canvas setting **Site menu** (Page Builder → Canvas, next to Menu): Off hides the site's top menu on that canvas's page, keeping Home, the canvas list and the canvas's own sub-menu. On by default, including on the Demo canvas.
- **The demo shows sample records only.** A project or schedule you add yourself no longer appears on the Demo canvas.
- **More sample data** with Demo on: a vendor (Acme Metal Supply), a product, a promotion, a review, a converted estimate with its invoice and a vendor bill matched to the job lines, a van with three documents, a mileage log, and a "Business miles" statistic read from it. Sample records go through the same save pipeline as any other record, so their totals and margins are worked out by VBA. Dates follow the install date, so the project, trips and statistics always look current. Demo off removes all of it, including the van's files.
- **New Page Builder drivers:** **Organization board** (divisions with their hats and records), **Transaction → Job and money** (one estimate or invoice with its source, its vendor bills, lines and totals), **Asset → Asset card** (details, document names, latest mileage log), and **Project → Gantt** (the staff Gantt chart on the visitor page). They show in the Spatial Twin and the Cell previews too.
- **Vehicle Mileage Logs moved to Custom Records** (sidebar → Custom Records), next to Pages and Statistics. Custom Records now shows a tab for every type filed there, not only Statistics and Pages. A log is a pre-configured record that points at its vehicle in Treasury → Records, Assets and Materiel; it is not a Treasury tab. Existing logs move with it; nothing else changes (same fields, same API type `treasury_vehicle_mileage_log`, same statistics sources).
- **Technical Overview tells the Versa story.** It opens with the three chapters, in the order the products were built: **the communicator** (VersaVoice AI), **the ecosystem** (Versa AGi) and **the Unified Global Production Network** (both together), each linking to its page on versavoice.ai, with a link to the whole story. Chapter 3 follows up close: the network diagram of four nodes (Tokyo, New York, São Paulo, Johannesburg) meeting in VersaVoice AI and converging on shared human intent, and the three points it rests on.
- **Other Versa AGi pages follow the website.** **Capabilities** now says a VersaVoice account is required. **Deployment** shows the two-step install command and links to the Versa AGi and VersaVoice AI manuals. The styles page carries the new diagram styles.
- **Existing installs get these pages too.** At start-up, a Versa AGi page still exactly as an earlier release shipped it is replaced with this release's version. A page edited on the install is left as it is, and the server log names it.
- **Elements can filter.** An Element in **Filter** mode shows only the records that match its Filter, for example sample records only: `[{"field":"external_id","op":"starts_with","value":"ba_sample:"}]`. Ops: `eq`, `ne`, `starts_with`, `contains`, `empty`, `not_empty`. Integration, Schedule, Inspections, Project, Asset and Organization board Elements accept it, and the Element form's filter builder offers the new comparisons. Before, a saved Filter was ignored and every record showed.
- **Row headings.** A canvas Row can have a visitor heading: a kicker, a headline, a lead line and a note. Edit it under the Row's height settings (**Row heading (visitor page)**).
- **Phone fixes on visitor pages:** the canvas sub-menu is one line that scrolls sideways instead of wrapping over the page; tables scroll inside their card instead of being cut off; Cells in a fixed-height row with several columns no longer overlap when they stack; a Statistics grid of 2 or 4 stacks to one graph per line.
- Fixed: Schedule boards listed extra months out of order (this month first, then older ones). Months are now in calendar order.
- Fixed: sample statistics showed the month before their start in timezones west of UTC (the start was stored as UTC midnight).
- Fixed: `next build` with Demo on could add the sample pack to the database once per build worker (duplicate sample organizations). Start-up writes now wait for the first real start.
- Fixed: with Demo on, every restart rewrote sample records that link to other records (e.g. the Receptionist hat), undoing staff edits to them. A restart now only re-points those links.
- A Location map keeps a usable height in a row set to **Fit content**.
- Visitor header: between 1280 and 1536 pixels wide, where the full menu shows, a multi-word site name shows as its initials (e.g. **VBA**) so it no longer runs into the menu; hovering shows the full name.

## 1.0.15

No new migration; still run `npm run db:migrate` as on every upgrade. Catalog seed pack is `1.0.15-r1`. Back up first with `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.12.

- **Projects, estimates, invoices and bills are linked.** A Project has a **Customer**; a Transaction has a **Project** (one project, many transactions).
- **Bill of materials on Transactions.** Each line can carry Vendor, Unit cost and Markup %. **Unit price** follows Unit cost × (1 + Markup %) until you type a price; **Line total** follows Quantity × Unit price until you type a total; **Line cost** = Quantity × Unit cost. The header shows **Subtotal**, **Cost total**, **Margin** and **Margin %**. **Amount** follows Subtotal + Tax until you type an amount (a bill without lines).
- **Vendor bills.** New Document kind **Bill**. On an invoice line, pick the **Vendor bill** that covered it; **Actual cost** (that line's share of the bill) starts at the estimated cost, and **Variance** shows the difference. The bill shows **Allocated** and **Remaining**. A save that would take a bill past its total is refused, and a bill's Amount can't drop below what is allocated.
- **Convert to invoice** on a quote or estimate made in VBA: copies it into a draft invoice and marks the estimate Converted.
- **Clone** on any record: a "Copy of …" with its lines, ready to edit. A copy never takes another share of a bill.
- **Linked from** under every open record: the records that point to it, by type, with amounts totalled per document kind. On a project you see its estimates, invoices and bills; on a bill, the invoices that used it.
- New field type **Formula** (Records Editor): calculates from fields of the same header or line with + − × ÷, comparisons and SUM, ROUND, MIN, MAX, IF, FIRST. Number fields can have a **Calculated default** that follows a formula until someone types a value. Lookup fields can **only offer** records where a field matches (Vendor shows vendors only).
- Forms show calculated values **while you type**; the server works them out again on every save, for the screen, the API and agents alike.
- **Integrated records** (with an External ID, e.g. from Wave) keep what the integration wrote: no recalculation and no Convert. Clone is allowed and clears the External ID.
- A statistic **fed from records** can read the records' own fields (**Read from: Records**), e.g. invoiced amount per month by invoice date.
- Currency fields take numbers. Organization lookups show the organization's name in tables.
- **API:** `POST /api/records/<id>/clone`, `POST /api/records/<id>/convert`, `GET /api/records/<id>/linked`.

## 1.0.14

No new migration; still run `npm run db:migrate` as on every upgrade. Catalog seed pack is `1.0.14-r1`. Back up first with the new `npm run backup`. Upgrade steps are in the Ops Manual, section 5.2.11.

- New field type **Attachments**: any file type in the `file_mime` list (PDF, Word, Excel, CSV, text, ZIP, pictures including iPhone HEIC), up to 10 files of 20 MB each per field. Pictures show as thumbnails; other files show an icon, name and size, and open or download. Removing a file from a record keeps the stored file, so cancelling an edit never loses a document.
- New field type **Summary** for "Header and lines" records: a read-only total of a lines field (sum, count, smallest, largest, average), optionally only for lines where a field matches, or as a percentage of another summary. VBA works it out on every save.
- A **Lookup** field can point to any record type, system or custom. Forms show a record picker and tables show the record's name. Before, most targets fell back to a list of users.
- **Treasury → Records, Assets and Materiel** has Asset category, VIN / Serial number, Purchase date, Purchase price, Business use %, Current odometer, Next service due, and Documents & Photos.
- New **Treasury → Vehicle Mileage Logs**: one log per vehicle and tax year, one line per trip or day. Total miles, Business miles and Business use % are worked out from the lines.
- A statistic can be **fed from records**: in its new Source section, pick a record type, its date field and the field to total (or count lines), optionally only lines where a field matches. The values fill themselves per step and update when those records change; the values card is then read-only. Example: monthly business miles from the mileage logs.
- **API:** `POST /api/records/<id>/lines` adds lines to a record without resending the whole list (quick entry from an agent or script). `POST /api/statistics/<id>/refresh` recomputes a fed statistic. `POST /api/records/files` uploads an attachment.
- **Backups:** `npm run backup` saves the database, settings and (optionally) the uploads folder. The uploads folder can live anywhere (`VBA_UPLOADS_DIR`), for example a synced drive.
- Tables show dates as "18 Nov 2026" and checkboxes as Yes / No.
- A statistic graph with many steps (e.g. 12 months in the narrow Spatial Twin) shows every other date under it instead of overlapping them.
- Fixed: the Status help text for Rendering Drivers showed under Status on every record type.

## 1.0.13

No new migration; still run `npm run db:migrate` as on every upgrade. Catalog seed pack stays `1.0.12-r1`. Upgrade steps are in the Ops Manual, section 5.2.10.

- A statistic's **Table** view has **Add row** and a **trash** icon on every row. The trash deletes the row after you confirm, so a step entered by mistake can be removed.
- **Enhanced UI** shows every period, one under the other, with its dates and Met / Short / Needed. It has a box for every row in the table. A dashed box is a step with no row; typing a value adds it.
- The Spatial Twin shows the period you are typing in.
- Fixed: the Spatial Twin graph flickered (went blank, then redrew) each time a value was saved in Enhanced UI.
- Fixed: Enhanced UI opened on the newest period. When the first period was full, that was an empty second period, so values meant for the first period were saved as new rows in the second.
- Fixed: pressing Enter in a box with no row saved the value, then showed a false "already seeded" error.

## 1.0.12

No new migration, but still run `npm run db:migrate` before the new process serves traffic: it applies anything the install is missing, such as `0020` on an install below 1.0.9. Catalog seed pack is `1.0.12-r1`; the next start adds the Period target fields to Statistics. Upgrade steps are in the Ops Manual, section 5.2.9.

- A statistic can have a **Period target**: the quota for one period, such as 98 parts a week. It sits in the Frequency section. **Target per Day** (or Week, Month, …) is worked out from it and shown read-only.
- The graph draws the target as a blue line. On the period you are still filling in, an orange dashed line and dots show what each remaining step needs to reach the quota. A pace above Scale High stays at the top edge with its number printed, so the scale never changes.
- Under a single graph, the Spatial Twin and lightbox show **Quota**, **Met**, **Short** (or **Over**) and **Needed**. A blank step between filled steps counts as 0 toward Met.
- Page Builder Statistics Cells draw the same target line and pace.
- Typing Scale High fills in a suggested Scale Division while that field is empty. Your own value is never replaced.
- A statistic's values are edited in place. In the **Table** view, type in the Value cell and press Enter (or click away). There is no Edit form, no Update row, and no Delete on a value row, because the statistic's settings decide which rows exist. Empty a value to clear it.
- New **Enhanced UI** view for a statistic's values, next to **Table** on the values card: one cell per step for one period. Enter saves and moves to the next step, and a full period opens the next one. The Spatial Twin redraws as you type. Your choice of view is remembered.
- In Enhanced UI, each box with a value has a trash icon at the top right. It clears the value, leaving a gap on the graph. 0 is a value and is drawn as 0. "Saved" and error messages show in the card header, so the boxes keep their size.
- Value boxes have up and down arrows. Click for one step, hold to keep going, or press and drag up or down to change the number quickly. Arrow keys work too (Shift for ten at a time).
- **New Record** for a statistic (and the other header-and-lines types) shows the same sections as Edit, instead of one long list of fields.
- Fixed: on a Dynamic Series statistic, New Record put a value into a new period instead of the empty step you picked.
- Fixed: a browser warning about a repeated key when a statistic was open.
- Fixed: on the public homepage, the top of the logo was hidden under the header on shorter screens (for example a laptop or a browser that is not full height). The hero now starts below the header, the logo shrinks to fit a short screen, and on phones the headline wraps instead of running off both sides.
- Fixed: a statistic created or updated through the record API (`POST /api/records`, `PATCH /api/records/<id>`) was stored without Frequency start and Target per step. The API now fills them in the same way the screen does.
- Fixed: on a new install, `node scripts/seed.mjs` finished with an error about a missing `tasks` table. Tasks are Project task lines since 1.0.9; the summary now counts those.
- The User Manual has a Statistics chapter (§4).
- Fixed: a new statistic shows its live graph in the Spatial Twin again while you fill it in.
- Fixed: Start datetime and the date under the graph read like `31 Dec 2025 @ 19:00:00` instead of `2025-12-31T19:00`.
- Fixed: the graph fills the Spatial Twin better, and the last date label under it is no longer cut off.
- Fixed: on a phone, an open record fits the screen instead of running off the right edge.
- Fixed: the tab description shows once at the top, not again inside an open record, and an empty table no longer reads "No yet".

## 1.0.11

Bug fix. No new migration. Catalog seed pack stays `1.0.10-r1`. Upgrade steps are in the Ops Manual, section 5.2.8.

- The Spatial Twin is back on Custom Records → Statistics. Click a statistic’s row or its Graph button to see its graph. The panel had been missing there since Statistics moved to Custom Records in 1.0.7. Your statistics and their lines were not affected.

## 1.0.10

No new migration. Catalog seed pack is `1.0.10-r1`; the next start adds the Hats record type. Upgrade steps are in the Ops Manual, section 5.2.7.

- Executive has a Hats tab next to Projects. A hat holds the purposes, know-how, and duties of a post, the Staff who hold it, and up to 10 images.
- Purposes, Know-How, and Duties are numbered lists. Add, edit, remove, and drag entries into order.
- Records Editor has two new field types: Text list and Multi-lookup (link to several records).
- Every image in a gallery can carry a description.
- Pick a hat with its row button to see the write-up in the Spatial Twin. Images sit on their own page in a grid that grows with the count, up to 5 rows of 2.
- The Spatial Twin has a Print button for Hats and Project Gantts. It opens a print-ready page and the print dialog.

## 1.0.9

Run `npm run db:migrate` before the new process serves traffic. Migration `0020` moves existing Project milestones and Task records onto Project task lines. Upgrade steps are in the Ops Manual, section 5.2.6. Catalog seed pack is `1.0.9-r1`.

- A Project’s lines are its tasks. A task can sit under another task, up to five levels, from the Parent task field or by dragging the row. The old Task record type is removed after the migration copies it.
- Drag a task by its handle to reorder it, place it under the task above, or move it out. A label shows what letting go will do. Arrow keys work on a focused handle.
- Percent complete is a slider. Task notes use the rich text editor.
- Pick a Project in the Projects list with the Gantt button to see its summary and Gantt in the Spatial Twin.
- The Project Gantt shows a status header, task totals, status-colored bars with progress, overdue tasks, the target date, and today, and it fits a narrow Twin pane.
- `/api/tasks` returns task notes as `description` (rich text) and `descriptionText` (plain text).

## 1.0.8

Bug fix. No new migration. Catalog seed pack stays `1.0.6-r3`.

- The phone menu uses the current canvas rows. It no longer keeps old public-link names.

## 1.0.7

No new migration. Catalog seed pack stays `1.0.6-r3`.

- Remove logo clears the image. Menu, home, and footer show the site icon until a logo is chosen again.
- The visitor theme button cycles Light, Dusk, Slate, Dark, and Architect. Settings → Appearance sets the default site theme.
- Home page logo size is 25% to 150%. Menu and footer stay 75% to 125%.
- Statistics and Pages are Custom Records in the sidebar, above Records Editor.
- A Pages body opens as Raw HTML in CodeMirror. Rich text asks before TipTap removes tags.
- A saved layout keeps the ID field where you place it.
- Only one Location per Organization can have Primary address on. The footer Location belongs to the Primary Org.

## 1.0.6

Status fields are picklists. Catalog seed pack `1.0.6-r3`. The next start rebases system Status fields and adds Phone and Email on Location. No database migration.

- The visitor footer address, phone, and email come from the Location with Primary address on. A Primary location is created when none exists.

- Contacts and Credentials use Record status (Active, Archived).
- Products use Product status (Available, Beta, Coming soon).
- Distribution, Executive, Communications, Dissemination, Production, Qualification, and Treasury use Faculty status (Active, Standby, Connected).
- Vendor uses Vendor status (Active, Standby, Connected).
- Organization, Customer, Partner, and Branch use Record status.
- A new record type that does not declare Status receives Record status.

## 1.0.5

Account mail. Run `npm run db:migrate` before restart (`auth_token`).

- Password reset, email confirmation, and a welcome message with a temporary password send once the system mailbox is active.
- Forgot password is hidden on the sign-in page until a mailbox credential is assigned.
- An agent administrator can still set a password through the API without the mailbox.
- Catalog seed pack stays `1.0.4-r2`.

## 1.0.4

Canvas menus, SEO, full HTML pages, and visitor sign-up.

- A signed-in user can view the site while maintenance mode is on.
- A canvas can be one full HTML page.
- The Public menu follows canvas and row menu switches.
- Each canvas has SEO fields. `/sitemap.xml` and `/robots.txt` list the canvases.
- Sky Animation has a site switch and a per-canvas switch.
- Header and footer can be turned off on each canvas.
- Canvas width is percent or pixels. Margin is pixels.
- Custom canvases after the first confirm before they are deleted.
- Email sign-up: the Contact driver's Sign-up form saves each visitor email as a public Contact.
- Page styles: one Pages record can style every HTML row on a canvas.
- Rows can use a Fit content height.
- Demo mode adds its own Demo canvas. It never writes the Primary canvas or canvases staff made. Demo off removes the Demo canvas.
- The demo Showcase canvas is gone.
- A Full page HTML record can hold a sign-up form. The system wires it; page scripts stay off.
- HTML records never cover the site header.
- Section arrows and snap scrolling work on Fit content rows. Tall rows scroll normally.
- Branding → Footer has a Copyright name field.
- The mobile header shows more of the site name.
- New canvases start at 75% width and 48px margin, and 85% width and 16px margin on mobile.
- Renaming a canvas keeps the same canvas.
- `/sitemap.xml` and `/robots.txt` list full URLs.
- Page Builder tabs are Branding, Canvas, Menu, Sky Animation. Appearance moved to Settings.
- The whole public site is stored in Postgres (`site_settings.body`). One database backup carries it. Run `npm run db:migrate` when upgrading.
- A fresh install opens with the Versa AGi site: Primary slides, the Analysis canvas, styles, and menus.
- On phones and tablets, Fit content rows show all their content instead of one clipped screen. The footer link columns center on phones.
- Promotion & Marketing: the Description field is labeled Content. Posts can hold up to 10 images, with a preview.

## 1.0.3

Four more drivers paint on the visitor canvas. Record lists open inside the row.

### Drivers

| Driver | What a Cell can paint |
|--------|------------------------|
| **Integration** | A table: vendor logo, vendor, integration, kind, status. |
| **Schedule** | A calendar. Planned days are teal. Today is gold when that day is on the board. |
| **Inspections & Reports** | The canvas row is labeled **Support Requests**. The table is the inspection records: name, status, summary. |
| **Project** | A table (project fields and task count), or cards that open that project's tasks. |

Schedule records: one schedule per integration, a Location lookup, and Custom times can add another row.

### Canvas

- Canvas width, margin, and row width each have a desktop value and a mobile value (below 1024px).
- An HTML Page fills its cell.
- The Hero has no Contacts button. The Contacts row stays.
- Default row height is 650px.

### Records

- A record list expands the row and shows the form inside it.
- These detail screens are gone: `/projects/[id]`, `/tasks/[id]`, `/products/[id]`, `/users/[id]`, `/agents/[id]`. The record APIs stay. Users still edit on `/users`.

### Not in this release

DM-02, AUTH-01, the held statistics-twin item (**B**), and PB-09 / #299 are unchanged. Catalog seed stays `1.0.2-r3`.

## 1.0.2

Page Builder can ship a visitor site from three drivers, and Demo mode installs that site for you.

### Page Builder

Tabs, left to right: **Appearance**, **Branding**, **Menu**, **Canvas**, **Sky Animation**.

Under Canvas: **Configuration**, **Elements**, **Rendering Drivers**. The component gallery moved to **Glossary**, after Org Board. `/ui-components` opens that tab.

Three drivers are pairable:

| Driver | What a Cell can paint |
|--------|------------------------|
| **HTML Page** | **HTML block** (the body) or **Record card** (title plus body) |
| **Statistics** | A graph grid (1, 2, 4, 8, or 12). Grid 8 is four columns by two rows. Page and pagination sit on the Cell. The date under a graph is that period’s start. |
| **Location** | **Location Card**, or **Location with Map**. The choice is stored on the Cell, so one Element can be a card in one Cell and a map in another. |

Pages are edited with a visual editor (headings, marks, lists, quote, link) or as HTML source. The record still stores `body_html`.

A visitor row is one screen tall so the next control stays at the bottom. Staff set that height in pixels or as a viewport percent. Dragging a row in the builder only changes how tall it looks there. Element configuration under a row starts collapsed. Rows can be collapsed and reordered; that collapsed state is saved with the canvas. A new row starts collapsed. The last visible row has no bottom arrow and no line under it.

Custom canvases use the same cell controls as Primary, including the delete **X** once a row has more than one column.

### Demo with Sample data

Settings → Modes. One switch.

**On** installs the sample pack and binds it:

- Primary canvas: Facets, Integrations, Inspections & Reports, and Knowledge as HTML pages; Statistics as a four-graph cell; Contacts as a location with a map.
- Overview (`/p/overview`): About as an HTML block and a record card, then a location card beside one statistics graph.
- Both canvases are **75%** wide with a **48px** margin.
- HTML pages use a different accent on each section (teal, amber, sky, violet, emerald).
- Inspections & Reports includes the customer support ticket table (TKT-001 through TKT-004) with priority and status chips.
- The statistics record has six monthly values: 8, 12, 15, 18, 22, 27.

**Off** deletes the sample pack, including Sample Customer, and leaves one empty row on Primary and one on Overview. The Primary Org, Administrator, and COA accounts stay. Rendering Drivers stay.

### Not in this release

Integrations still have no visitor driver (DM-02). Inspection tickets are shown as HTML, not as a live ticket listing. AUTH-01 and the held statistics-twin layout item (**B**) are unchanged.

## 1.0.1

First Page Builder cut on the RenderDriver line: paint from an Element (`pairingId`), one driver per Shape and record type, and the Statistics-style Spatial Twin on Elements.
