# Agent pages: using Versa - Business Admin over HTTP

**Audience:** AI agents (and scripts) that work in a running VBA install on behalf of the Primary User.
**Not this page:** installing or upgrading VBA ([operations.md](operations.md), then the [Ops Manual](../ops/BUSINESS_ADMIN_OPS_MANUAL.md)). Designing a change to the product: [extending.md](extending.md).

These pages ship with each VBA version, so they always match the API of the install in front of you. On a Versa AGi machine, the skills `business_admin` and `business_admin_operate` say where the install is and whose process it is. Everything about VBA itself is here and in the Ops Manual.

**Start here:** [capabilities.md](capabilities.md) lists everything VBA can already do, with the route or screen and a link for each. Read it before building, proposing or scripting anything new.

| Recipe | Use it to |
|--------|-----------|
| [capabilities.md](capabilities.md) | See everything VBA already does: record types, field behaviours, the save pipeline, record actions, printing, and what is not built yet |
| [sign-in.md](sign-in.md) | Sign in from a script (proof-of-work login). In Python: the helper `scripts/agents/vba_client.py`, which signs in, sends a call and reads a Credential's secret (1.0.56) |
| [records-and-lines.md](records-and-lines.md) | Read a record type's fields; create, update, clone records; add lines one at a time; see what links to a record |
| [job-costing.md](job-costing.md) | Estimate with a bill of materials → invoice → vendor bill → matching; a project's money: In, Out, Made, Net (1.0.46) |
| [paying-people.md](paying-people.md) | Pay someone who sends no invoice: payee facts on the organization, the payment as a bill with hours, the Payment Voucher, withholding by a percentage the install enters; totals on any record list (`GET /api/records/totals`); a field that takes its value from a linked record (1.0.47) |
| [printing.md](printing.md) | Print a record to PDF, keep it on the record, make or change a print template (1.0.27) |
| [shipments.md](shipments.md) | Create a shipment from an invoice, ship in parts, mark it shipped and delivered (1.0.26); shipping takes stock out, Information only invoice lines, correcting an invoice that has shipped (1.0.30); the bills a shipment cost (1.0.46) |
| [stock.md](stock.md) | Products' stock units, Units and Reorder Levels; receive stock (from a vendor bill); count it; read on hand, value and movements (1.0.29); move stock between Locations, stock out with shipments, stock posting on a Custom Record type (1.0.30); Bills of Materials and production runs (1.0.31) |
| [attachments.md](attachments.md) | Attach files to a record or an organization in one call (1.0.23), or save the field yourself |
| [statistics.md](statistics.md) | Capture statistic values; feed a statistic from records |
| [operations.md](operations.md) | Health, backup, restart, upgrade, what never to do |
| [integrations.md](integrations.md) | Connect two installs (push or pull), use a stored secret, give a script an access token, check what went across |
| [extending.md](extending.md) | Design a new capability or a change: what is already decided, what exists, where it plugs in |

## Find the routes

- `GET /api` is open. It answers the product `version`, `docs` links, `conventions`, and `resources`: every route with its `group`, `method`, `path`, `auth` and `summary`. Its `name` is "Versa - Business Admin API".
- Settings → API (`/settings?tab=api`) shows the same list on screen.
- A route that is not in the list does not exist on this install. Do not guess one. There are no routes for roles, none for Page Builder as a module of its own, and none for the agents of a Versa AGi machine.
- Names from before 1.0.0 are not accepted, and no route answers under an old name.

## Rules for every call

### Answers

- Requests and answers are JSON.
- A list answers `{ data: [...], count: N }`.
- An error answers `{ error: { code, message } }`. Read `error.code` and `error.message`, not a `code` at the top.
- A `400` carries a plain sentence in `error.message`. Show it to the Primary User. Do not retry blindly.

### Who may call what

Each route's `auth` in `GET /api` is one of these:

| `auth` | Who |
|---|---|
| `open` | Anyone: `GET /api`, `GET /api/health`, the sign-in routes, `/api/public/*` |
| `session` | Any signed-in user. Most reads, and capturing a statistic's values |
| `admin` | A signed-in user with `role` admin. Every other write, and the reads of the logs, the retention limits and the backups |
| `admin-or-self` | An admin, or the user changing their own user |
| `admin-or-assignee` | An admin, or the assignee changing their task's status and percent |
| `token` | An access token of an Integration: `POST` and `GET /api/exchange` |

- People and agents sign in on the same login. What differs is `role` (`admin` or `member`) on the user.
- A script gets its session by the proof-of-work login: [sign-in.md](sign-in.md).
- A statistic's values (`/api/statistics/<id>/lines`) also take an access token (`Authorization: Bearer vba_…`, 1.0.20). HTTP Basic was removed and answers `401 BASIC_REMOVED`. See [integrations.md](integrations.md).

