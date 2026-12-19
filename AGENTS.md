# Versa - Business Admin: agent door

Product name: **Versa - Business Admin** (VBA). This file is the door for the people and agents who install, run and use this copy of the product.

This copy is the published product, and it is pull-only:

- Do not change its code, do not commit and do not push.
- New versions come from the public repository, branch `main`. You take one by the upgrade steps (`docs/agents/operations.md`).
- A change you want in the product is a proposal for the Primary User (`docs/agents/extending.md`).

## Load first

| Need | Path |
|------|------|
| What VBA can already do (read before building or scripting anything new) | `docs/agents/capabilities.md` |
| Doing work over the API: the rules for every call, sign-in from a script, a recipe per area | `docs/agents/README.md` |
| A Python script that calls the API or needs a stored secret: the helper to import | `scripts/agents/vba_client.py` (how: `docs/agents/sign-in.md`) |
| Health, backup, restart, upgrade, what never to do | `docs/agents/operations.md` |
| Install, configure, maintain, upgrade: every step | `docs/ops/BUSINESS_ADMIN_OPS_MANUAL.md` (§2 install, §3 day-to-day, §5 upgrades) |
| Forms, listings, Spatial Twin, a screen that did not change after an update | `docs/ops/WORKING_WITH_VBA.md` |
| Staff how-to | `docs/ops/BUSINESS_ADMIN_USER_MANUAL.md` |
| What changed in each version | `docs/ops/RELEASE_NOTES.md` |
| The routes this version has | `GET /api` (open) and Settings → API |
| Integrations between installs, access tokens, using a stored secret | `docs/agents/integrations.md` |
| What the server printed, who called the API, what mail went | `.data/logs/server.log`; Settings → Data retention → Request log, Mail log (`GET /api/logs/requests`, `GET /api/logs/mail`) |
| Designing a change or a new capability (a brief, a spec) | `docs/agents/extending.md` |

## First run

A new install ships with **demo mode on**. Turn it off in Settings → Modes before real use. Turning it off deletes the sample pack (`ba_sample:` records). The Primary Org and the install accounts stay.

The first start also installs the **site pack** (`ba_site:` records): the Versa AGi Primary slides, the Versa page canvases, their styles, and menus. Turning demo mode off never removes them.

On every start after an upgrade:

- The install receives the release's new pack pages and canvases, once.
- A pack page or canvas setting that is still exactly as an earlier release shipped it is updated.
- Anything edited on the install is kept.

The site is stored in Postgres, so a database backup carries it.

## Standing product rules

- **Use what exists.** Read `docs/agents/capabilities.md` before you build, propose or script anything new.
- **Talk to VBA over HTTP**, from a session or a Script Task. Do not read or write its database directly, and do not share the Versa AGi machine's own database with it.
- **A route that `GET /api` does not list does not exist on this install.** Do not guess one.
- **An agent is a user** of type `agent` (`human` | `agent`). List agents with `GET /api/users?type=agent`. There is no separate agent area.
- **An agent signs in with its own VBA account** (`docs/agents/sign-in.md`). An access token belongs to an Integration, never to a person or an agent. A stored secret is read through its Credential's Users list (`docs/agents/integrations.md`).
- **Your own record types and fields start with `c_`.** A field that ships with VBA is hidden, never deleted, and an old `api_name` never gets a second meaning.
- **Never write a calculated field.** VBA works out Summary, Formula and allocation fields on every save (`docs/agents/README.md`, "Rules for every call").
- **Restart by the exact process id** from `ss -tlnp`. Never `pkill -f`. Check health in its own call: `curl -sS localhost:<port>/api/health`.
- **Back up before a bulk change and before every upgrade** (`docs/agents/operations.md`).

## On a Versa AGi machine

Versa AGi ships two skills for this product. They hold what is about that machine. Everything about VBA itself is in this repo.

| In this repo | In the Versa AGi skills |
|--------------|-------------------------|
| This `AGENTS.md` | `business_admin` (COA only): what Versa AGi's setup has put on the machine, the Primary User's yes before an install, how system packages get onto the machine |
| `docs/agents/`: the API rules, the recipes, operations | `business_admin_operate` (every agent): where the install is, whose folder and process it is, who restarts it |
| `docs/ops/`: the manuals and the release notes | |

- Both skills send the agent here for the rest.
- Do not add a third Versa AGi skill for this product.
- Versa AGi's own `AGENTS.md` (its IDE mode) is about Versa AGi. Do not copy its rules into this repo.
