# Designing a change to Versa - Business Admin

**Audience:** an agent asked to plan, design or write a brief for something VBA does not do yet, or for a change to what it does (for example "design how two installs share records").
**Not this page:** using VBA over the API (the other pages here), or installing and upgrading (Ops Manual).

This copy of VBA is pull-only. Your output is a **proposal** for the Primary User.

- Do not change code in this checkout.
- Do not try ideas out on a live database.
- Everything you need to read is in this copy: this folder, `docs/ops/`, the code under `src/`, and the running install's API. No other design document comes with it, so do not cite one you cannot open.

## 1. Is it configuration or a change to the product?

Most needs are configuration. Configuration is made on the install and outlasts every upgrade. A change to the product's code is not made here: it is a proposal.

| The need | It is | Made with |
|---|---|---|
| A new kind of record, a new field, a pick list, a form layout | Configuration | Records Editor, or the catalog API ([capabilities.md](capabilities.md), "Record types" and "Field behaviours") |
| A calculated value, a total of lines, a number given automatically, a lookup that offers only some records | Configuration | Field behaviours: Formula, Summary, Number automatically, Lookup filter |
| A printed document | Configuration | A print template ([printing.md](printing.md)) |
| A public page | Configuration | Page Builder ([capabilities.md](capabilities.md), "Page Builder and the public site") |
| A statistic counted from records | Configuration | A statistic's Source fields ([statistics.md](statistics.md)) |
| Records that go to another install | Configuration | An Integration ([integrations.md](integrations.md)) |
| A new route, a new field type, a new screen, a new rule on save | A change to the product | A proposal (the rest of this page) |

## 2. Find what exists

| Read | For |
|---|---|
| [capabilities.md](capabilities.md) | Everything VBA already does. If what you are asked to design is there, use it or extend it. Do not design a second one |
| `GET /api/catalog/record-types` and `GET /api/catalog/record-types/<type>` | The record types and fields this install has, its own included |
| `GET /api` | The routes this version has |
| [RELEASE_NOTES.md](../ops/RELEASE_NOTES.md) | What each version added, and what it left for later |
| [Ops Manual](../ops/BUSINESS_ADMIN_OPS_MANUAL.md) §5.1 | The six upgrade rules, D1 to D6. A design may not break one |
| [WORKING_WITH_VBA.md](../ops/WORKING_WITH_VBA.md) | The rules for forms, listings and the Spatial Twin |
| `GET /api/catalog/retired` | What was replaced, and what to use now |

## 3. Rules a design keeps

- **Record types first.** Look for a record type that already fits. Many exist with little built on them yet. Example: Collaboration → Vendor already has Credentials, Integrations and Exchange.
- **A new table is the last resort.** New fields and value sets ship as catalog seed: the feature is built for any record type, and the specific fields come ready configured.
- **Lines before link tables.** A header-and-lines record often holds the list a new table would.
- **A bridge says what one record is to another.** A record used by several others is joined to each by a bridge of a kind, with the bridge's own fields. It is not copied, and it does not get one lookup field per use ([capabilities.md](capabilities.md), "Record actions", the row "Bridges between records").
- **One capability for any record type** beats a case for one type.
- **Your own names start with `c_`.** Names without it belong to the product.
- **Hide, never delete.** A field the design replaces is retired: hidden, with what to use now. A later release removes it. An old `api_name` never gets a second meaning.
- **Stored data is changed once.** A design that changes what installs already store names a one-time upgrade step. It does not repair old data each time it is read, or at every start.
- **An upgrade never destroys an install's data or its own configuration** (D4).
- **Nothing an install keeps grows without a limit.** A new log, event table or folder of files comes with a limit in Settings → Data retention.
- **A calculated value is worked out on the server**, in the save pipeline. A screen may preview it and never replaces it.
- **No access token for a person or an agent.** An agent uses its own account. A token belongs to an Integration.
- **A secret is never sent back.** A secret field reads as `••••••` in every answer and never reaches a log.

## 4. Where things plug in

These are places in the code that ships in this copy. Open the file before you state a fact about it.

| Concern | Where | Trap |
|---|---|---|
| Something must happen when a record is saved or deleted | The save pipeline, `src/lib/records/pipeline.ts` (`afterRecordWrite`, `afterRecordDelete`) | Not `src/lib/db/records-store.ts`: the store sits below the pipeline and is also used by the demo pack and the site pack |
| Statistics graph lines | `src/lib/db/stat-lines-store.ts` | Lines are not records. They are keyed by statistic, series and slot, and the date comes from the statistic's settings |
| Who is signed in | `src/lib/auth.ts`, `src/lib/session-token.ts` | Sessions are signed (1.0.17). Never read or build the cookie yourself |
| Which requests need a sign-in | `src/proxy.ts` | Some `/api` prefixes are refused without a cookie before the route runs. A route a machine calls must not sit under one |
| Machine access | Opt-in per route | Never let a token or key act as a full session for every route |
| Secrets | Fields marked `is_secret` | Never echo a secret in an API answer or a log |
| Records from another system | The `external_id` field | A record with one is integrated: VBA does not recalculate or convert it |
| Records VBA installs | External IDs that start `ba_sample:` (demo) and `ba_site:` (site pack) | Leave them out of anything that copies or sends records |
| Two records joined | A bridge kind, `src/lib/relations/kinds.ts` | A new kind is one entry there. The Related box, the API and the checks follow it |
| The API list | `src/lib/api/inventory.ts` (served at `GET /api`) | A new route is added there too |
| Replacing a field, a record type or a pick list value | The old one is marked `retired` in `src/lib/fixtures/catalog.ts`, with what to use; an upgrade step in `src/lib/upgrade/steps.ts` carries the values over | A field that is only hidden, with no mark, fails a test |
| What an older version stored | An upgrade step in `src/lib/upgrade/steps.ts`: it runs once per install and is recorded | Not a routine called at every start. Not for something a new install needs: that is set-up of a new install |

## 5. Check facts before you write them

- Every code fact gets a path you opened. Count; do not estimate ("63 route files", not "about 80").
- Comments go stale. Confirm against the code before you repeat one.
- A page that reads from `src/lib/fixtures` and not the database is a stub, not a feature.
- Look for older versions of the same idea (tables, pages, routes) and say what happens to them.

## 6. Write the brief

1. **Why:** the need, in the Primary User's words.
2. **Decisions:** what the Primary User has said, with dates.
3. **What exists:** a table of pieces with paths, each marked as opened and checked.
4. **Design:** the smallest design that does the job. Nothing for cases nobody has asked for.
5. **Stages:** each with acceptance checks that can be run on a throwaway install, never on the live one.
6. **Left out:** what the design does not cover, so it is not lost.
7. **Open decisions:** questions with your recommendation. Propose; the Primary User decides.

Common misses, from past briefs:

- The record types already in the catalog.
- The save pipeline as the hook.
- The request gate refusing a new route.
- Secrets readable through the API.
- What a change does to statistics fed from records.