### Fields and values

- Read the type's fields first: `GET /api/catalog/record-types/<type>`.
- Send field **API names**, with values as strings.
- A list or object sent as a value (a Filter) is stored as its JSON text (1.0.22).
- A field the type does not have answers `400 UNKNOWN_FIELD`. The answer names it, suggests the nearest real field and lists the type's fields (1.0.24).
- A field sent beside `data` instead of inside it answers `400 FIELD_OUTSIDE_DATA` (1.0.24). Before 1.0.24 both answered `200` and the value was lost.
- Your own record types and fields start with `c_`.

### Pick lists and Status

- A pick list field takes a **developer value** of its list (`bill`), not the label ("Bill"). `GET /api/catalog/value-sets` lists both.
- A new or changed value the list does not have answers `400 NOT_IN_PICK_LIST`. The answer lists the values, and names the developer value when you sent a label (1.0.49; before, the value was stored as sent).
- Do not get past the refusal by adding your text to the list. Add a value only when the Primary User wants that value.
- Status takes the type's own Status values, and `active` or `archived` on every type.
- A new record sent without a status takes its Status field's default (Shipments and Policies: `draft`), else `active` (1.0.26).

### Lookups, numbers, required fields, lines

- A lookup with a filter (`lookup_filter` in the type's fields) takes only a record the filter offers. Anything else answers `400 LOOKUP_NOT_OFFERED` (1.0.25).
- A field with `auto_number` (Shipment number) is given by VBA on create. Sending or changing it answers `400 NUMBER_IS_AUTOMATIC`. An update that leaves it out keeps it (1.0.26).
- A Required field left empty answers `400 REQUIRED_FIELD`, naming it. A new record must fill it; an update may not empty it (1.0.28).
- Add lines one at a time with `POST /api/records/<id>/lines`. Do not resend the whole list ([records-and-lines.md](records-and-lines.md)).
- A save that sends `lines` replaces all lines. On a type with several tables of lines (Products: variants, `units`, `reorder`) each line carries its `line_group`, and the save replaces every group's lines (1.0.29).

### Calculated fields

- Never write a calculated field: Summary, Formula, Allocated and Remaining are worked out by VBA on every save (1.0.14). Read them back from the answer.
- Statistics fed from records are refreshed by the same save.
- A calculated default (Unit price, Line total, Amount, Actual cost) follows its formula unless you send a different value on purpose.

### Records that belong to an integration

- A record with an **External ID** belongs to its integration (for example Wave, or a copy received from another install).
- Do not change its amounts. Do not convert it: `POST /api/records/<id>/convert` answers `409 INTEGRATED`.
- Clone is allowed. The copy has no External ID.

### Bridges and lists (1.0.51 to 1.0.53)

These replaced fields that older scripts still send. Each retired field answers `400 RETIRED_FIELD` and says what to use.

| Do not send | Do this | Where |
|---|---|---|
| `organization_id` or `is_primary` on a Location | Join the Location to each organization that uses it with a `location_organization` bridge. `primary` on the bridge is that organization's Primary address | [capabilities.md](capabilities.md), "Organizations and Locations" |
| One Event record per time | Make the Event once and bridge it to a recurring Schedule (`event_schedule`). Read its times with `GET /api/records/<event id>/occurrences` | the same section |
| `org_type` on an organization | Tick its lists in `data`: `is_branch`, `is_customer`, `is_partner`, `is_vendor`. List one list with `GET /api/organizations?list=customer` | the same section |
| `integration_id` or `location_id` on a Schedule | Bridges of kind `schedule_integration` and `schedule_location` | [integrations.md](integrations.md), "On a Schedule" |

What is retired on this install, and what to use: `GET /api/catalog/retired`.

### Secrets

- Secrets come back as `••••••` (1.0.18): the API never sends a password, token or key held in a Credential's Configuration.
- To keep one on a save, send `••••••` back unchanged. To change it, send the new value.
- To use one in a script: be on the Credential's **Users** list, sign in as yourself, and fetch it each run with `GET /api/credentials/<id>/secret` (1.0.20). Keep it in memory only.
- Not on the list (`403 NOT_ON_USERS_LIST`): ask the Primary User to add you. Do not ask another agent to fetch it for you.
- An access token is shown once. Never print or store a token outside its Credential.
- The steps: [integrations.md](integrations.md), "Use a Credential in your script".

### Sample and site records

- Records whose External ID starts `ba_sample:` are the demo pack. Settings → Modes puts them in and takes them out, in the same database as the real records.
- Records whose External ID starts `ba_site:` are the site pack.
- Leave both out of anything that copies or sends records.
