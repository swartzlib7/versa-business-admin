<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Versa - Business Admin — agent door

Product name is **Versa - Business Admin** (VBA). This file is the product door for agents working in this repo.

If you are COA in a Versa AGi IDE folder (`/home/coa/coa-env`), the host handshake is that folder’s `AGENTS.md`. Do not copy host AGi handshake rules into this repo.

Host install/orient: Versa AGi skill **`business_admin`** (`coa_only`). Host API / operate / local enhance: **`business_admin_operate`**. Those skills **point here**. Do not invent a third host skill id for this product.

## Load first

| Need | Path |
|------|------|
| **What VBA can already do** (read before building or scripting anything new) | `docs/agents/capabilities.md` |
| Operator / restart / upgrades (an install must be on 1.0.43 or newer to take the newest release; an older one upgrades to 1.0.43 first, §5.2) | `docs/ops/BUSINESS_ADMIN_OPS_MANUAL.md` |
| Forms, listings, Spatial Twin, stale UI | `docs/ops/WORKING_WITH_VBA.md` |
| Staff how-to | `docs/ops/BUSINESS_ADMIN_USER_MANUAL.md` |
| HTTP API catalog | `GET /api` (open) and Settings → API |
| Doing work over the API (records, lines, job costing and a project's money, paying people and totals on a list, shipments, stock, printing, attachments, statistics) | `docs/agents/README.md` |
| Integrations between installs, access tokens (1.0.20) | `docs/agents/integrations.md` |
| What the server printed, who called the API, what mail went (1.0.40) | `.data/logs/server.log`; Settings → Data retention → Request log, Mail log (`GET /api/logs/requests`, `GET /api/logs/mail`) |
| Designing a change or a new capability (a brief, a spec) | `docs/agents/extending.md` — the state docs in `docs/production/state/` are senior to any brief |

## First run

A new install ships with **demo mode on** (`demo_mode: true`). Turn it off in Settings → Modes before real use. Turning it off deletes the sample pack. The Primary Org and the install accounts stay.

The first boot also installs the **site pack**: the Versa AGi Primary slides, the Versa page canvases (story, three chapters, two comparisons, founder; 1.0.19), their styles, and menus (`ba_site:` records, `src/lib/site-pack/site-pack.json`). Demo off never removes them. On every start, an upgraded install receives the release's new pack pages and canvases once, and pack pages or canvas settings still exactly as an earlier release shipped them are updated; anything edited on the install is kept (1.0.19, Ops Manual §5.2.16). The site lives in Postgres (`site_settings.body`); scripts that change settings must call `hydrateSiteSettings()` first.

## Standing product rules

- This checkout is pull-only. Do not commit product changes and do not `git push`. The Primary User publishes `main`.
- **Hide first, remove by the clean-up step** (1.0.36, `docs/production/state/state_upgradability.md` §11). A field a change replaces is marked `retired` (since when, what to use, which code still reads or writes it) and hidden; a later release removes it through `src/lib/catalog/removed.ts` and that release's clean-up step (the routine is taken back from release 1.0.44 by the next release that removes something, §11.3). A working field kept off the screens says `internal` and why. Never hide a shipped field without one of the two marks, never delete one without the register, and never give an old `api_name` a second meaning.
- Delete the routines that only served what you replaced, in the same change. `node scripts/unused-files.mjs` and `node scripts/unused-exports.mjs` (1.0.39) must both report none. Work that repairs what an older version stored is an upgrade step in `src/lib/upgrade/steps.ts` (run once per install), not a routine that runs at every start.
- **The oldest version an install upgrades from is 1.0.43** (1.0.45, `src/lib/upgrade/floor.json`, state_upgradability.md §11.9; it was 1.0.17 from 1.0.37). Never repair or translate old stored data when it is read: write an upgrade step that rewrites what is stored, once. A step older than the oldest version is deleted with its code; today the list holds six (`saved-layouts-1-0-46`, `saved-layouts-1-0-47`, `line-groups-1-0-49`, `saved-layouts-1-0-50`, `location-organizations-1-0-51`, `organization-lists-1-0-53`). A step is never what gives a new install something it needs: that is set-up of a new install (`src/lib/catalog/install-durable.ts`). Set-up that makes what a step moves waits for the steps and does not run while one is still to do (1.0.51: the footer Location).
- **What an install changed on a shipped type or field outlasts a release** (1.0.55, state_upgradability.md §3). The stored copy lists the changed attributes in `edited`; a new release takes the rest. An attribute an admin can change on a shipped type or field and should keep goes in `KEPT_TYPE_ATTRIBUTES` (`fixtures/record-types.ts`) or `KEPT_FIELD_ATTRIBUTES` (`fixtures/catalog.ts`); never write a shipped type or field into the live catalog except through `updateRecordType` and `updateFieldDefinition`, which set the mark.
- **A field a release adds to a shipped type must show on the forms installs already have** (1.0.46, state_upgradability.md §11.4). Put it on the type's shipped layout when it has one, and add it to the release's list in `src/lib/upgrade/saved-layouts.ts` with an upgrade step: a saved layout lists its own fields, so without the step the field never shows on an install that saved that layout.
- **Page Builder has three layers and none holds another's facts** (1.0.38, `docs/production/state/state_page_builder.md` "The three layers"). A Rendering Driver says how records are painted (in its code). An Element says which records. A Cell places an Element and holds how it is displayed there. A setting goes on the layer whose purpose it serves; nothing is copied between layers, and no parameter stays that is unused.
- **Nothing an install keeps grows without a limit** (1.0.40, `docs/production/state/state_data_retention.md`). A new log, event table or folder of files ships with a limit in Settings → Data retention that takes effect, and with its path or table on that screen. Exchange is not a history: one row per item and operation, never one per exchange.
- **A rule a form applies for one record type reads the field's object** (1.0.49). A form field carries `object` (`UiListingField`, `ListingField`); a rule that hides, requires or changes a field checks it, never the field's name alone (`isElementField`, `isScheduleField`).
- **A pick list field holds a value of its list** (1.0.49, `src/lib/records/pick-list-check.ts`). Seed data, sample data and scripts send developer values; a new or changed value outside the list is refused with `NOT_IN_PICK_LIST`.
- **The bridging record defines the relationship** (Primary User, 2026-12-05; `docs/production/state/state_zone_erd.md`, "B designed"). What one record is to another (an organization makes, sells or buys a product; hosts an Event) is said on the bridge, by its kind and its own fields, never implied by the kind's name. The system is extended there: a new kind, a new value, a new field in `src/lib/relations/kinds.ts`. It applies to Environment records, Contacts and Products; another type goes through a design step with the Primary User first. The Collaboration ticks and a lookup field on a record are decided departures. Do not add one more departure without the Primary User's decision.
- **A record used by several organizations is joined to each by a bridge, not copied and not given one Organization field** (1.0.51, `src/lib/relations/kinds.ts`). A Location's organizations are its `location_organization` bridges, with Primary address on the bridge (one per organization, `relations/single.ts`). Read them with `src/lib/relations/location-organizations.ts`; a lookup that offers one organization's records filters by the bridge (`lookup_filter: { bridge, from_field }`).
- **An organization is in any of four Collaboration lists by its ticks** (1.0.53, `src/lib/organizations/lists.ts`): `is_branch`, `is_customer`, `is_partner`, `is_vendor` in its `data`. The one Organization type (`org_type`) is retired; nothing reads it but the upgrade step and migration `0036`. A lookup that uses an organization in a list says so on the field (`organization_list`), and a saved record ticks that list (`organizations/use-ticks.ts`): never refuse an organization for the list it is in. The Primary Org is the organization with the `is_primary` flag and takes no tick.
- **An Event on a Schedule happens at the Schedule's times, worked out when asked for** (1.0.52, `src/lib/events/times.ts`). Do not make one Event record per time.
- Agents are a **user type** (`human` | `agent`). No agent-fleet chrome. List agents with `GET /api/users?type=agent`.
- Talk to VBA over HTTP or Script Tasks. Do not share the host Versa AGi database.
- Restart: exact PID from `ss -tlnp`, then rebuild when the running process must show the change. Health: `curl -sS localhost:<port>/api/health` in its own call. Never `pkill -f`.
- Compatibility aliases / deprecation fallbacks: not until the Primary User asks (allowed from **v1.0.0**). Names from before 1.0.0 are not accepted (1.0.37: the folds on read are gone; an upgrade step rewrote what installs stored).

## Host vs repo

| Lives here (git) | Stays on the Versa AGi host |
|------------------|-----------------------------|
| This `AGENTS.md` | Host handshake `AGENTS.md` (IDE mode) |
| `docs/ops/*` manuals | `business_admin` + `business_admin_operate` |
