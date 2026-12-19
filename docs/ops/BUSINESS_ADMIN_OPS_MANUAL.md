# Versa - Business Admin — Operations Manual

**Product:** Versa - Business Admin (VBA)  
**Directory:** `Versa-BusinessAdmin`  
**Audience:** Agents and humans **implementing, hosting, maintaining, customizing, and enhancing** VBA on a customer install. Staff who use the product read [`BUSINESS_ADMIN_USER_MANUAL.md`](BUSINESS_ADMIN_USER_MANUAL.md) (§4 and §7 to §16 are written; §1 to §3, §5 and §6 are planned).  
**On a Versa AGi machine:** COA installs VBA with Versa AGi's skill `business_admin`. That skill holds what is about the machine and sends COA here for every step (§2.0).

> **Do not invent upgrade runbooks that contradict seed-only v1 (D4) or other locked D1–D6 decisions.**

---

## 0. How to use this manual

| You need to… | Go to |
|--------------|--------|
| Understand what this product is / is not | §1 |
| Understand Admin vs member (same login) | §1.5 |
| Install on a Versa AGi machine | §2.0, then §2.1 to §2.6 |
| Install or boot a dev/review instance | §2 |
| Use the HTTP API (this version) | §2.9 + `GET /api` + Settings → API |
| Day-2 care (logs, health, stale UI) | §3 |
| Ship a local enhancement safely | §4 |
| Apply a product version upgrade (tenant-safe) | §5 |
| Operate data/catalog/backups | §6 |
| Troubleshoot common failures | §7 |
| Know open gaps / what not to do yet | §8 |

Related product docs:

| Doc | Role |
|-----|------|
| `README.md` | Product name, roles, Ops Manual + skill usage |
| `docs/ops/BUSINESS_ADMIN_USER_MANUAL.md` | Staff User Manual: §4 and §7 to §16 are written; §1 to §3, §5 and §6 are planned |
| `docs/ops/WORKING_WITH_VBA.md` | Forms, listings, Spatial Twin, stale UI / deploy |
| `GET /api` and Settings → API | HTTP API catalog for this version |
| `docs/agents/README.md` | The API rules and a recipe per area, for agents and scripts |
| Versa AGi skills `business_admin`, `business_admin_operate` | What is about the Versa AGi machine: what its setup put there, the Primary User's yes, system packages, whose process the install is (not in this repo) |

---

## 1. Product identity (operators)

### 1.1 What it is

Standalone **Versa - Business Admin** for a Versa AGi-powered business: public presence, people, work, organization, collaboration parties, environmental context.

Review `localhost:<port>` (often **3200**) is not production. Production is whatever host the Primary User names.

### 1.2 What it is not

| Not this | That lives in… |
|----------|----------------|
| Host agent fleet / Active Agents chrome | **agitop** / Versa AGi internal |
| Shared schema with host Projects/Tasks | Host AGi — integrate via **product API** or Script Tasks |
| ERPNext / Odoo adoption | Path A locked: build on Next.js shell |

Agents are only a **user type** (`human` | `agent`).

### 1.3 Stack (current)

| Layer | Choice |
|-------|--------|
| UI | React + Next.js App Router |
| 3D | React Three Fiber + drei |
| Style | Tailwind + shadcn/ui |
| Language | TypeScript |
| Data | Route handlers + adapter (fixtures → Postgres/Drizzle path in progress) |
| Package (beta HEAD reference) | See `package.json` / `/api/health` `version` |

### 1.4 Three-layer upgrade mental model

1. **System code** — replaced by release  
2. **Tenant config (catalog)** — merged per D1–D6  
3. **Tenant data** — never destroyed by product seeds  

Full rules: §5.

### 1.5 Admin vs member (same login)

There is **one** login page. Admin and member are not different apps or different URLs.

| | Administrator | Member |
|--|---------------|--------|
| Stored as | `users.role = admin` | `users.role = member` |
| Code | `isAdmin(session)` in `src/lib/auth.ts` | Authenticated, not admin |
| Writes | Catalog, settings, sample data, users, orgs, projects, tasks, records | Self profile (not role/type/status); assignee can update task status |
| Install accounts | One human (`admin@example.com`) and one agent COA (`coa@example.com`) | Extra people come from **Insert Sample Data** only |

API catalog `auth` column: `open` / `session` / `admin` / `admin-or-self` / `admin-or-assignee` / `token` (an Integration's access token). What each means: `docs/agents/README.md`, "Who may call what". The HTTP API does not answer under old names, and record type names from before 1.0.0 are not accepted (1.0.37).

**First login (Demo mode):** The system ships in demo mode. Turn it off in Settings → Modes before real use. Turning it off deletes the sample pack. `/login` shows an alert to change the Administrator (human) and COA (agent) passwords. The install email/password hint box appears **only while Demo mode is on**, and says passwords may have been changed. After sign-in the same reminder sits in the operator shell until Demo mode is turned off. Change passwords on **Users**.

Also in root `README.md` (Roles).

---

## 2. Setup

### 2.0 Install on a Versa AGi machine

On a Versa AGi machine COA installs VBA, and only after the Primary User has agreed.

- Versa AGi's skill **`business_admin`** (COA only) holds what is about that machine: what Versa AGi's setup has put there, how COA asks the Primary User, and how system packages such as PostgreSQL and Node.js get onto it.
- The steps of the install are in this manual, not in the skill: §2.1 to §2.6, every step, in order. §2.4 has the database steps (`npm run db:migrate`, `npm run db:seed`).
- A copy of this repo on the machine is not an install. The install is finished when the checklist of §2.6 passes.
- After the install, read `AGENTS.md` at the top of this repo, then `docs/agents/README.md`.

### 2.1 Prerequisites

- Node.js compatible with the repo lockfile (do not freestyle major bumps without the Primary User)
- npm
- Git + access to the public repo `https://github.com/swartzlib7/versa-business-admin` (SSH `git@github.com:swartzlib7/versa-business-admin.git` also fine)
- PostgreSQL 16, on the machine or reachable from it (§2.4)
- Host OS: Ubuntu 24.04 recommended (same as Versa AGi)

### 2.2 Clone and install

```bash
git clone https://github.com/swartzlib7/versa-business-admin.git Versa-BusinessAdmin
# or: git clone git@github.com:swartzlib7/versa-business-admin.git Versa-BusinessAdmin
cd Versa-BusinessAdmin
git checkout main      # stable line; use `beta` only for integration review
npm ci                 # prefer ci when lockfile present
cp .env.example .env.local   # then edit secrets — never commit .env.local
```

### 2.3 Environment

Use `.env.example` as the contract. Copy to **`.env.local`** (gitignored). Typical keys:

- `DATA_SOURCE=postgres` (shipped default) and `DATABASE_URL`
- Auth/session secrets  
- Any public URL / allowed dev origins for LAN testing  

**Rule:** secrets stay host-local; agents must not paste secrets into chat. `.env.local` is the connection config — there is no separate “data connection file.”

### 2.4 PostgreSQL (required to ship)

VBA **ships on Postgres**. Fixture mode (`DATA_SOURCE=fixture`) is an explicit opt-in for tests without a database. It is not production and it does not survive process restart.

Connection is **`.env.local`**:

```
DATA_SOURCE=postgres
DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/business_admin
```

Never commit `.env.local`. The same keys work on this box and on **AWS Lightsail** (change host/user/password). The app does **not** embed a Postgres server; it talks to whatever `DATABASE_URL` points at. Production today is Lightsail (app + Postgres on that instance). Firebase Hosting / `versa-agi.web.app` is retired.

**Local PostgreSQL 16:**

```bash
# once, as a user who can sudo (creates role versa_ba + database business_admin, writes .env.local)
sudo bash scripts/provision-local-postgres.sh

cd Versa-BusinessAdmin
npm run db:migrate    # drizzle migrations
npm run db:seed       # Primary Org + Administrator + COA + catalog (idempotent)
npm run db:status     # pg_isready
curl -s localhost:<port>/api/health   # status=ok and database.connected=true
```

**Remote app + Postgres on the same instance:** same keys; change host/user/password. Do not point a local review port at the production database unless the Primary User asks.

**A new Versa AGi host (Lightsail or elsewhere):**

1. Install PostgreSQL 16 on the box (`postgresql` + `postgresql-client`), or point `DATABASE_URL` at a managed instance in the **same region** as the app.
2. Create a role + database (or run `scripts/provision-local-postgres.sh` if this is a local-socket install).
3. Put `DATA_SOURCE=postgres` and `DATABASE_URL` in `.env.local`.
4. `npm run db:migrate && npm run db:seed`
5. Boot VBA (`npm run build && next start`). Health must show `database.connected=true`. The first boot installs the site pack (Versa AGi Primary slides, the seven Versa page canvases, styles, menus): log line `Site pack installed: N records.`
6. Then `migrate_agi_org --apply` so Org data is durable.

An install that already has a site upgrades by §5.2.1. Do not follow this new-host list for that case.

**Changing the shipped site:** edit it on the development instance, run `npm run site:export`, and commit `src/lib/site-pack/site-pack.json`. Installs that already have a site keep theirs.

Do **not** use `scripts/vagrant-postgres.sh` for shipping — that was a Phase-1 knowledgebase VM helper.

Seed never truncates tenant data. Re-running `db:seed` does not wipe a migrated org.

### 2.5 Run modes

| Mode | Command | Use |
|------|---------|-----|
| Dev (HMR) | `npx next dev --port <port>` or `npm run dev` | Active UI work; listen port often **3200** |
| Production-like | `npm run build && npx next start -p <port>` | Stale-UI-sensitive; must rebuild+restart every deploy |
| Lint / types | `npm run lint`, `npx tsc --noEmit` | Gate 1 evidence |

### 2.6 First-boot verification checklist

- [ ] `git rev-parse --short HEAD` is the intended SHA  
- [ ] `npm run build` succeeds (for prod-like) **or** dev server clean start  
- [ ] `GET /login` → 200  
- [ ] `GET /api/health` → JSON `status=ok`, `version` matching `package.json`, `database.connected=true`  
- [ ] Sign-in works with known test user (from `db:seed`)  
- [ ] Change Administrator + COA passwords (Demo-mode alert on `/login` and in the backend shell)  
- [ ] Hard-refresh browser once after first load  

### 2.7 Listen port

The default review port in this product is **3200**. Use the port the Primary User names. Identify the process with `ss -tlnp`; never `pkill -f`.

### 2.8 Customer / greenfield install (*TBD expand*)

Outline only until packaging exists:

1. Provision host + Node + reverse proxy (HTTPS): §2.11  
2. Deploy immutable artifact (image or SHA-named build dir)  
3. Configure `.env.local` (`DATA_SOURCE=postgres`, `DATABASE_URL`) + empty durable store  
4. `npm run db:migrate` + `npm run db:seed` (**system seed**, not tenant data clone)  
5. Create the two install administrator accounts (human Administrator + agent COA)  
6. Health + smoke  
7. Do **not** disable agitop Organization unless the Primary User asks after a verified migrate.

### 2.9 HTTP API (this version)

The product HTTP API is complete for the 0.7.142 feature set.

| Surface | What it is |
|---------|------------|
| `GET /api` | Open JSON index: package version, `docs` links, full `resources[]` (`src/lib/api/inventory.ts`) |
| Settings → **API** | Operator view of the same catalog |
| `GET /api/health` | Process + DB health; `version` matches `package.json` |

Agents implementing integrations start at `GET /api`. Agents are users: `GET /api/users?type=agent`. No HTTP compatibility aliases unless the Primary User asks. Admin vs member: §1.5.

### 2.10 Host Organization migrate (`migrate_agi_org`)

Script: `scripts/migrate_agi_org.mjs` (`npm run migrate:agi-org`).

- Default **dry-run** — reads host `agictl organization`, lists source orgs, and inspects the VBA target for existing production data.
- **`--primary-source-org-id`** (id, slug, `external_id`, or name) is **required to apply**. That source org is merged onto VBA’s existing Primary Org (the organization with `is_primary`). Other own Wave businesses become additional **Orgs** (no Collaboration tick, not Primary, not a Branch). The script will not guess.
- `--apply --base http://localhost:3200` writes mapped orgs **and** catalog records (locations, contacts, staff, products, invoices/estimates + line items, **credential configuration**, Wave integration, exchange). Idempotent via `data.external_id` / `data.agi_org_id`. Fixture-mode rows are **in-memory** until restart.
- Credential `configuration` is copied onto `vendor_credential` (needed after host Organization is turned off). The migrate report never prints it. Since 1.0.18 it is encrypted at rest and never returned by the API: secrets show as `••••••`.
- If **both** systems already have production data, apply is not a blank-slate load. The script’s `post_process.check` tells the **agent team** whether a merge pass is required (match `external_id`, then reconcile VBA-only rows).
- `--disable-host-org` is **refused** unless the Primary User has asked. After a verified migrate, disable agitop Organization so both catalogs do not own the same parties — only when the PU asks.

On cutover (not this host): Wave Accounting becomes a VBA vendor + integration instance; stop the host Wave→org.db sync; then disable agitop Organization so both catalogs do not own the same parties.

### 2.11 Public access (reverse proxy, 1.0.20)

An install reached from the internet (a public site, or the receiving side of an integration) sits behind a reverse proxy that holds the HTTPS certificate. VBA does not need one on a LAN install that only calls out.

| Template | Use |
|---|---|
| `deploy/nginx/vba.conf` | nginx + Certbot (as versa-agi.com runs). Comments at the top give the steps |
| `deploy/caddy/Caddyfile` | Caddy, which gets and renews the certificate itself |

Both templates:

- start VBA on the loopback only: `./node_modules/.bin/next start -H 127.0.0.1 -p 3200`, so nothing reaches it except through the proxy;
- pass the visitor's `Host`, `X-Forwarded-Proto` (sign-in cookies are marked Secure only over https), `X-Forwarded-For` and **`X-Real-IP`** (the access-token limit counts the real caller; without it every caller looks like the proxy);
- allow **25 MB** request bodies (nginx's default 1 MB breaks attachments over 1 MB);
- redirect `http://` and `www.` to `https://<domain>`;
- give `/api/exchange` (integration batches) more burst and 120 seconds;
- leave `/_next/static/` (page files) out of nginx's rate limit, so a first visit does not get 503.

Check before reload: `sudo nginx -t` or `sudo caddy validate --config /etc/caddy/Caddyfile`. After: `curl -sS https://<domain>/api/health`, a 2 MB upload works, and `https://www.<domain>` redirects. HSTS is in the templates, commented out: turn it on once HTTPS has been settled for a while.

### 2.12 Integrations and access tokens (1.0.20)

Staff steps: User Manual, Integrations. Agent recipe: `docs/agents/integrations.md`.

- The engine runs inside the VBA process (started at boot). **Run one VBA process per database**: two processes on one database would both send.
- **The side that is called issues the token** (Credential, Auth type Access token, **Issue token**); the side that calls pastes it into its own Credential (Configuration `{"token": "vba_…"}`), where it is encrypted.
- Push: the sender needs the receiver's public address (§2.11). Pull: the caller (for example a LAN install) needs nothing public.
- Monitoring scripts that post statistic values: an Integration **receive + push** with a `statistics` line (filter it to the statistics the script may write) and its Credential's token: `curl -H "Authorization: Bearer vba_…" -X POST https://<domain>/api/statistics/<id>/lines -d '{"slot":0,"value":42}' -H 'Content-Type: application/json'`.
- **Credentials for scripts.** An agent's script that needs a stored secret (a vendor key, a mailbox password) fetches it with `GET /api/credentials/<id>/secret`, only if the agent is on that Credential's **Users** list; anyone else gets `403 NOT_ON_USERS_LIST` and asks the Primary User. The script signs in with the agent's own VBA account (on a Versa AGi host, from the agent's `.env`, never written into a script). Each use is logged (`Credentials: "<name>" used by <user>` in the server log) and sets **Last used** on the user's line. To cut an agent off: remove its line, or set the agent's account inactive.
- Watch: Integration **Last run** / **Last result** / **Last error** / status; Exchange rows with status pending or error. A pull's Last result shows the window it asked for (from the last successful edge to the partner's now, partner's clock); the edge moves only after a complete pull.

---

## 3. Maintenance (day-2 operations)

### 3.1 Health monitoring

```bash
curl -s http://127.0.0.1:3200/api/health
# expect status ok; note version, uptime, database.connected
```

Alert when: non-200, `status!=ok`, DB disconnected, version ≠ expected release.

### 3.2 Logs

Three logs, each kept to its limit in **Settings → Data retention** (1.0.40), which also shows where each is and how big:

| Log | Where | What is in it | Limit |
|-----|-------|---------------|-------|
| **Server log** | `.data/logs/server.log` (and `server.log.1`, the file before it) | Everything the server prints, each line with its time: the start, upgrade steps, warnings, errors. The first line of each start says "Server started." | Server log (MB), both files together |
| **Request log** | Table `request_log`; Settings → Data retention → Request log | Each call to an `/api` address except `/api/health`: time, method, address without its query, who called, from where. Not the answer's status | Request log (days) |
| **Mail log** | Table `mail_log`; Settings → Data retention → Mail log | Each message sent or not sent: recipient, subject, result. Never the text | Mail log (days) |

- What the server prints also still goes to where the process was started (a terminal, a file, the process manager's journal). That copy is not VBA's to trim: when the server is started with `> __tmp/next.log`, that file grows until it is removed; under systemd the journal's own limits apply. The copy in `.data/logs` is the one that is kept to a size.
- Behind a reverse proxy, the request log's "from" is the address the proxy passes on (`X-Forwarded-For`, else `X-Real-IP`).
- Do not commit log dumps into git  

### 3.3 Dependency and lockfile hygiene

- Change dependencies only in an explicit slice with Gate 1 build proof  
- Prefer `npm ci` on clean agents/CI  
- Never force major Next/React bumps mid Gate 3 batch  

### 3.4 Stale UI prevention (mandatory)

From [`WORKING_WITH_VBA.md`](WORKING_WITH_VBA.md) §4:

**Problem A — frozen production build:** `next start` serves last `.next`; git checkout alone does nothing.  
**Fix:** `npm run build` then restart process; confirm `.next` mtime ≥ commit time.

**Problem B — browser HTML cache:** hard-refresh once; HTML routes should be `no-store`.

**Never-again before visual OK:**

1. HEAD SHA matches slice  
2. `.next` newer than commit (prod-like) **or** dev server restarted after pull  
3. Process start after build  
4. Health 200 + version fingerprint  
5. Browser hard-reload  
6. Smoke locked acceptance points  

### 3.5 Process lifecycle

```bash
# Example: restart on 3200 (adjust if the Primary User named another port)
# 1) identify PID: ss -tlnp | grep 3200  (kill that PID; never pkill -f — it self-matches)
# 2) git pull --ff-only   # or checkout the intended SHA
# 3) rm -rf .next   # when switching SHAs or after bad build
# 4) npm run build
# 5) nohup ./node_modules/.bin/next start -p 3200 > __tmp/next3200.log 2>&1 &
# 6) verify in a SEPARATE call: curl -s localhost:3200/api/health  (root may stall; never relaunch on timeout)
```

### 3.6 Credentials & host permissions (AGi co-hosting)

When Versa - Business Admin shares a Versa AGi host with agents:

- Workspace dirs that agents must read: group `agi_agents`, avoid `coa:coa` 660 on shared secrets  
- Never world-readable credentials  
- Script Tasks run as `assigned_to` OS user — state files need group-writable dirs  

(Operational lesson 2026-08-18: email-access + PH state paths.)

### 3.7 Backups

**VBA runs backups itself (1.0.41).** Settings → Data retention → Backups has the **Backup schedule**: one Schedule record, whose times are the backup's times. Every install ships with the Schedule **Daily backup** (every day at 02:00, the install's time zone) made and chosen; the first backup runs at the next 02:00 after the upgrade. No cron or timer is needed: take an old one out, or it and VBA each make a backup a night.

- **Another time:** open the Schedule (Schedules) and change Starts at or the interval. **Another schedule, or none:** pick it in Backup schedule and Save; None means by hand only. The list holds the Active Schedules.
- **A backup now:** the **Back up now** button, `POST /api/settings/backup`, or `npm run backup` on the server.
- **How the last one went** is on the same screen (when, started by what, the backup's name and size, or the reason it failed, in red) and in the server log: `Backup (schedule "Daily backup"): written to …`, `Backup (…) failed: …`. Since 1.0.42 a failure is told: see "When a backup fails" below.
- **When backups stop:** the chosen Schedule set to a Status other than Active runs nothing (the screen and one server log line say so). It cannot be deleted while it is chosen. A time missed while the server was stopped runs once at the next start. A failed run is not tried again before the Schedule's next time.
- **The server needs `pg_dump` on its PATH**, of the database server's version or newer. Where it is missing, every run fails with `pg_dump` named in the reason.

**When a backup fails (1.0.42).**

- **Mail.** A run on the schedule that fails is mailed to every active administrator that has an address (people and agents; not members, not the accounts behind tokens), from the system mailbox (Settings → E-Mail Delivery). One mail per failed run. **Who is told is a setting (1.0.43):** Settings → Data retention → Backups, "Who is told by mail when a backup on the schedule fails": untick the administrators, or add other addresses under **Also tell** (commas between them, at most 20; an operations mailbox, a person with no account). With nobody set, no mail goes and the screen says so in red. **The mail links to the screen** once **Address of this install** is set in Settings → Modes (the address people open, scheme and host only; **Use this address** takes the browser's); until then it names the screen in words. **Set a system mailbox, or no mail can go**: the screen then says "No one was told by mail: no system mailbox is set", and the server log `Backup: no one was told by mail`. Each mail is in the Mail log (Settings → Data retention → Mail log); the server log says `Backup: 2 of 2 administrators told by mail.` A run started with Back up now is not mailed.
- **The line at the top of every page**, for administrators, while the last backup VBA ran failed: it goes when a backup succeeds (fix the cause, press **Back up now**). A second line shows while the chosen backup schedule will run nothing (deleted, not Active, no time to come): choose another, or None. Scripts and agents: `GET /api/alerts`.
- **A run that hangs** (a `pg_dump` waiting for a locked table, a backup folder on a drive that has gone) is stopped at the **Backup time limit** (Settings → Data retention, 120 minutes until changed), with everything it started, and counts as a failed run: reason "It was stopped: it had not finished after N minutes, the Backup time limit". Set the limit well above what a backup of this install takes (the screen shows nothing of a run's length; the server log's `Backup (…): written to` line and the line before it give it). To stop a run that is under way, set the limit below the minutes it has run: the change counts within 15 seconds. `npm run backup` by hand has no limit.

**A run replaces the last backup (1.0.40).** After a run that succeeded, older backups in the same folder are deleted so that **Backups kept** of them stay (Settings → Data retention; 1 on a new install). **To keep a backup, copy its folder somewhere else**: with the nightly run, a backup made by hand is replaced the next night. Only folders the script itself named (`vba-<date>-<time>`) are deleted. Settings → Data retention shows the backup folder, the backups in it and their size.

**A run that fails keeps nothing (1.0.41).** It deletes no older backup, removes what it had written and says which part failed (`Backup failed: database: pg_dump exited 1.`). While it runs, a backup is in `vba-<date>-<time>.partial-<process id>`; the folder gets its name when every part succeeded, and one left by a run that was killed is removed by the next run.

**`npm run backup`** (1.0.14) writes one folder per run under `backups/` (git-ignored): `db.dump` (`pg_dump -Fc`), `env.local`, `data/` (site-settings, catalog, sample-data JSON) and `uploads.tar.gz`, plus `manifest.json`. Needs `pg_dump` on the PATH. Restore the database with `pg_restore -d "$DATABASE_URL" --clean db.dump` and the uploads with `tar -xzf uploads.tar.gz -C <uploads folder>`.

| Option | Effect |
|--------|--------|
| `--out DIR` | Write somewhere else, e.g. an external drive (older backups are trimmed there too) |
| `--keep N` (1.0.40) | Keep the newest N for this run, whatever Backups kept says |
| `VBA_BACKUPS_DIR=/path` in `.env.local` (1.0.40) | The backup folder when no `--out` is given (default `backups` in the app folder). Restart after changing it, so the screen shows the same folder |
| `--no-uploads` / `--uploads` | Skip or include the uploads folder for this run |
| `VBA_BACKUP_UPLOADS=false` in `.env.local` | Skip uploads by default (use when the uploads folder is a drive that is already backed up) |

**Uploads folder.** Image gallery pictures (`record-images/`) and Attachments (`record-files/`) are files on disk, **not** in Postgres, so a database dump alone misses them. The folder is `.data/` by default. Set `VBA_UPLOADS_DIR=/path` in `.env.local` to keep uploads elsewhere, for example a mounted drive or a synced Google Drive / OneDrive folder; restart after changing it and move the two subfolders across. `VBA_ATTACHMENT_MAX_MB` (default 20) sets the per-file limit for Attachments; the request-size limit follows it after the next build.

| Asset | v1 guidance |
|-------|-------------|
| Git | Remote is source of truth for code |
| `.env.local` | Host backup only; encrypted |
| `.data/data-key` or `VBA_DATA_KEY` (1.0.18) | The key that encrypts stored credentials. **Not** in `npm run backup`, on purpose (1.0.19: the backup's copy of `.env.local` leaves the `VBA_DATA_KEY` line out): a stolen backup must not carry the key to its own secrets. Keep one copy somewhere else (a password manager, an encrypted drive). Lose it and every Credential must be typed in again |
| Postgres (DATA_SOURCE=postgres) | Scheduled `pg_dump` — includes `catalog_overlay`, zone tables (`executive_project` with its task lines, `production_product`), and the whole public site: `site_settings` (Page Builder, menus, modes in `body`) plus Pages records and Elements |
| `.data/site-settings.json` | Until the first 1.0.4 boot has copied it into `site_settings.body`, this file **is** the live Page Builder, menus, and modes. Back it up and leave it in place (§5.2.1). After that copy it is a cache: boot rewrites it from Postgres. Do not edit it by hand |
| Durable catalog overlay (fixture mode) | `.data/catalog.json` IS the tenant customization store when no DB — back up the file |
| Uploads (`record-images/`, `record-files/`) | On disk in the uploads folder (`VBA_UPLOADS_DIR`, default `.data`). Included by `npm run backup` unless turned off |
| Overlay restore rule | Restore must not re-seed wipe `c_*`; seed∪overlay merge on boot makes system seed re-runnable, overlay must survive |
| Sample data | Rows tagged `ba_sample:`; insert/delete via Settings → Modes — never hand-delete the Primary Org |
| Fixture-only dev | Disposable; do not treat as production data |

---

## 4. Change delivery (customer-local enhancement)

Public GitHub is **`main`**. This checkout is pull-only. Do not commit product changes and do not `git push`. The Primary User publishes `main`. Do not invent a second published line. Do not promote or bump versions unless the Primary User asks.

### 4.1 Quality before claiming done

- `npx tsc --noEmit`
- Scoped eslint
- `npm run build` when the running `next start` process must show the change
- Restart per §3.5; verify `GET /api/health` in its own call

### 4.2 Deploy unit (repeatable)

1. Checkout ref (tag or SHA)  
2. `npm ci` if lockfile changed  
3. `npm run build` (prod-like)  
4. Atomic process replace  
5. Health check (`/api/health` version)  
6. Browser hard-reload (§3.4)

---

## 5. Upgrades (product version → running tenant)

### 5.1 Locked policy (do not violate)

| ID | Rule |
|----|------|
| D1 | Tenant custom api names use **`c_`** namespace |
| D2 | System fields: **hide, do not delete** |
| D3 | Catalog/data **org-scoped** |
| D4 | v1 patches are **seed-only** (additive/updated system seeds; no destructive tenant row rewrite) |
| D5 | **Agent packages** only after **durable catalog** |
| D6 | **Branding** may proceed in parallel |

### 5.2 Code upgrade procedure (v1 realistic)

1. Announce target SHA/version  
2. Backup DB + env  
3. Deploy new system code artifact  
4. Run **migrations** (structural only)  
5. Run **system seed merge** (not full fixture reset)  
6. Health + smoke (login, one zone list/detail, Records Editor if enabled)  
7. Confirm tenant `c_*` types/fields and instance rows intact  
8. Only then: enable new system record types/fields in UI  

**Every upgrade runs `npm run db:migrate`**, even when the version notes below say "No new migration". It only applies migrations the database does not have yet, so on a current database it changes nothing. Run it before the new process serves traffic.

**The oldest version to upgrade from is 1.0.43** (since 1.0.45; from 1.0.37 to 1.0.44 it was 1.0.17). An install on 1.0.43 or newer goes to the newest version in one upgrade. An older install first upgrades to 1.0.43 and is started once (install release 1.0.43 with the usual steps; §5.2.1 to §5.2.41 below are the notes for that upgrade), and then upgrades to the newest. `npm run db:migrate` refuses an older install, and one whose 1.0.43 upgrade steps did not finish, and changes nothing (§5.2.43). **A new install is not an upgrade:** it takes the newest version directly (§2.2 to §2.6); on an empty database `npm run db:migrate` applies every migration in one run and no earlier version is installed first.

**Skipping versions:** go straight to the newest version in **one** upgrade (back up, pull, `npm ci`, `npm run db:migrate`, build, restart). Do not deploy the versions in between one by one. **Before the first start, do the "Before the first start" step of every skipped version** (none from 1.0.43 on; on the way to 1.0.43 only §5.2.15, the data key, when coming from 1.0.17 or older): some settings only take effect if they are in place on that start. The one `npm run db:migrate` applies every missing migration (1.0.9 brings `0020`), and the first start rebases the catalog onto the newest seed pack, so all new fields and types arrive together. Then read the §5.2.x section of every skipped version, oldest first, for its notes on existing data. Check the installed version first: `curl -sS localhost:<port>/api/health`.

### 5.2.1 Existing install to 1.0.4

Use this when the server already runs Business Admin and staff have customized it. The development database is the stock Versa AGi site. Do not restore it onto a customized install.

On the server, from its checkout. `<port>` is the port it already uses. Restart detail is §3.5.

```bash
pg_dump "$DATABASE_URL" -Fc -f ~/vba-before-1.0.4.dump
cp .env.local ~/env.local.bak
cp .data/site-settings.json ~/site-settings.bak

git pull --ff-only
npm ci
npm run db:migrate          # adds site_settings.body
npm run build

ss -tlnp | grep <port>      # kill that exact PID; never pkill -f
nohup ./node_modules/.bin/next start -p <port> > __tmp/next.log 2>&1 &

curl -s localhost:<port>/api/health    # "version":"1.0.4", then hard-reload the browser
```

Leave `.data/site-settings.json` in place until that first start finishes. The first start copies it into Postgres. Users, records, Page Builder, menus, and branding stay. The code arrives: tabs, Fit content rows on phones, footer link columns, sign-up, and full HTML canvases.

If `.data/site-settings.json` is missing on that first start, boot treats the install as new and installs the stock site pack over Page Builder, menus, and branding. A database restore from the development machine replaces users and records as well.

The stock Versa AGi slides, Analysis page, and phone styles install only on a new host (§2.8). A customized install does not receive them.

### 5.2.2 Existing install to 1.0.5

Same steps as §5.2.1. `npm run db:migrate` adds `auth_token`. Health reports `"version":"1.0.5"`. Leave `.data/site-settings.json` in place. Catalog seed pack stays `1.0.4-r2`.

### 5.2.3 Existing install to 1.0.6

Same steps as §5.2.1. No new migration. Catalog seed pack becomes `1.0.6-r3`. The first start replaces free-text Status fields with picklists and adds Phone and Email on Location. The footer then reads the primary Location. Health reports `"version":"1.0.6"`. Leave `.data/site-settings.json` in place.

### 5.2.4 Existing install to 1.0.7

Same steps as §5.2.1. No new migration. Catalog seed pack stays `1.0.6-r3`. Health reports `"version":"1.0.7"`. Leave `.data/site-settings.json` in place.

### 5.2.5 Existing install to 1.0.8

Same steps as §5.2.1. No new migration. Catalog seed pack stays `1.0.6-r3`. Health reports `"version":"1.0.8"`. Leave `.data/site-settings.json` in place.

### 5.2.6 Existing install to 1.0.9 (Project task lines)

Same steps as §5.2.1, and run `npm run db:migrate` before the new process serves traffic. Migration `0020` copies Project milestones, Task records, their subtasks, and leftover rows in the old `tasks` table onto Project task lines, then removes the Task records, the Task record type, and that table. A migrated Task keeps its id as the line id. An old `projects` row that a leftover task points at is copied as a Project record with the same id. A Task with no Project lands on a Project named `Unassigned tasks`. The migration stops and rolls back if the new line count differs from the rows it moved. Catalog seed pack becomes `1.0.9-r1`. Health reports `"version":"1.0.9"`.

### 5.2.7 Existing install to 1.0.10 (Hats)

Same steps as §5.2.1. No new migration. Catalog seed pack becomes `1.0.10-r1`. The first start adds the Hats record type (`executive_hat`) under Executive and the Text list and Multi-lookup field types. Existing records and image galleries are unchanged; image descriptions start empty. Health reports `"version":"1.0.10"`. Leave `.data/site-settings.json` in place.

### 5.2.8 Existing install to 1.0.11

Same steps as §5.2.1. No new migration. Catalog seed pack stays `1.0.10-r1`. Health reports `"version":"1.0.11"`. Leave `.data/site-settings.json` in place. After the restart, Custom Records → Statistics shows the Spatial Twin again.

### 5.2.9 Existing install to 1.0.12 (Statistics target)

Same steps as §5.2.1, including `npm run db:migrate`. 1.0.12 adds no migration of its own; the step applies any earlier one the install is missing (an install below 1.0.9 gets `0020`, see §5.2.6). Catalog seed pack becomes `1.0.12-r1`. The first start adds two Statistics header fields, Period target (`period_target`) and Target per step (`slot_target`, read-only). A Statistics layout saved before 1.0.12 gets both at the end of its Frequency section. Existing statistics have no target until one is entered, and their graphs look as before apart from the date format. Captured values are unchanged. Statistic value rows are now edited in place (Table or Enhanced UI) and can no longer be deleted from the UI; `DELETE /api/statistics/<id>/lines` still works for scripts. Health reports `"version":"1.0.12"`. Leave `.data/site-settings.json` in place.

### 5.2.10 Existing install to 1.0.13 (Statistics rows)

Same steps as §5.2.1, including `npm run db:migrate`. 1.0.13 adds no migration and no catalog change; seed pack stays `1.0.12-r1`. Health reports `"version":"1.0.13"`. Leave `.data/site-settings.json` in place. Statistic rows typed into a second period by mistake under 1.0.12 are still there after the upgrade: staff remove them with the row trash icon in Custom Records → Statistics → open the statistic → Table.

### 5.2.11 Existing install to 1.0.14 (Attachments, Summary fields, Vehicle Mileage Log)

Same steps as §5.2.1, including `npm run db:migrate` (no new migration). Before stopping the old process, back up with `npm run backup` (§3.7). Catalog seed pack becomes `1.0.14-r1`. The first start adds:

- **Treasury → Records, Assets and Materiel:** Asset category, VIN / Serial number, Purchase date, Purchase price, Business use %, Current odometer, Next service due, and Documents & Photos (Attachments). Existing assets keep their values; the new fields start empty.
- **Treasury → Vehicle Mileage Logs** (new tab): header Vehicle, Tax year, Starting odometer and the totals Total miles, Business miles, Business use %; one line per trip (Date, Odometers, Miles, Business use, Business, Purpose).
- **Statistics:** a Source section (fed from records). Statistics layouts saved before 1.0.14 get it at the end.
- **Value sets:** `asset_category`; `file_mime` gains Word, Excel and HEIC / HEIF.

Optional `.env.local` settings: `VBA_UPLOADS_DIR`, `VBA_ATTACHMENT_MAX_MB`, `VBA_BACKUP_UPLOADS` (§3.7). Run `npm run build` after changing `VBA_ATTACHMENT_MAX_MB`. Health reports `"version":"1.0.14"`. Leave `.data/site-settings.json` in place.

### 5.2.12 Existing install to 1.0.15 (Job costing, Formula fields, Clone / Convert)

Same steps as §5.2.1, including `npm run db:migrate` (no new migration). Back up first with `npm run backup` (§3.7). Catalog seed pack becomes `1.0.15-r1`. The first start adds:

- **Treasury → Transactions:** Project; Cost total, Margin, Margin %; Allocated / Remaining (bills); lines Vendor, Unit cost, Markup %, Line cost, Vendor bill, Actual cost, Variance. **Subtotal** becomes a Summary of the lines; Amount, Unit price and Line total get calculated defaults. Document kind gains **Bill**.
- **Executive → Projects:** Customer.
- **Statistics:** Read from (Lines / Records) in the Source section.

What changes for existing data:

- Transactions **with an External ID** (imported from Wave) are not recalculated; their stored amounts stay as imported.
- Transactions created in VBA are recalculated the next time they are saved: Subtotal becomes the sum of the line totals. A typed Amount, Unit price or Line total that differs from the calculation is kept.

Health reports `"version":"1.0.15"`. Leave `.data/site-settings.json` in place.

### 5.2.13 Existing install to 1.0.16 (Demo tour, new Page Builder drivers)

Same steps as §5.2.1, including `npm run db:migrate` (no new migration). Back up first with `npm run backup` (§3.7). Catalog seed pack becomes `1.0.16-r1`. The first start adds the Rendering Driver records **Transaction**, **Asset** and **Organization board**, and moves **Vehicle Mileage Logs** from Treasury to **Custom Records** (existing logs move with the type; the API type name `treasury_vehicle_mileage_log` does not change). As with every seed-pack change, system record types and fields take the release's settings again.

Build with Demo on is safe: start-up writes (sample pack, driver records, site pack, catalog stamp) now wait for the first real start instead of running in every `next build` worker.

With **Demo on**, the first start:

- adds the new sample records (vendor, product, promotion, review, estimate → invoice → vendor bill, van with three documents saved in the uploads folder, mileage log, Business miles statistic);
- replaces the Demo canvas with the guided tour and removes the six sample Elements the old Demo canvas used (Facets, Integrations, Inspections & Reports page, About, the Integration and Support Requests tables). Staff canvases and Primary are not touched;
- keeps sample records that already exist as they are. The existing "Sample monthly visits" statistic keeps its old dates and values, so it shows no target or pace. For the full tour, turn Demo off and on again in Settings → Modes (this deletes and re-adds the sample pack only).

With **Demo off**, no sample data is added.

**Versa AGi site pages:** the first start replaces the site-pack pages that changed (Technical Overview, Capabilities, Deployment, Versa AGi styles) where they are still as an earlier release shipped them. A page edited on this install is kept; the log says `Site pack: <page> edited on this install; left as is.` To take the new version anyway, copy its body from `src/lib/site-pack/site-pack.json` into the page (Custom Records → Pages).

Health reports `"version":"1.0.16"`. Leave `.data/site-settings.json` in place.

### 5.2.14 Existing install to 1.0.17 (security fix: signed sessions)

Same steps as §5.2.1, including `npm run db:migrate` (no new migration). Catalog seed pack stays `1.0.16-r1`. **Do this on every install; public ones (reachable from the internet) first.**

- Up to 1.0.16, anyone could forge an administrator session. 1.0.17 signs sessions and refuses unsigned, altered or expired ones.
- After the restart **every user signs in again** (old sessions are refused). Agents that call the API sign in again the same way (proof-of-work challenge, then the session cookie).
- The first start creates `.data/session-secret` (mode 600). Leave `.data/` in place on upgrades and backups. To set the secret yourself (for example on two processes behind one address), put the same `VBA_SESSION_SECRET` in each `.env.local`; changing it signs everyone out.
- `src/middleware.ts` is replaced by `src/proxy.ts`. A pull that still has a local `src/middleware.ts` (for example an edited copy) must remove it, so only `src/proxy.ts` is used.
- Check after the restart: signing in works, and `curl -s -o /dev/null -w "%{http_code}" -H "Cookie: __session=eyJyb2xlIjoiYWRtaW4ifQ==" localhost:<port>/api/users` prints `401`.

Health reports `"version":"1.0.17"`.

### 5.2.15 Existing install to 1.0.18 (security fix: stored credentials)

Same steps as §5.2.1, including `npm run db:migrate` (no new migration). Catalog seed pack stays `1.0.16-r1`. **Do this on every install.** Back up first (`npm run backup`).

> **Before the first start (also when skipping to a later version): set the data key.**
> The first start of 1.0.18 or later encrypts every stored credential with a data key. Set the key now, once, and it is used from then on:
>
> ```bash
> # in the install folder, before the first start of the new version
> grep -q '^VBA_DATA_KEY=' .env.local || echo "VBA_DATA_KEY=$(openssl rand -hex 32)" >> .env.local
> grep '^VBA_DATA_KEY=' .env.local     # copy this line to a password manager now
> ```
>
> - **Keep a copy of that line somewhere other than the server and its backups.** `npm run backup` leaves it out on purpose. Without it, every credential must be typed in again and system mail stops until then.
> - **Never change it afterwards**; a different key cannot read what the first one encrypted.
> - If the version was started without it, VBA created `.data/data-key` and is using that. Keep using it: copy that file somewhere safe and do not add `VBA_DATA_KEY` later.

- Up to 1.0.17 a Credential's Configuration (for example the mailbox password) was stored in plain text and every signed-in user, member included, could read it through `GET /api/records`. 1.0.18 encrypts secret fields at rest (AES-256-GCM) and never returns them through the API.
- The first start encrypts the stored Credentials; the log says `Encrypted the secret fields of N record(s) stored before 1.0.18.` once.
- Without `VBA_DATA_KEY`, the first start creates `.data/data-key` (mode 600) and uses that file instead. Either works; what matters is that one key stays in use and a copy is kept apart from the backups (§3.7).
- A wrong or missing key does not stop VBA: Credentials show `••••••`, system mail stops, and the log says the value could not be decrypted. Put the right key back and restart.
- Check after the restart: Settings → E-Mail Delivery still sends (for example Forgot password to yourself), and `GET /api/records?type=vendor_credential` shows `••••••` where the password was.

Health reports `"version":"1.0.18"`.

### 5.2.16 Existing install to 1.0.19 (the Versa pages in the default site)

Same steps as §5.2.1, including `npm run db:migrate` (no new migration). Catalog seed pack stays `1.0.16-r1`. Back up first (`npm run backup`).

> **Coming from 1.0.17 or older?** Do the data-key step in §5.2.15 **before** the first start.

- The first start brings the site up to this release's site pack, on its own. The server log says what it did, for example:
  - `Site pack: updated Versa AGi — Analysis, …` — pages still exactly as an earlier release shipped them took the new version.
  - `Site pack: … edited on this install; left as is.` — a page someone changed is kept. To take the new version, compare it with the pack page on a fresh install and copy across by hand.
  - `Site pack: added page:versa-agi-story, …, canvas:cv-story, …` — the six new pages and canvases.
  - `Site pack: updated canvas Analysis (menu_enabled, seo)` — canvas settings still as an earlier release shipped them took the new values; a setting changed on this install is kept.
  - `Site pack: not added …` — a canvas whose address (`/p/<slug>`) is already used here, or no room (12 canvases). Free the address or delete a canvas, then add it in Page Builder by hand.
- New pages and canvases are added **once**. The install remembers them (`site_pack_added` in the site settings), so one deleted afterwards stays deleted.
- Check after the restart: `/p/story` opens and its links reach the other six pages; the visitor menu shows The Versa story and The founder; the theme button switches the story page between light and dark.

Health reports `"version":"1.0.19"`.

### 5.2.17 Existing install to 1.0.20 (integrations, access tokens; HTTP Basic removed)

Same steps as §5.2.1, including `npm run db:migrate`: **three migrations** this time. Catalog seed pack `1.0.20-r3`. Back up first (`npm run backup`). **Coming from 1.0.17 or older:** do the data-key step in §5.2.15 first.

- **Before you upgrade, find scripts that use HTTP Basic** (`curl -u email:password …/api/statistics/<id>/lines`). From 1.0.20 they get `401` (`BASIC_REMOVED`). Afterwards give each one a token (§2.12).
- Migrations: `0021` allows the `system` user type (token accounts); `0022` adds a last-changed time to statistic values (existing values take their capture time); `0023` moves rows of the old `integrations` table and the old vendor integration lines into Integration records (status **Standby**, a note says where each came from), then drops the table. If it stops with "old integrations were found, but this database has no Integration record type or Primary organization yet", start the previous release once, then run `npm run db:migrate` again.
- The old `/integrations` page and `GET /api/integrations` are gone; Integrations are under Collaboration → Vendor.
- The first start brings the catalog to `1.0.20-r3`: Integrations become header and lines (Direction, Mode, Partner address, Every (seconds), Last run, Last result, Last error; flow lines), Credentials become header and lines (a **Users** list) and gain Auth type Access token, Last used and Acts as, Exchange gains Action and Attempts and the status Skipped. Existing Integration records keep their fields; set Direction and Mode before switching one to Active.
- The first start also brings the Versa pages to the website of 2026-11-25 (§5.2.16 explains the mechanism): Analysis, Platforms, Public Access, Landscape and the styles page take the new bodies where they are unedited, and the Platforms canvas its new search title and description. The log says `Site pack: updated …` for each, and `… edited on this install; left as is.` for a page staff changed. Coming from 1.0.18 or older, the six Versa page canvases are added as in §5.2.16.
- Run **one** VBA process per database (§2.12).
- Public install: compare the proxy with `deploy/nginx/vba.conf` (§2.11), in particular `X-Real-IP` and `client_max_body_size 25m`.
- Check after the restart: health shows `"version":"1.0.20"`; `GET /api/integrations` gives 404; a script with `-u` gets 401 `BASIC_REMOVED`; Users shows a System tab.

Health reports `"version":"1.0.20"`.

### 5.2.18 Existing install to 1.0.21 (time zones for statistics)

Same steps as §5.2.1: no migrations this time. Catalog seed pack `1.0.21-r1`. Back up first (`npm run backup`). **Coming from 1.0.17 or older:** do the data-key step in §5.2.15 first.

- The first start writes the **install time zone** from the host, once: the log says `Install time zone set to <zone> (the host's zone).` Then every statistic without a zone takes it, and its stamps are recalculated: `Statistics: <n> without a time zone now use the install zone <zone>.` That is the zone the values were stamped in, so no graph moves.
- **Check the zone when the server's zone is not the business's** (a cloud server in UTC for a business in Texas). Settings → Modes → **Time zone** changes it for new statistics. Existing statistics keep their own: change **Time zone** on each one that should move (its values move with it).
- From now on the server's process zone (`TZ`) does not move any graph. Health shows both: `time_zone` (the install's) and `process_time_zone`.
- **Integrations:** upgrade both installs, then **Resend all** on the sender. The copies take the source's Time zone and the values go across. A refused value now names both zones: `… at the source (America/New_York) and … here (UTC).`
- Check after the restart: health shows `"version":"1.0.21"` and the `time_zone` you expect; a statistic opened in Custom Records shows **Time zone** after Start datetime.

Health reports `"version":"1.0.21"`.

### 5.2.19 Existing install to 1.0.22 (values sent as lists; time zone pickers)

Same steps as §5.2.1: no migrations, catalog seed pack stays `1.0.21-r1`. Back up first (`npm run backup`). **Coming from 1.0.20 or older:** do §5.2.18 too.

- Nothing runs at start-up. Values stored as JSON lists (a Filter an agent sent as a list) now read as text, so an Integration whose records failed with `(e ?? "").trim is not a function` works again: **Resend all** on the sender (or **Pull everything again** on a pull) to send what failed.
- A Filter saved through `POST /api/records/<id>/lines` as a list was stored as `[object Object]` and let every record through. Open the Integration: a line whose Filter shows no conditions but should have some needs them set again.
- Check after the restart: health shows `"version":"1.0.22"`; Settings → Modes → Time zone opens a list of zones.

Health reports `"version":"1.0.22"`.

### 5.2.20 Existing install to 1.0.23 (files on every business record)

Same steps as §5.2.1: no migrations. Catalog seed pack `1.0.23-r1`. Back up first (`npm run backup`, with uploads). **Coming from 1.0.21 or older:** do §5.2.19 too.

- Nothing runs at start-up. The **Documents & Photos** field appears on Transactions, Contacts, Projects, Policies, Hats, Products, Services, Sales, Promotion & Marketing, Inspections & Reports, Staff, Messages, Reviews, Examinations, Certifications & Awards, Knowledge, Events, Locations, Schedules and Vehicle Mileage Logs, and on organizations (vendors, customers, partners, branches, your own). Assets keep theirs.
- A form layout saved in Records Editor gets a **Documents** section at the end. To keep the field off a form, untick it in that layout (removing it brings it back on the next start).
- Uploads over 1 MB need the web server to allow them: nginx `client_max_body_size 25m;` (the 1.0.20 template has it, §2.11). Without it an upload answers `413`.
- Check after the restart: health shows `"version":"1.0.23"`; a Transaction's edit form shows **Documents & Photos**; `GET /api` lists `POST /api/records/{id}/files`.

Health reports `"version":"1.0.23"`.

### 5.2.21 Existing install to 1.0.24 (only fields the type has are saved)

Same steps as §5.2.1: no migrations. Catalog seed pack stays `1.0.23-r1`. Back up first (`npm run backup`). **Coming from 1.0.22 or older:** do §5.2.20 too.

- Nothing runs at start-up and no stored data changes.
- **Scripts and agents:** a save that sends a field the record type (or organizations) does not have now answers `400 UNKNOWN_FIELD` instead of `200`; a field sent beside `data` answers `400 FIELD_OUTSIDE_DATA`. A script that worked before and fails now was storing values nobody could see: correct the field name the message gives, or add the field in Records Editor if it is needed.
- Check after the restart: health shows `"version":"1.0.24"`; `PATCH /api/records/<id>` with `{"data":{"no_such_field":"x"}}` answers `400 UNKNOWN_FIELD`; editing a record on screen still saves.

Health reports `"version":"1.0.24"`.

### 5.2.22 Existing install to 1.0.25 (lookups that follow another field; statistics dated by the record)

Same steps as §5.2.1: no migrations. Catalog seed pack stays `1.0.23-r1`. Back up first (`npm run backup`). **Coming from 1.0.23 or older:** do §5.2.21 too.

- Nothing runs at start-up and no stored data changes. Statistics fed from records read the same values as before; a record's own fields are only used when a statistic's Date field or filter names one.
- **Scripts and agents:** a save that sets a filtered lookup to a record the filter does not offer (a line's Vendor set to a customer, for example) now answers `400 LOOKUP_NOT_OFFERED`. Values already stored are not re-checked unless the save changes them.
- Check after the restart: health shows `"version":"1.0.25"`; in Records Editor a Lookup field shows **or equals this record's field**; a fed statistic's Date field lists **Record fields**.

Health reports `"version":"1.0.25"`.

### 5.2.23 Existing install to 1.0.26 (Shipments)

Same steps as §5.2.1, **with a migration: run `npm run db:migrate`** before the restart (`0024_record_number_counter`: a new table, `record_number_counter`, holding the last number given per record type and field; nothing existing changes). Catalog seed pack `1.0.26-r1`. Back up first (`npm run backup`). **Coming from 1.0.24 or older:** do §5.2.22 too.

- Without the migration, creating any record of a type with Number automatically (Shipments) fails with `relation "record_number_counter" does not exist`. Other saves are not affected.
- The first start merges the new catalog seed: the **Shipments** type under Production, its fields, the Shipment status values (Draft, Packed, Shipped, Delivered) and its form layout. Nothing else changes in stored data.
- **Units Shipped:** to have an existing Units Shipped statistic follow the shipments, open it in Custom Records, set **Source record type** to Shipments and leave **Date field** and **Value field** empty: the save fills them (Ship date, Shipped, only Shipped or Delivered). Values typed by hand before are replaced by what the shipments give for the steps they cover.
- **Scripts and agents:** a record created without a status now takes the Status field's default instead of Active. Among the shipped types only **Policies** (Draft) and **Shipments** (Draft) have one; send `status` to choose another.
- Check after the restart: health shows `"version":"1.0.26"`; `npm run db:migrate` says the migrations are applied; Organization → Production shows **Shipments**; a new shipment gets SH-0001 (or the next after the highest in use); an invoice in Treasury → Transactions shows **Create shipment**; `GET /api` lists `POST /api/records/{id}/shipment`.

Health reports `"version":"1.0.26"`.

### 5.2.24 Existing install to 1.0.27 (printing to PDF)

Same steps as §5.2.1, and **`npm ci` is required this time**: the release adds pdfkit (the PDF library). No migrations. Catalog seed pack `1.0.27-r1`. Back up first (`npm run backup`). **Coming from 1.0.25 or older:** do §5.2.23 too (it has a migration).

- The first start merges the new catalog seed (the **Print Templates** type in Custom Records and its value sets) and adds the shipped templates: the log says `Print templates: added Invoice, Estimate, Quote, Packing Slip.` Later releases log `updated …` for templates still as shipped and `… edited on this install; left as is.` for the others.
- **Logo on printouts:** the Primary Org's Logo prints when it is a PNG or JPEG stored on this install (uploaded through VBA or under `public/`). A logo given as an outside web address, or as SVG or WebP, is left off the PDF.
- Nothing else changes in stored data. Without `npm ci`, the build fails with `Module not found: Can't resolve 'pdfkit'`.
- Check after the restart: health shows `"version":"1.0.27"`; Custom Records shows **Print Templates** with four templates; an invoice's **Print** menu opens a PDF; `GET /api` lists `GET /api/records/{id}/print`.

Health reports `"version":"1.0.27"`.

### 5.2.25 Existing install to 1.0.28 (print template maker; Required fields on every save)

Same steps as §5.2.1: no migrations, no new libraries. Catalog seed pack stays `1.0.27-r1`. Back up first (`npm run backup`). **Coming from 1.0.26 or older:** do §5.2.24 too (it needs `npm ci`).

- Nothing runs at start-up and no stored data changes.
- **Scripts and agents:** a save that leaves a Required field empty now answers `400 REQUIRED_FIELD` naming it, where it answered `200` before. A new record must fill every Required field; an update is refused only when it empties one the record had. A script that fails after the upgrade was saving records with Required fields empty: send the field, or (in Records Editor) turn Required off if the field is not needed.
- Check after the restart: health shows `"version":"1.0.28"`; Records Editor shows a **Print Templates** tab; `POST /api/records` for a Statistic without `scale_end` answers `400 REQUIRED_FIELD`.

Health reports `"version":"1.0.28"`.

### 5.2.26 Existing install to 1.0.29 (stock: ledger, units, receipts, counts)

Same steps as §5.2.1, **with a migration: run `npm run db:migrate`** before the restart (`0025_stock_ledger`: three new tables, `stock_movement`, `stock_level` and `stock_cost`; nothing existing changes). No new libraries. Catalog seed pack `1.0.29-r1`. Back up first (`npm run backup`). **Coming from 1.0.26 or older:** do §5.2.24 too (it needs `npm ci`).

- Without the migration, setting a Stock Receipt to Received or a Stock Count to Done saves the record but moves no stock (the log says `Stock posting failed … relation "stock_movement" does not exist`); the next save after the migration posts it. Other saves are not affected.
- The first start merges the new catalog seed: Stock Receipts and Stock Counts under Production, the product fields (Sold, Made here, Used in production, Stock unit) and its Units and Reorder Levels tables, Holds stock on Locations, and the Units of measure picklist. It then ticks **Holds stock** on the Primary Org's primary-address Location (else its only Location) once, while no Location has a Holds stock value yet: the log says `Stock: "<name>" holds stock (the Primary Org's main Location).` Untick it, or tick others, in Environment → Locations.
- Existing products keep everything; Sold starts ticked for new products, and stock is kept for Kind Product (or no Kind). No stock exists until a receipt or a count is posted. To enter what is on the shelves today, make a Stock Count per Location (Fill with this Location's products, enter Counted and a cost for each product, set Done).
- Shipments do not take stock out yet (1.0.30).
- **Scripts and agents:** a Product save with lines now puts each line in a lines group: send Units lines with `"line_group": "units"` and Reorder Levels with `"line_group": "reorder"`; a line without one is a variant. A field of one group on a line of another answers `400 LINE_GROUP_INVALID`. As before, a save that sends `lines` replaces all of the record's lines, every group included.
- Check after the restart: health shows `"version":"1.0.29"`; `npm run db:migrate` says the migrations are applied; Organization → Production shows **Stock Receipts**, **Stock Counts** and **Stock**; a product shows **Units** and **Reorder Levels** tables and a **Stock** section; a vendor bill shows **Receive stock**; `GET /api` lists `GET /api/stock`.

Health reports `"version":"1.0.29"`.

### 5.2.27 Existing install to 1.0.30 (shipments take stock out, Stock Moves, Issuer on print)

Same steps as §5.2.1, **with a migration: run `npm run db:migrate`** before the restart (`0026_stock_posting_skip`: one new table; nothing existing changes). No new libraries. Catalog seed pack `1.0.30-r1`. Back up first (`npm run backup`). **Coming from 1.0.28 or older:** the same `npm run db:migrate` also runs `0025` (§5.2.26).

- **Shipments already Shipped or Delivered never take stock out.** The migration lists them in `stock_posting_skip`; the first start of 1.0.30 lists any shipped since, and logs `Stock: N shipments shipped before this version will take nothing out of stock.` Opening one shows a note saying so. Draft and Packed shipments post when they are next set to Shipped.
- **From now on, Shipped needs a Ship from that holds stock**, when the shipment has a line with a stocked product (Kind Product) and a quantity: otherwise the save answers `400 NO_STOCK_LOCATION`. Tick **Holds stock** on the Locations you ship from (Environment → Locations) before the first shipment. Shipments of services or text-only lines are not affected. Stock may go below zero: enter opening stock with a Stock Count (§5.2.26) so on-hand figures mean something.
- Without the migration, a shipment set to Shipped saves but moves no stock (the log says `Stock posting failed … relation "stock_posting_skip" does not exist`); run the migration and restart.
- The first start merges the new catalog seed: **Stock Moves** under Production, the **Information only (not shipped)** tick on Transaction lines, and the buttons declared on record types. It also updates the shipped print templates (the log says `Print templates: updated Invoice, Estimate, Quote, Packing Slip.`): they now print the transaction's **Issuer** (the Primary Org when it has none) and, on the packing slip, the organization of the Ship from Location. A template edited on the install is kept (`… edited on this install; left as is`): open it in Records Editor → Print Templates, click the top organization block, set Organization to **Issuer** and tick **Your organization when it is empty**.
- **Records Editor:** a Custom Record type made there can now hold records (before, saving one answered "is not registered"), and deleting one that still has records answers `409 TYPE_HAS_RECORDS` (delete its records first, or retire it); a field's Formula, Calculated default, lookup filter, Summary and Number automatically now save when edited (before, only at creation). Nothing to do; check any field you thought you had changed.
- **Scripts and agents:** `PATCH /api/records/<invoice>` that drops a line a Shipped or Delivered shipment was made from answers `400 LINE_ON_SHIPMENT` (not for invoices with an External ID). `PATCH` of a Shipped shipment that changes a line's product or Shipped quantity answers `400 STOCK_POSTED` once it has taken stock out: set Status back to `draft` first.
- Check after the restart: health shows `"version":"1.0.30"`; Organization → Production shows **Stock Moves**; an invoice's lines have **Information only (not shipped)**; a shipment made from an invoice shows **Take the lines from the invoice again** while it is a Draft; `GET /api` lists `/api/records/{id}/notices`; an invoice with an Issuer prints that organization at the top.

Health reports `"version":"1.0.30"`.

### 5.2.28 Existing install to 1.0.31 (Bills of Materials, production runs, alphabetical pick lists)

Same steps as §5.2.1. **No migration** when coming from 1.0.30 (from older versions, `npm run db:migrate` runs the earlier ones: §5.2.26, §5.2.27). No new libraries. Catalog seed pack `1.0.31-r1`. Back up first (`npm run backup`).

- The first start merges the new catalog seed: **Production Runs** under Production, the **Bill of Materials** table on Products, the Production Run and Stock Receipt print templates (`Print templates: added Production Run, Stock Receipt.`), and the hidden **Quote** value of Document kind.
- **Quote:** the value no longer shows in Document kind. Transactions already saved as Quote keep it and still convert to an invoice. The shipped Quote print template is archived when it is unedited and no transaction is a Quote (`Print templates: Quote archived …`); otherwise it stays.
- **Pick lists** are alphabetical from this version, except picklists that follow a process or sequence (every `…_status` and `…_priority` picklist, and the units of time). Nothing to do. A picklist made on the install is alphabetical; switch **Keep this order** on in Records Editor → Picklist if its values are steps.
- **Products made here:** tick **Made here**, then fill the Bill of Materials. Materials need **Used in production** ticked to be offered. No stock moves until a run is set to Done.
- **Scripts and agents:** a Product save with lines sends Bill of Materials lines with `"line_group": "materials"`. A script that created Quotes should use `estimate`.
- Check after the restart: health shows `"version":"1.0.31"`; Organization → Production shows **Production Runs**; a product shows a **Bill of Materials** table; an invoice's Counterparty list is in alphabetical order; Document kind has no Quote; `GET /api` lists `/api/records/{id}/fill-materials`.

Health reports `"version":"1.0.31"`.

### 5.2.29 Existing install to 1.0.32 (pick list editing, units on invoices and shipments, buttons)

Same steps as §5.2.1. **No migration** when coming from 1.0.30 or 1.0.31. No new libraries. Catalog seed pack `1.0.32-r1`. Back up first (`npm run backup`).

- The first start merges the new catalog seed: **Unit** on Transaction lines and on Shipment lines (the old free-text Unit on shipment lines is hidden, its values kept), the second statistics filter, and the buttons declared on record types. The Packing Slip template gains a Unit column where it was not edited.
- **Units:** nothing to do for existing records. A line with a Product and no Unit is in the product's stock unit, as before. Shipment lines saved before this version ship by their Shipped quantity.
- **Pick lists:** deleting a value that records use now asks for a replacement and rewrites the stored records. If a value was deleted with a replacement on an earlier version, records may still hold the old value: open the picklist in Records Editor, add the old value back, then delete it again with its replacement.
- **Scripts and agents:** `DELETE /api/catalog/value-sets/<name>` for a used value answers `409 REPLACEMENT_REQUIRED` with `usage` (it answered 200 before when the records were in the database). `DELETE /api/records/<invoice>` answers `409 INVOICE_HAS_SHIPMENTS` while it has shipments.
- Check after the restart: health shows `"version":"1.0.32"`; an invoice's lines have a **Unit** column; Records Editor → Picklist → a picklist shows its values with **Edit**; `GET /api` lists `/api/records/{id}/action`.

Health reports `"version":"1.0.32"`.

### 5.2.30 Several versions in one upgrade

An install several versions behind, **and on 1.0.43 or newer**, is upgraded in one go (an older one first upgrades to 1.0.43 and is started once: the opening of §5.2 and §5.2.43): check out the newest version, then the steps of §5.2.1 once (`npm ci`, `npm run db:migrate`, build, restart). `npm run db:migrate` runs every migration the database has not had, in order; the first start then merges the newest catalog seed and runs each version's one-time step (the stock Location tick, listing shipments shipped before stock was kept, the shipped print templates). Read the "Existing install to …" sections for every version you pass, for what to check and what scripts must change; the ones that need an action are §5.2.24 (`npm ci`), §5.2.26 (opening stock), §5.2.27 (Holds stock on the Locations you ship from; edited print templates). Tested 2026-11-28 from a 1.0.20 backup straight to 1.0.32.

### 5.2.31 Existing install to 1.0.33 (Units Shipped in the stock unit, rules follow a renamed value, home slides on light themes)

Same steps as §5.2.1. **No migration** when coming from 1.0.30 or later. No new libraries. Catalog seed pack `1.0.33-r1`. Back up first (`npm run backup`).

- **Units Shipped.** The first start moves every statistic that totals a shipment line's **Shipped** to **Shipped (stock unit)** and recomputes it; the log says `Statistics: <n> fed from shipment lines now total Shipped (stock unit) instead of Shipped.` A line with no stock-unit quantity (saved before 1.0.32, or with no product) counts its typed Shipped, so a value changes only where a line was shipped in another unit since 1.0.32 ("1 box" of 10 now counts 10). This runs once per install (`upgrade_steps_done` in the site settings). To count typed quantities on a statistic after all, set its **Value field** back to Shipped; it is left that way.
- A shipment's own **Units shipped** total follows the same rule from its next save.
- **Pick lists:** nothing to do. A rename or a delete with a replacement now also rewrites the rules that name the value. Rules written before this version that still name a value renamed on 1.0.32 are not found by this (the old value is gone): check statistics' filters and Custom Record types' buttons and posting values once if you renamed a value on 1.0.32.
- **Home slides:** the "Versa AGi styles" page is updated where it is still as shipped (`Site pack: updated Versa AGi styles.`). One edited on the install is kept; to get the dark panel there, add this at the end of its `<style>` block: `:root[data-theme="light"] { background: var(--bg-color); border-radius: 14px; }`.
- **New installs:** the main Location holds stock from the first start (before, from the second). An existing install is not changed.
- **Scripts and agents:** `DELETE /api/catalog/value-sets/<name>` of a value that only rules name now answers `409 REPLACEMENT_REQUIRED`. A statistic made on Shipments with Date and Value left empty gets `source_value_field: line_stock_qty`.
- Check after the restart: health shows `"version":"1.0.33"`; a statistic fed from Shipments shows **Shipped (stock unit)** as its Value field; with the site on the Light theme the home slides have a dark panel behind them.

Health reports `"version":"1.0.33"`.

### 5.2.32 Existing install to 1.0.34 (print templates in one place, every pick list value can be edited)

Same steps as §5.2.1. **No migration** when coming from 1.0.30 or later. No new libraries. Catalog seed pack `1.0.34-r1`. Back up first (`npm run backup`).

- **Custom Records loses its Print Templates tab** on the first start (the Print Templates type ships with **Show as tab** off). The templates themselves are untouched; they are made and changed in Records Editor → **Print Templates**. To have the tab back: Records Editor → Type → Print Templates → **Show as tab**. A later release that changes the catalog seed turns it off again, as for any setting of a type that comes with VBA.
- **Pick lists:** nothing to do. Values that come with VBA can now take your own label and be hidden; both are stored with the value (`edited`) and kept through later releases.
- **Scripts and agents:** `DELETE /api/catalog/value-sets/<name>` of a value that comes with VBA now answers `400 SYSTEM_VALUE` and changes nothing (before, it rewrote the records and the value came back at the next start). Use `PATCH { "api_value": "<value>", "active": false }` to hide it. `PATCH` with only `label` or `active` on such a value now answers 200 (before, `400 SYSTEM_VALUE`).
- Check after the restart: health shows `"version":"1.0.34"`; Records Editor → Print Templates opens on **All record types** and lists the Packing Slip under Shipments; Custom Records has no Print Templates tab; Records Editor → Picklist → Document status shows **Edit** beside every value.

Health reports `"version":"1.0.34"`.

### 5.2.33 Existing install to 1.0.35 (records bridged to each other, an integration on a Schedule)

Same steps as §5.2.1. **Migration 0027** (`npm run db:migrate`): one column, `data`, on `record_relations`, for a bridge's own fields. No new libraries. Catalog seed pack `1.0.35-r1`. Back up first (`npm run backup`).

- **Run the migration before the restart.** Without it the integration engine cannot read which integrations are on a Schedule and runs nothing; the log says "could not read which integrations are on a schedule ... npm run db:migrate" every few seconds until it is run.
- **On the first start**, once: every Schedule's **Integration** and **Location** values are carried over to bridges (the Related box on the Schedule). The log says how many, and names the Schedules whose integration now runs at the Schedule's times. The step is recorded in the site settings (`upgrade_steps_done`: `schedule-fields-to-bridges`) and never runs again, so a bridge you remove afterwards stays removed.
- **Check each integration that was named on a Schedule.** Until 1.0.34 the Schedule's Integration field did nothing and the integration ran on its own **Every (seconds)**. From 1.0.35 it runs at the Schedule's times (for a Schedule with no **Starts at**: counted from when the Schedule was made). If that is not what you want, open the Schedule and **Remove** the integration from its Related box; it then runs on Every (seconds) again. An install with no Schedule that named an integration is not affected.
- **Scripts and agents:** a save that sets `integration_id` or `location_id` on a Schedule now answers `400 RETIRED_FIELD` (the message gives the call to use). The error `SCHEDULE_INTEGRATION` ("That integration already has a schedule") is gone: an integration can be on several Schedules.
- **A run that fails** on a Schedule is tried again every **Every (seconds)** until a run succeeds; after five failed calls in a row the integration's status becomes **Error** and it stops (the log says "stopped (status Error)"). Fix the cause, then set it back to Active.
- Check after the restart: health shows `"version":"1.0.35"`; Environment → Schedule → open a Schedule: the form has **Starts at** and no Integration or Location field, and a **Related** box under it; Collaboration → Vendor → Integrations → open one: its Related box says "On no schedule: it runs on its own Every (seconds)" or names its Schedules and the next run.

Health reports `"version":"1.0.35"`.

### 5.2.34 Existing install to 1.0.36 (retiring and removing: the first clean-up)

Same steps as §5.2.1. **Migration 0028** (`npm run db:migrate`): drops four tables nothing reads (`value_set`, `value_set_item`, `field_definition`, `layout_definition`). No new libraries. Catalog seed pack `1.0.36-r1`.

- **Back up first** (`npm run backup`). This release takes stored values out of records, and the migration drops tables.
- **On the first start**, once (upgrade step `remove-retired-1.0.36`): the values records still hold in the fields this release removed are written to `.data/removed/removed-1.0.36-<time>.json`, then taken out of the records and their lines. Any Cycle Strip or Page Element ("Elements", the legacy palette) records are written there and deleted with their record type. The log line starts "Upgrade step remove-retired-1.0.36:" and gives the counts and the file. An install that held none of them gets no log line and no file.
- **The file** holds, per value: the record's id, its name, the field, the value (and the line's id). Nothing reads it. Keep it until the upgrade has been checked, then delete it. It is not part of `npm run backup`.
- **What is removed:** Release Notes 1.0.36, or Records Editor → Retired → "Removed by a release".
- **Upgrade steps** now run from one list, each once per install, recorded in the site settings (`upgrade_steps_done`). On the first start of 1.0.36 an install runs any it has not recorded (each finds nothing to do when its work was done by an earlier release). A step that fails is logged ("Upgrade step <key> failed and will be tried again at the next start") and stops the steps after it; fix the cause (usually `npm run db:migrate`) and restart.
- **Scripts and agents:** a save that sets a removed field answers `400` and says it was removed. A new shipment line that sets `line_unit` answers `400 RETIRED_FIELD`; use `line_uom`. `GET /api/catalog/retired` lists what is retired and what still uses each.
- **`npm run db:seed`** no longer fills the value set tables (they are gone). It still creates the Primary Org and the first accounts only when missing.
- Check after the restart: health shows `"version":"1.0.36"`; Records Editor has a **Retired** tab; its "Upgrade steps" list says **Done** on every row; "Retired, waiting to be removed" shows how many records still hold a value in each.

Health reports `"version":"1.0.36"`.

### 5.2.35 Existing install to 1.0.37 (the oldest version to upgrade from; old upgrade code removed)

Same steps as §5.2.1. **Migration 0029** (`npm run db:migrate`): copies any row of the old `projects` and `products` tables that is not a record yet (same id), then drops `projects`, `products` and `parties`. No new libraries. Catalog seed pack `1.0.37-r1`.

- **Back up first** (`npm run backup`). The migration drops tables, and the first start rewrites stored names.
- **Your install must be on 1.0.17 or newer.** `npm run db:migrate` reads the install's catalog stamp first. On an older install it prints "This install was last run on a release older than 1.0.17 ... Nothing was changed." and exits with an error. Then: restore nothing (nothing changed), upgrade to 1.0.17, start it once, and upgrade again. 1.0.16 writes the same stamp as 1.0.17 and is not told apart.
- **On the first start**, once each (Records Editor → Retired → Upgrade steps):
  - `old-names`: record type, home page row and driver names from before 1.0.3 are rewritten in the site settings, the stored catalog and five record fields. Log line "Upgrade step old-names:" with what was rewritten; no line when the install held none.
  - `saved-layout-additions`: layouts saved before 1.0.23 get the fields added since and are saved. Log line "Upgrade step saved-layout-additions: N saved layout(s) ...".
  - `old-catalog-row`: the catalog row `site` from before 1.0.0 is deleted when the Primary Org has its own.
- **Scripts and agents** must name record types by today's names: `statistics`, `page`, `inspection_report`. `environment_stat`, `public_html` and `communication_report` are no longer accepted.
- **`npm run db:seed`** no longer deletes the five accounts that releases before 0.7.145 seeded, and its summary counts projects and products as records.
- **Starting 1.0.37 without `npm run db:migrate`** logs "This install was last run on a release older than 1.0.17" on an install that is too old, and on any install the usual errors of a missing migration. Stop it, run the migrate step, start again.
- Check after the restart: health shows `"version":"1.0.37"`; Records Editor → Retired → "Upgrade steps" lists eight steps, each **Done**, and says installs older than 1.0.17 must upgrade to it first; the home page and your canvases paint as before; a Statistics form you had customised shows Time zone.

Health reports `"version":"1.0.37"`.

### 5.2.36 Existing install to 1.0.38 (Page Builder: each layer holds only what is its own)

Same steps as §5.2.1. **No migration** (`npm run db:migrate` applies none; run it as usual, it still checks the install is not older than 1.0.17). No new libraries. Catalog seed pack `1.0.38-r1`.

- **Back up first** (`npm run backup`). The first start takes five fields out of every Element and writes the canvases back in a new shape.
- **On the first start**, once each (Records Editor → Retired → Upgrade steps):
  - `remove-retired-1.0.38`: Target kind, Record mode, Input map, Page size and Page are taken out of the Elements. Their values are first written to `.data/removed/removed-1.0.38-<time>.json` (one entry per value, with the Element's id and name). Log line "Upgrade step remove-retired-1.0.38:".
  - `cell-shape`: stored canvas Rows and Cells lose the keys from before Elements (`kind`, `recordType`, `recordId`, `driver`, `recordMode`, `recordIds`). Log line "Upgrade step cell-shape: N Cell(s) and M Row(s) ...". Nothing a page shows changes: those keys were not read for paint.
  - `element-record-types`: an Element stored without its record type (an Organization board Element saved before 1.0.36) gets its driver's. No log line when there is none.
- **Also at the first start, not a step:** a Rendering Driver whose Record type was edited on the install is set back to the type its code paints.
- **Check before you upgrade:** Page Builder → Canvas → Elements, the Status column. An Archived Element stops painting from this release. Before, a Cell that had already placed it kept painting it.
- **Scripts and agents:**
  - A canvas may still be saved with the old Cell and Row keys; they are not stored. A Cell is `id`, `enabled`, `pairingId`, `renderOutput`, and for a driver that pages `pageNumber` and `showPager`.
  - An Element is `driver_id`, `selection_mode`, `target_record_id`, `filter_json` (the save sets `target_record_type`). Setting `render_option` answers 400 `RETIRED_FIELD`; setting one of the five removed fields answers 400 and says it was removed in 1.0.38.
  - A Rendering Driver record is made from `compatible_record_type` alone; `bind_shape` is not read.
- Check after the restart: health shows `"version":"1.0.38"`; Records Editor → Retired → "Upgrade steps" lists eleven steps, each **Done**; your pages paint as before; on Page Builder → Canvas → Configuration, the bar under a Row shows each Cell's Element by name with a **Render output** list.

Health reports `"version":"1.0.38"`.

### 5.2.37 Existing install to 1.0.39 (the third clean-up: open addresses nothing called, and what only they kept)

Same steps as §5.2.1. **Two migrations** (0030, 0031). No new libraries. Catalog seed pack `1.0.39-r1`.

- **Back up first** (`npm run backup`). The migration drops the `departments` table and the `department_id` column of `users`; the first start takes fifteen fields out of records, shipment lines and users.
- **`npm run db:migrate`:**
  - Before any migration runs, it writes every department and which user was in which to `.data/removed/removed-1.0.39-departments-<time>.json` and prints "The departments table goes in this release: N department(s) and M user(s) ...". It prints nothing when the table is empty, which it is unless the install was first seeded before 0.7.136. If the file cannot be written, nothing is migrated.
  - Migration 0030 then drops the column and the table.
  - Migration 0031 adds the index `record_open_outbound_idx` on `record`: the outbound Exchange rows still new or pending, by Integration and item. Nothing is rewritten; it takes a moment even on a long Exchange log.
- **On the first start**, once (Records Editor → Retired → Upgrade steps):
  - `remove-retired-1.0.39`: the stored values of the removed fields are written to `.data/removed/removed-1.0.39-<time>.json` (one entry per value, with the record's or user's id and name), then taken out of the records and out of each user's data. Log line "Upgrade step remove-retired-1.0.39:". No line and no file when nothing was held.
- **Removed:** eight open addresses, 404 now: `GET /api/public/business`, `/api/public/home-content`, `/api/public/staff`, `/api/public/services`, `/api/public/knowledge-articles`, `/api/public/metrics`, `/api/public/support-tickets`, `/api/public/system-landscape` (the last five always answered an empty list). Fields: Statistics Value, Unit, Category, Scale, Series; Page Homepage slot; Project Owner (text); User Bio, Department (text) and Department; Schedule Integration and Location; a Shipment line's typed Unit; Element Render Option; Rendering Driver Shape. Pick lists: Stat scale, Public HTML slot, Driver bind shape, Customer kind, Partner kind, Policy scope, Vendor category.
- **Check before you upgrade:** does anything of yours outside VBA call one of the eight addresses? Nothing in VBA or in another Versa product does. A web server log shows it: search for `/api/public/`. Two stay: `/api/public/products`, `/api/public/subscribe`.
- **Scripts and agents:** a save that names a removed field answers 400 `UNKNOWN_FIELD` and says what to use. The Users API (`POST /api/users`, `PATCH /api/users/{id}`) refuses `bio`, `department` and `department_id`, at the top level or inside `data`; before, it stored them. A user as read no longer has those three keys.
- Check after the restart: health shows `"version":"1.0.39"`; Records Editor → Retired → "Upgrade steps" lists twelve steps, each **Done**; the Retired list holds one row (the Quote value); sign-in works and Settings → Users lists your users.

Health reports `"version":"1.0.39"`.

### 5.2.38 Existing install to 1.0.40 (data retention; Exchange as one row per operation)

Same steps as §5.2.1. **Two migrations** (0032, 0033). No new libraries. Catalog seed pack `1.0.40-r1`.

- **Back up first, with the release you are on, and copy that backup somewhere else.** Two things in this release delete for good: the first start deletes Exchange rows, and from 1.0.40 a backup run deletes the backup before it (Backups kept is 1 on every install until you change it).
- **`npm run db:migrate`:** migration 0032 adds the index `record_exchange_item_idx` on `record` (an item's Exchange rows, by Integration and item); 0033 adds the tables `mail_log` and `request_log`. Nothing is rewritten.
- **On the first start**, once (Records Editor → Retired → Upgrade steps):
  - `exchange-one-row-per-operation`: Exchange rows stored as one per exchange become one per item and operation. For each item on each Integration and side: the first row that reached OK becomes its **Create** (when none did, its newest row), the newest row after it its **Update**, its newest delete its **Delete**. **The other rows are deleted for good**; no file is written. Log line "Upgrade step exchange-one-row-per-operation: Exchange: N Create and M Update row(s) kept, K row(s) between them deleted." No line when there are no Exchange rows.
  - `remove-retired-1.0.40`: an Exchange row made by hand that still said "Create or update" has that value saved to `.data/removed/removed-1.0.40-<time>.json` and emptied. Usually nothing to do.
- **Uploaded files no record names are not deleted at the upgrade.** The first start writes down when this install began to check (`retention_since` in the site settings, shown under "On disk"). A file older than that is counted from that moment, so what was left on disk by records deleted, or files taken off forms, since the install began goes when "Files no record uses" (30 days) has passed since the upgrade. Settings → Data retention says how many such files there are. To keep them longer, raise the limit; to keep one, attach it to a record again or copy it from the uploads folder.
- **New on disk:** `.data/logs/server.log` (and later `server.log.1`). The server's own text log, kept to 10 MB until you change it. It is not in a backup.
- **New setting, optional:** `VBA_BACKUPS_DIR` in `.env.local` moves the backup folder (§3.7).
- **Partners on older releases:** nothing changes in what two installs send each other. Upgrade them in any order.
- **Scripts and agents:** an Exchange row's `action` is `create`, `update` or `delete`; `upsert` is gone, and a script that counted Exchange rows per item to count exchanges no longer can. New addresses: `/api/settings/retention`, `/api/logs/mail`, `/api/logs/requests` (admin).
- Check after the restart: health shows `"version":"1.0.40"`; Records Editor → Retired → "Upgrade steps" lists fourteen steps, each **Done**; Settings → Data retention opens and lists six limits, five folders and the database's tables; Collaboration → Vendor → Exchange shows Create, Update and Delete in the Action column.

Health reports `"version":"1.0.40"`.

### 5.2.39 Existing install to 1.0.41 (VBA runs backups itself)

Same steps as §5.2.1. **No migration** when coming from 1.0.40. No new libraries. Catalog seed pack `1.0.41-r1`.

- **Back up first, and copy that backup somewhere else.** From this release a backup runs every night and, with Backups kept at 1, replaces the one before it: the backup you make before upgrading is gone the next night unless it was copied.
- **On the first start**, once (Records Editor → Retired → Upgrade steps): `backup-schedule` makes the Schedule **Daily backup** (Active, every 1 day, Starts at 02:00, the install's time zone) and chooses it as the backup schedule. The start prints `Upgrade step backup-schedule: Backups now run on the schedule "Daily backup" (every day at 02:00).` The first backup runs at the next 02:00. To change the time, or to stop VBA running backups, see §3.7; the choice is never set back.
- **Disk:** a backup holds the database dump and the uploaded files (unless `VBA_BACKUP_UPLOADS=false`), in the backup folder (`backups` in the app folder, or `VBA_BACKUPS_DIR`). Settings → Data retention shows its size after the first run. While a run is under way the folder holds the old backup and the new one.
- **Cron or a timer that runs `npm run backup`:** take it out, or change the Backup schedule to None. Both together are harmless but each replaces the other's backup.
- **A failed run leaves no folder** (before, it left what it had written). A script that looked into a failed run's folder finds none; the reason is in what the command prints.
- **Scripts and agents:** new addresses `GET` and `POST /api/settings/backup` (admin); `GET /api/settings/retention` also answers `backups`, and `PUT` takes `backup_schedule_id`.
- Check after the restart: health shows `"version":"1.0.41"`; Records Editor → Retired → "Upgrade steps" lists fifteen steps, each **Done**; Settings → Data retention → Backups names Daily backup and the next backup's time; press **Back up now** once and see the backup appear in the list. The next morning, see that the night's run is the last backup shown.

Health reports `"version":"1.0.41"`.

### 5.2.40 Existing install to 1.0.42 (a failed backup is told, a hung one stopped)

Same steps as §5.2.1. **No migration** when coming from 1.0.41, no upgrade step. No new libraries. Catalog seed pack `1.0.42-r1`.

- **Set a system mailbox** (Settings → E-Mail Delivery) if the install has none: a failed backup is mailed to the administrators only when one is set. Check that each administrator's address on Users is one that is read.
- **New limit: Backup time limit**, 120 minutes on every install. A backup VBA runs that takes longer is stopped and counts as failed. On an install whose backup takes more than an hour, raise it (Settings → Data retention) before the next night.
- **New on every page for administrators:** a line at the top while the last backup VBA ran failed, or while the chosen backup schedule will run nothing. An install whose last backup failed before the upgrade shows the line at once after it: press **Back up now**.
- **Scripts and agents:** new address `GET /api/alerts`; `GET /api/records/{id}/relations` also answers `used_by`; `GET /api/catalog/relation-kinds` also answers `user` per kind; `data_retention` has a seventh key, `backup_minutes`; `last` of `GET /api/settings/backup` may carry `mailed` or `mail_off`.
- Check after the restart: health shows `"version":"1.0.42"`; Settings → Data retention → Limits starts with Backup time limit; open the Schedule "Daily backup" (Environment → Schedule → Schedules) and see "Used by 1 · Backups" in its Related box.

Health reports `"version":"1.0.42"`.

### 5.2.41 Existing install to 1.0.43 (who is told of a failed backup; a link in the mail)

Same steps as §5.2.1. **No migration** when coming from 1.0.42, no upgrade step. No new libraries. Catalog seed pack `1.0.43-r1`.

- **Nothing changes until you change it:** a failed backup on the schedule is still mailed to every active administrator, with no link.
- **Set Address of this install** (Settings → Modes) to the address people open, for example `https://admin.example.com`, so the mail carries a link. On the server itself the browser may be at `localhost`: type the address others use, not that one.
- **Add an operations mailbox** under Settings → Data retention → Backups → Also tell, if the people who look after the server are not administrators in VBA.
- **Scripts and agents:** `PUT /api/settings/retention` takes `backup_tell`, and stores nothing when any part of the request is refused (before, limits sent with a refused `backup_schedule_id` were not stored either, but the order was not promised); `backups.tell` and `last.mail_to` are new in the answers; `GET`/`PUT /api/settings/system` carry `install_address`.
- **Lists sort by what they show:** a pick list column by its labels, a number by its size, a linked record by its name. Nothing to set. A list that opened with two columns of one name because the type has two fields with that label (a Custom type's own "Status") now opens with the record's own; people who chose their columns before keep their choice in their browser, and can untick one under **Columns**. Give the second field a label of its own in Records Editor.
- Check after the restart: health shows `"version":"1.0.43"`; Settings → Modes has Address of this install; Settings → Data retention → Backups has "Who is told by mail when a backup on the schedule fails".

Health reports `"version":"1.0.43"`.

### 5.2.42 Existing install to 1.0.44 (in one list, a label names one field)

Same steps as §5.2.1. **No migration** when coming from 1.0.43, no upgrade step. No new libraries. Catalog seed pack `1.0.44-r1`.

- **Nothing stored changes.** Fields that already share a label stay as they are and can still be edited.
- **Find them:** Settings → Records Editor → Field. Each field that shares its label with another field of the same list carries the mark **Same label as** and the other field's name. Statistics shows it on its two "equals" fields; that pair ships with VBA and needs nothing from you (OI-64).
- **Rename one of each pair of your own** (the field → Label), so lists, Columns and the Filter can tell them apart. People who had both columns showing keep both until then.
- **Scripts and agents:** `POST /api/catalog/fields` and `PATCH /api/catalog/fields/{type}/{field}` answer `400 LABEL_TAKEN` when the label is in use in the same list (the header, or one table of lines) of the type. A script that makes a field labelled "Status", "Name" or "External ID" on a type now fails: label the field for what it holds.
- Check after the restart: health shows `"version":"1.0.44"`; adding a field labelled Status to any record type in Records Editor is refused with the reason.

Health reports `"version":"1.0.44"`.

### 5.2.43 Existing install to 1.0.45 (the oldest version to upgrade from is 1.0.43)

Same steps as §5.2.1. **One migration** (`0034`: it deletes one row that only marked an upgrade step as run). No upgrade step, no new libraries. Catalog seed pack `1.0.45-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or 1.0.44**.
- **An older install:** install release 1.0.43 with the usual steps (back up, `npm ci`, `npm run db:migrate`, build, restart), start it once and check Records Editor → Retired → "Upgrade steps" says **Done** on all fifteen rows. Then upgrade to this release. `npm run db:migrate` of this release refuses an older install: "This install was last run on a release older than 1.0.43 ... Upgrade to 1.0.43 first and start it once, then upgrade to this release. Nothing was changed."
- **An install on 1.0.43 or 1.0.44 with an unfinished upgrade step:** `npm run db:migrate` prints "This install did not finish N upgrade step(s) of 1.0.43: <names> ... Nothing was changed" and stops. This release no longer has those steps, so it cannot finish them. Go back to 1.0.43 (or 1.0.44), start it, and read `.data/logs/server.log` for "Upgrade step <name> failed": the line says why. When a start prints no such line and the Retired tab shows every step Done, upgrade again.
- **Starting 1.0.45 without `npm run db:migrate`** logs the same two messages on such an install, and carries on. Stop it, restore the backup, and do the upgrade in order.
- **On the first start:** no line beginning "Upgrade step". The fifteen step names stay in the site settings (`upgrade_steps_done`) through this start and are taken out on the next one.
- **Backups:** the schedule "Daily backup" is no longer made by an upgrade step but by the set-up of a new install. Your install's backup schedule, or your choice of none, is untouched.
- **`.data/removed/`:** nothing writes there any more. The files from 1.0.36 to 1.0.40 can be deleted once you have checked them.
- Check after the restart: health shows `"version":"1.0.45"`; Records Editor → Retired → "Upgrade steps" says **None.** and that installs older than 1.0.43 must upgrade to it first; Settings → Data retention → Backups names the schedule it named before.

Health reports `"version":"1.0.45"`.

### 5.2.44 Existing install to 1.0.46 (a project shows what came in, what it cost and what is left)

Same steps as §5.2.1. **No migration** when coming from 1.0.45 (from 1.0.43 or 1.0.44: `0034`, see §5.2.43). **One upgrade step.** No new libraries. Catalog seed pack `1.0.46-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer**. An older install first upgrades to 1.0.43 and is started once, then upgrades to this release (§5.2.43, "An older install"); `npm run db:migrate` of this release refuses it and changes nothing.
- **No record changes.** Two fields are added by the release: **Project** on Production Runs and **Cost of shipment** on Transactions. Both are empty on existing records.
- **Upgrade step `saved-layouts-1-0-46`** runs at the first start, once. A detail or edit layout this install saved for Production Runs gets Project after Location; one saved for Transactions gets Cost of shipment after Project (at the end of the first section when the layout does not hold that field). A field already placed, shown or hidden, is left alone. Log line when it changed any: "Upgrade step saved-layouts-1-0-46: N saved layout(s) now hold the fields 1.0.46 added ...". An install with no saved layout for those types logs nothing; the fields show by themselves there.
- **Projects show Money** (In, Out, Made, Net) above Linked from as soon as a project has an invoice, a bill or a production run. The figures are worked out when the project opens, from records you already have: no step fills anything in.
- **A project's Out can be lower than the total of its bills under Linked from.** A bill that a Stock Receipt names is left out of Out (its cost is in stock and comes back as Made when a run uses that stock). The block names each bill it left out.
- **To get Made on a project,** open each Production Run that was for it and pick the **Project**.
- **A Custom Record type** takes part once you set it: Settings → Records Editor → Record Types → the type → **Money** (amount field, kinds, and what counts as In, Out or Made). Until then its records are listed under Linked from without a total, as before.
- **Scripts and agents:** `GET /api/records/{id}/money` (new). `GET /api/records/{id}/linked` is unchanged for Transactions; Production Runs now carry `amount` (their Total cost) and a total.
- Check after the restart: health shows `"version":"1.0.46"`; a project with an invoice shows the **Money** block; an open bill shows **Cost of shipment** and an open production run shows **Project**; Records Editor → Retired → "Upgrade steps" lists `saved-layouts-1-0-46` as **Done**; the Glossary has the section "Money on a project".

Health reports `"version":"1.0.46"`.

### 5.2.45 Existing install to 1.0.47 (paying people: payee facts, a voucher, withholding, totals on a list)

Same steps as §5.2.1. **No migration** when coming from 1.0.45 or 1.0.46 (from 1.0.43 or 1.0.44: `0034`, see §5.2.43). **One upgrade step** (two when coming from before 1.0.46: `saved-layouts-1-0-46` runs first, §5.2.44). No new libraries. Catalog seed pack `1.0.47-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer**. An older install first upgrades to 1.0.43 and is started once, then upgrades to this release (§5.2.43, "An older install"); `npm run db:migrate` of this release refuses it and changes nothing.
- **No record changes.** The release adds seven fields to Organizations (Payee kind, Tax form, Tax form status, Rate, Rate per, Paid by, Withhold %) and six to Transactions (Payment reference, Period from, Period to, Withhold %, Withheld, Paid out). All are empty on existing records, and stay empty until a payee is given a Withhold %: no bill you already have changes when it is next saved.
- **Four pick lists are added** (Payee kind, Tax form status, Rate per, Paid by) and the units get **day**. They are yours to change in Records Editor → Picklist; a later release keeps your labels and what you turned off (1.0.34).
- **Upgrade step `saved-layouts-1-0-47`** runs at the first start, once. A detail or edit layout this install saved for Transactions gets Payment reference, Period from and Period to after Paid date, and Withhold %, Withheld and Paid out after Amount (at the end of the first section when the layout does not hold that field). A field already placed, shown or hidden, is left alone. Log line when it changed any: "Upgrade step saved-layouts-1-0-47: N saved layout(s) now hold the fields 1.0.47 added to Transactions ...". An install with no saved Transactions layout logs nothing; the fields show by themselves there. Organizations need no step.
- **A list of Transactions with no saved columns shows the six new fields as columns** (a list shows every header field until columns are chosen). Hide them with **Columns**, per person, or set the list's columns in Records Editor → Layouts.
- **The Payment Voucher** print template is installed at the first start and offered in **Print** on every bill. A template you edited is never overwritten (1.0.27).
- **Withholding takes effect only where you enter a percentage.** VBA ships no rate. Put the payee's **Withhold %** on the organization; each bill written for them from then on takes it. Bills already written are not changed, also not when they are saved again later (marked paid, a note added); to apply a percentage to one, type it in that bill's Withhold %.
- **Totals** is a new button on every list of records, beside Filter. It reads the records each time; nothing is stored on the server (the last choice per list is kept in the browser).
- **Scripts and agents:** `GET /api/records/totals` (new). `taken_from` on a field (`POST /api/catalog/fields`, `PATCH /api/catalog/fields/{object}/{api_name}`). `IF` in a formula may have two parts.
- Check after the restart: health shows `"version":"1.0.47"`; an open vendor shows **Payee kind**; an open bill shows **Payment reference** and **Withheld**, and **Print** offers **Payment Voucher**; the Transactions list has a **Totals** button; Records Editor → Retired → "Upgrade steps" lists `saved-layouts-1-0-47` as **Done**.

Health reports `"version":"1.0.47"`.

### 5.2.46 Existing install to 1.0.48 (the Glossary covers what VBA does now)

Same steps as §5.2.1. **No migration** when coming from 1.0.45 or newer (from 1.0.43 or 1.0.44: `0034`, see §5.2.43). **No upgrade step of its own** (an install coming from before 1.0.47 runs the steps of §5.2.44 and §5.2.45). No new libraries. Catalog seed pack `1.0.48-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **Nothing in the database changes.** The Glossary's sections and entries are part of the release: eleven new sections with 113 entries show under Glossary → Glossary of terms after the restart.
- Check after the restart: health shows `"version":"1.0.48"`; Glossary → Glossary of terms has the sections **Records and fields**, **Stock** and **Keeping and upgrading**.

Health reports `"version":"1.0.48"`.

### 5.2.47 Existing install to 1.0.49 (pick lists checked, more alerts, the request log's answers, less work per read)

Same steps as §5.2.1. **One migration:** `0035_request_log_status` (the request log gets a `status` column; rows already there keep none). From 1.0.43 or 1.0.44, `0034` runs too (§5.2.43). **One upgrade step:** `line-groups-1-0-49`. No new libraries. Catalog seed pack `1.0.49-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **The step, once, at the first start:** lines stored with no lines group get the first lines group of their record type. Every record read did this until 1.0.48; from 1.0.49 a save stores the group. The log says "Upgrade step line-groups-1-0-49: N stored line(s) got the lines group of their record type." when it changed any (most installs: none, because the reads already did it).
- **Scripts that write pick list fields:** a save that sets a pick list field to a text its list does not have is now refused (`400 NOT_IN_PICK_LIST`, nothing saved). The message lists the values and, when a label was sent, the developer value to send. Before the upgrade, a script that sent labels ("Bill") or free text stored them; after it, it must send developer values (`bill`). Records that already hold such a value are not changed and still save; `GET /api/catalog/value-sets` lists every list's values. Status takes the type's own Status values and, on every type, `active` and `archived`.
- **The request log** (Settings → Data retention → Request log) has an **Answer** column. A call is logged when its answer has gone: a call that is still being answered is not in the list yet. The log is written from one place in the server process (`src/lib/logs/answer-watch.ts`, started from `src/instrumentation.ts`), which listens on Node's HTTP server; a server put in front of VBA changes nothing about it.
- **The top-of-page line** can now also say that an Integration stopped (Status Error) or that mail is not going. Both go by themselves: the first when the Integration's Status is set back to Active, the second when a message is sent or the failed rows pass the Mail log limit.
- **Address of this install:** Settings → Modes → **Check** calls `<address>/api/health` from the server. `no_answer` from a server that cannot reach its own public address is normal behind some routers and proxies; open the address in a browser instead. Once the address is set, the welcome, password reset and e-mail confirmation mails use it too. Set it on every install that sends mail.
- **Exchange:** the fields Replicate, Source organization and Target organization and five pick list values are hidden and listed under Records Editor → Retired. Stored values stay until a later release's clean-up step.
- **Start-up and reads:** the record types are compared with their table rows once after a start and again only when a type is made or changed in Records Editor. Nothing to do.
- Check after the restart: health shows `"version":"1.0.49"`; the log has no line starting "Upgrade step line-groups-1-0-49 failed"; Settings → Data retention → Request log shows an Answer for new calls; `curl -sS -X PATCH localhost:<port>/api/records/<id>` with a pick list field set to `"zzz"` answers 400 `NOT_IN_PICK_LIST`.

### 5.2.48 Existing install to 1.0.50 (list columns, the Filter by name, money per currency, a draft receipt, "also equals")

Same steps as §5.2.1. **One migration:** `0036_primary_org_flag` (it changes no table: it sets the Primary Org flag on an install that never had it); from 1.0.48 or older, `0035` runs too (§5.2.47). **One upgrade step:** `saved-layouts-1-0-50`. No new libraries. Catalog seed pack `1.0.50-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **The step, once, at the first start:** a layout saved for Statistics that still holds the label "equals" for the second condition's value gets "also equals". The log says "Upgrade step saved-layouts-1-0-50: N saved layout(s) of Statistics now say "also equals" …" when it changed any. A label typed over on the install is left.
- **Money on a project can show more than it did.** (1) A bill whose Stock Receipt is still a **Draft** is now counted in **Out**; it leaves Out when the receipt is Received. A project with such a bill shows a higher Out and a lower Net after the upgrade: finish or delete the draft receipt. (2) A project whose records are in more than one currency shows one set of figures per currency. A transaction with an empty Currency counts in the Currency field's default.
- **A stored statistic with no Time zone** is no longer read with the install's time zone standing in. None should exist (every save gives one, and a step gave one to all stored statistics in 1.0.21). If the server log says "The statistic has no Time zone. Open it and save it", do that: the statistic is not refreshed from records until then.
- **The top-of-page line** can now also say that a record type has two fields of one label, one shipped and one of the install's own. It goes when one of the two is given another label (Settings → Records Editor → Field) or hidden.
- **Scripts that make record types:** a parent that `GET /api/catalog/record-types` → `parents` does not list is refused (`400 INVALID_PARENT`). A type an older script made under such a parent stays; it shows on no screen. Delete it or make it again under a real division.
- **List types:** nothing to do. A list opens as before until **Show as column in the records list** is ticked on one of its fields.
- Check after the restart: health shows `"version":"1.0.50"`; the log has no line starting "Upgrade step saved-layouts-1-0-50 failed"; a project with records opens with its Money block and a click on **Out** lists the bills.

Health reports `"version":"1.0.50"`.

### 5.2.49 Existing install to 1.0.51 (a Location and its organizations)

Same steps as §5.2.1. **One migration:** `0036_primary_org_flag` (it changes no table: it sets the Primary Org flag on an install that never had it); from 1.0.48 or older, `0035` runs too (§5.2.47). **One upgrade step:** `location-organizations-1-0-51`. No new libraries. Catalog seed pack `1.0.51-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **The step, once, at the first start:** every Location is joined to its organization (a bridge of kind `location_organization`): the one its **Organization** field named, or, with none chosen or one that no longer exists, the organization its record belongs to (the Primary Org unless it was set otherwise). The join has **Primary address** on where the Location had that tick. The log says "Upgrade step location-organizations-1-0-51: N Location(s) joined to their organization." A Location already joined to that organization is left alone, so the step is safe to run again after a failure.
- **The footer Location is set up after the steps.** A new install gets its first Location ("Primary", the Primary Org's Primary address) at the first start. On an upgraded install this now waits until every upgrade step is done: if a step fails, no Location is made, and the next start tries the step again.
- **The two fields are retired, not deleted.** `organization_id` and `is_primary` on a Location are hidden and listed in Settings → Records Editor → Retired. Their stored values stay until a later release removes them. A script that still sets one gets `400 RETIRED_FIELD` with what to send instead (the Location's `relations`).
- **Check your shared buildings.** If one building was entered as two Locations (one per organization), keep one: open it, add the second organization under **Organizations here**, point any shipment or stock record at it, and delete the other. Nothing does this by itself.
- **An integration between two installs** carries a Location's own fields, not its organizations (OI-83). A Location received from another install has none until one is added.
- Check after the restart: health shows `"version":"1.0.51"`; the log has the step's line and none starting "Upgrade step location-organizations-1-0-51 failed"; Environment → Locations shows an **Organizations** column with a name on each of your Locations; the visitor footer still shows your address.

Health reports `"version":"1.0.51"`.

### 5.2.50 Existing install to 1.0.52 (an Event's organizations, and its times from a Schedule)

Same steps as §5.2.1. **No migration** of its own; from 1.0.48 or older, `0035` runs too (§5.2.47). **No upgrade step** of its own; from 1.0.50 or older, the 1.0.51 step runs (§5.2.49). No new libraries. Catalog seed pack `1.0.52-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **Nothing stored changes.** The release adds a kind of bridge (`event_organization`, an Event to an organization, with a Role) and gives the existing kind `event_schedule` a Timing. An Event already joined to a Schedule has Timing 0 (at the Schedule's time).
- **An Event already on a Schedule now takes that Schedule's times.** Until this release the join was a note only. After the upgrade the Event's Related box says when it next happens. If an Event was joined to a Schedule it should not follow, remove the join (Environment → Event → the Event → Related → Schedules → Remove).
- **Nothing runs at those times.** No timer, no table and no log is added: the times are worked out when a screen or a script asks (`GET /api/records/{event id}/occurrences`), and an answer holds 500 times at most. There is nothing new under Settings → Data retention because nothing new is kept.
- Check after the restart: health shows `"version":"1.0.52"`; open an Event: its Related box has **Organizations** and **Schedules**; open an organization: its Related box has **Events** under **Locations**.

Health reports `"version":"1.0.52"`.

### 5.2.51 Existing install to 1.0.53 (an organization's four ticks)

Same steps as §5.2.1. **One migration:** `0036_primary_org_flag` (it changes no table: it sets the Primary Org flag on an install that never had it); from 1.0.48 or older, `0035` runs too (§5.2.47). **One upgrade step:** `organization-lists-1-0-53`; from 1.0.50 or older, the 1.0.51 step runs before it (§5.2.49). No new libraries. Catalog seed pack `1.0.53-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **`npm run db:migrate` is not optional for this release.** Until 1.0.52 an install whose Primary Org never carried the flag took its first organization of type Org as the Primary Org; every install made by `npm run db:seed` before 1.0.53 is one. From 1.0.53 only the flag says which organization is the Primary Org, and the stored catalog (your own record types, fields and saved layouts) is kept under it. Migration `0036` gives that organization the flag; an install that has a flagged organization is left alone. An install started on 1.0.53 without the migrate step says so in its log ("This install has a stored catalog and no organization that carries the Primary Org flag…"), uses none of its own catalog and runs no upgrade step: stop it, run `npm run db:migrate`, start it again.
- **The step, once, at the first start:** every organization is ticked for the list its Organization type named (Vendor, Customer, Partner or Branch; an organization of type Org gets no tick). The log says "Upgrade step organization-lists-1-0-53: N organization(s) ticked for their list." An organization that has the tick stored already is left alone, so the step is safe to run again after a failure.
- **Organization type is retired, not deleted.** The column `organizations.org_type` and its pick list stay until a later release removes them (OI-86); nothing reads them but this step and migration `0036`. A new organization gets the column's default there. Settings → Records Editor → Retired lists the field.
- **Scripts that create or filter organizations must change.** `org_type` in a save answers `400 RETIRED_FIELD` with what to send (`"data": { "is_customer": true }`), and so does `GET /api/organizations?org_type=…` (send `list=customer`). The API no longer returns `org_type`; a script that looked for the organization of type `internal` reads `is_primary` instead.
- **Three fields no longer refuse an organization for its type.** Customer on a Project, Vendor on a transaction line and Vendor on a stock receipt take any organization, and the save ticks the list on it. If you relied on the refusal to keep customers out of vendor fields, the Vendor list now shows what was used as a vendor.
- **A settings save answers after the database holds it.** `PUT /api/settings/system`, `/api/settings/branding`, `/api/settings/public-content` and the brand music upload used to answer `200` while the write to `site_settings` was still queued; a script that read the table straight after could see the old value. They now wait for the write, as `/api/settings/retention` already did. A write that fails is still only logged ("Failed to persist site settings to Postgres"), not refused (OI-90).
- **`npm run db:seed`** now gives a new install's first organization the Primary Org flag (migration `0036` then finds it flagged and changes nothing).
- Check after the restart: health shows `"version":"1.0.53"`; the log has the step's line and none starting "Upgrade step organization-lists-1-0-53 failed"; Collaboration → Vendor, Customer, Partner and Branch list what they listed before; Organization → Configuration → Organizations shows the four tick columns; Settings → General still names your Primary Org.

Health reports `"version":"1.0.53"`.

### 5.2.52 Existing install to 1.0.54 (list columns from joins, and Next time)

Same steps as §5.2.1. **No migration** of its own; from 1.0.52 or older, `0036` runs (§5.2.51, where `npm run db:migrate` is not optional). **No upgrade step** of its own; the steps of the releases between run as their sections say. No new libraries. Catalog seed pack `1.0.54-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **Nothing stored changes.** The release adds columns to three lists (Events, Schedules, Knowledge) from the joins the records already have, and one read-only API call (`GET /api/records/next-times?type=event|schedule`).
- **Nothing runs and nothing is kept.** The next times are worked out when a list or a script asks; there is nothing new under Settings → Data retention.
- **A choice of columns on these three lists starts again.** A browser remembers which columns a user chose for a list by the list's set of columns. Events, Schedules and Knowledge gain columns, so each shows all its columns once after the upgrade; choose again under **Columns**. Other lists keep their choice.
- Check after the restart: health shows `"version":"1.0.54"`; Environment → Event lists **Schedules**, **Organizations**, **Locations** and **Next time**; an Event on an Active Schedule shows a time there.

Health reports `"version":"1.0.54"`.

### 5.2.53 Existing install to 1.0.55 (an install's changes to shipped types and fields are kept)

Same steps as §5.2.1. **No migration** of its own; from 1.0.52 or older, `0036` runs (§5.2.51, where `npm run db:migrate` is not optional). **No upgrade step** of its own. No new libraries. Catalog seed pack `1.0.55-r1`.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **What changes at a new release's first start.** A shipped record type or field is taken from the release, except the attributes the install changed: a type's label, description, Show as tab, order and hidden; a field's label, Required, default value, order, hidden and list column. The stored catalog marks them (`edited` on the type or field, a list of attribute names), written when an admin saves the change in Records Editor or over the API.
- **This upgrade itself still puts shipped types and fields back, once.** Changes made on 1.0.54 or older carry no mark, so the release cannot tell them from an older release's wording. Before the upgrade, note what was changed on shipped types and fields (tabs turned off, labels, hidden fields); after it, set them again. They then stay through every later release.
- **A field a release retires is hidden whatever the install chose**, and a shipped field's rules (formula, summary, lookup filter, numbering) follow the release (OI-93).
- **Request log:** reading it (the screen or `GET /api/logs/requests`) waits for a write of the last seconds' calls that is under way, so those calls are in the list.
- **Nothing new is kept:** the marks are part of the stored catalog (`catalog_overlay`), one short list per changed type or field.
- Check after the restart: health shows `"version":"1.0.55"`; turn a shipped type's **Show as tab** off in Records Editor, and `GET /api/catalog/record-types/<type>` shows `"edited":["show_as_tab"]`.

Health reports `"version":"1.0.55"`.

### 5.2.54 Existing install to 1.0.56 (the pages for agents; a helper for Python scripts)

Same steps as §5.2.1. **No migration** of its own; from 1.0.52 or older, `0036` runs (§5.2.51, where `npm run db:migrate` is not optional). **No upgrade step** of its own. No new libraries. Catalog seed pack `1.0.55-r1`, unchanged.

- **Check the version first:** `curl -sS localhost:<port>/api/health`. This release upgrades an install on **1.0.43 or newer** (§5.2.43, "An older install").
- **What changes:** the documents (`AGENTS.md`, the pages under `docs/agents/`, this manual §2.0, `docs/ops/WORKING_WITH_VBA.md`, the release notes, the README) and one new file for agents' scripts, `scripts/agents/vba_client.py`. The server is that of 1.0.55 with a new version number.
- **The helper needs Python 3.8 or newer** on the machine where an agent's script runs, and no library. The server does not use it: an install with no Python runs as before. An agent imports it from this install's folder (`docs/agents/sign-in.md`, "In Python: the helper"). The agent's address, email and password come from its environment (`VBA_URL`, `VBA_EMAIL`, `VBA_PASSWORD`); nothing in this folder holds them.
- **An agent that wrote its own sign-in** can replace it with the helper. Its old script keeps working: the sign-in itself did not change.
- **The build and the restart are still needed.** Health reads the version from the build.
- **From 1.0.55, the first start takes nothing from the release.** The seed pack is the same, so shipped record types and fields stay as stored. From 1.0.54 or older, §5.2.53 applies.
- **An agent that works on the install reads `AGENTS.md` again after the pull.** "Load first" names the page for each need; the rules for calling the API are in `docs/agents/README.md`.
- **Nothing new is kept.**
- Check after the restart: health shows `"version":"1.0.56"`; `AGENTS.md` at the top of the copy has the section "On a Versa AGi machine". Where Python is on the machine: `python3 -B scripts/agents/vba_client_test.py` ends with `OK` (it uses no install and no network).

Health reports `"version":"1.0.56"`.

### 5.3 What v1 must **not** do

- `db:seed` that truncates tenant data in production  
- Delete system fields tenant hid  
- Install agent packages before durable catalog cutover  
- Silent `main` promote without the Primary User  


### 5.4 Agent packages (D5 — landed 0.7.132)

Install/uninstall API is live: `c_`-prefixed seeds, hide-not-delete of system fields, Primary-Org-scoped overlay rows. Operator flow:

- Package verify → install seed merge → enable → smoke → rollback=disable
- Uninstall removes the package's overlay rows; hidden system fields reappear (hide-not-delete)
- Expand this section as packages are authored  


### 5.5 Branding upgrades (D6 parallel)

- Theme/logo/white-label assets may ship without catalog package framework  
- Still must not clobber tenant-uploaded brand assets on seed  

---

## 6. Catalog, data, and Records Editor ops

### 6.1 Today vs target

| Concern | Today (approx.) | Target |
|---------|-----------------|--------|
| Catalog durability | **Durable** — fixture `.data/catalog.json` / postgres `catalog_overlay` (0.7.105+), Primary-Org-scoped (0.7.132) | All zones honor saved layouts |
| Runtime layouts | Saved layouts on Records Editor | All zones honor saved layouts |
| Seeds | `scripts/seed.mjs` + fixtures; seed∪overlay merge on boot with `seed_pack` stamp | Versioned system seed packs |

### 6.2 Operator rules for Records Editor

- Treat the running review board as **product truth** over stale memory  

- After layout changes: hard-reload; verify **runtime** form/list, not only editor canvas  
- Do not hand-edit production catalog JSON without a backup  

### 6.3 Durable catalog operations (landed 0.7.105–0.7.132 — no future cutover runbook required)

The planned big-bang cutover was superseded by incremental delivery:

- **Storage:** fixture mode → `.data/catalog.json`; postgres → `catalog_overlay` table. Legacy `site`-keyed overlay rows migrate to the Primary Org on boot (0.7.132).
- **Merge:** system seed ∪ overlay on boot; a system field an admin hides is hidden, not deleted, and one a release retires is hidden first and removed by a later release (1.0.36, §5.2.34); new custom fields enforce the `c_` prefix (0.7.106).
- **Version stamp:** `overlay.seed_pack` records which seed-pack generation the overlay merged against (0.7.106).
- **Agent packages:** install/uninstall API writes `c_` seeds and overlay rows scoped to the Primary Org (0.7.132).
- **Operator rules:** back up `.data/catalog.json` / `catalog_overlay` before any seed work; never re-seed wipe `c_*`; verify Primary-Org scope after a migration boot.
- **Sample data:** Settings → Modes → Insert/Delete Sample Data (0.7.133); rows tagged `ba_sample:`; Demo mode writes none; the Primary Org is never deleted.  

---

## 7. Troubleshooting

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| UI unchanged after git pull | Stale `.next` / old `next start` | Rebuild + restart; hard-reload (§3.4) |
| Blank login (Chrome only) | Cached HTML shell | Hard-reload; confirm Cache-Control |
| Health DB disconnected | Postgres down / bad DATABASE_URL | `npm run db:status` / fix env |
| Layouts have no effect | Runtime not consuming saved layouts | Hard-reload; confirm the process was rebuilt; do not “fix” with a seed reset |
| Permission denied on shared host files | Wrong group/mode for `agi_agents` | chgrp agi_agents; 640 files / 2750 dirs as appropriate |
| Port already in use | Orphan next dev | Identify PID; stop intended instance only |
| Module factory / lucide crash | Dead import after icon swap | Remove unused import; rebuild; restart |

---

## 8. Open gaps

| Gap | Impact | Status |
|-----|--------|--------|
| Durable catalog overlay | D3 Primary-Org scope, D5 package API, Insert/Delete Sample Data | Shipped |
| VBA install skill | Host skill `business_admin` | Shipped |
| Production packaging (container/systemd unit) | Written customer install / unit file still thin | *TBD* |
| Automated post-deploy smoke script | Manual curls today | *TBD* |
| Postgres | Shipped default `DATA_SOURCE=postgres` + `.env.local` `DATABASE_URL` | Shipped |
| `migrate_agi_org` | Dry-run/apply; `--primary-source-org-id` required; host-org disable refused unless the Primary User asks | Shipped |

---

## 9. Quick reference commands

```bash
# Identity
git rev-parse --short HEAD
curl -s localhost:3200/api/health

# Quality gate
npx tsc --noEmit
npm run build

# DB
npm run db:status
npm run db:migrate
npm run db:seed

# Review board (example)
npx next dev --port 3200
```

---

## 10. Change log

| Date | Change |
|------|--------|
| 2026-12-19 | §2.0 rewritten: the install steps are in this manual (§2.1 to §2.6) and Versa AGi's skill `business_admin` holds only what is about the machine; the list of four instructions in the Project's description is gone (Versa AGi's setup does not write them). Header, §0 and §1.5 follow; §1.5 names the `token` auth label. Two pointers to documents that are not in this copy removed (§2.0 table, §2.12). §2.1: PostgreSQL is a prerequisite, not an option (§2.4 already said so). |
| 2026-12-19 | §5.2.54: upgrade to 1.0.56 (no migration, no upgrade step, the seed pack unchanged; the pages for agents hold the rules for calling the API; `AGENTS.md` is for the people and agents who use an install; the helper for Python scripts, `scripts/agents/vba_client.py`). The header and §0 say which sections of the User Manual are written |
| 2026-11-28 | §5.2.26: upgrade to 1.0.29 (migration 0025 stock ledger; Stock Receipts, Stock Counts, Stock list; product units and reorder levels; Holds stock on Locations; line groups). |
| 2026-12-05 | §5.2.49: upgrade to 1.0.51 (no migration; one upgrade step joins every Location to its organization; a Location is used by any number of organizations; Primary address is a tick on the join, one per organization; Organization and Primary address on a Location retired; the footer Location is set up after the steps; Ship to filters by the join) |
| 2026-12-05 | §5.2.50: upgrade to 1.0.52 (no migration, no upgrade step; an Event has its organizations, each with a Role; an Event on a Schedule happens at the Schedule's times, moved by Timing on the join; the times are worked out on request and nothing is stored per time) |
| 2026-12-05 | §5.2.53: upgrade to 1.0.55 (no migration, no upgrade step; an install's changes to a shipped type or field are marked and kept through a release; this upgrade still puts them back once) |
| 2026-12-05 | §5.2.52: upgrade to 1.0.54 (no migration, no upgrade step; the Events, Schedules and Knowledge lists show what each record is joined to; Next time on Events and Schedules; `GET /api/records/next-times`) |
| 2026-12-05 | §5.2.51: upgrade to 1.0.53 (migration `0036` sets the Primary Org flag on an install that never had it, so `npm run db:migrate` must run before the start; one upgrade step ticks every organization for the list its type named; an organization is in any of four lists by its ticks; Organization type retired; three fields no longer refuse an organization for its type and a save ticks the list instead; scripts send the ticks and `list=`) |
| 2026-12-05 | §5.2.48: upgrade to 1.0.50 (no migration; one upgrade step renames the second "equals" on saved Statistics layouts; a list type's Show as column takes effect; the Filter matches linked names and shown dates; Money and Linked from keep currencies apart and a figure lists its records; a bill is left out only once its Stock Receipt is Received; a same-label line at the top of the page; `INVALID_PARENT`; two pre-1.0.43 allowances removed) |
| 2026-12-05 | §5.2.47: upgrade to 1.0.49 (migration 0035: the request log's status; one upgrade step sets the lines group on stored lines; pick list values checked on save; alerts for a stopped Integration and unsent mail; Used by counts lookups; the install address can be checked and all mail links use it; Exchange leftovers retired; form rules scoped by record type) |
| 2026-12-05 | §5.2.46: upgrade to 1.0.48 (no migration, no step; eleven Glossary sections for the functions since 1.0.14) |
| 2026-12-05 | §5.2.45: upgrade to 1.0.47 (no migration; one upgrade step puts six new Transaction fields on saved layouts; payee facts on Organizations; Payment reference, Period, Withhold %, Withheld, Paid out on Transactions; Payment Voucher; Totals on a list; a field taken from a linked record) |
| 2026-12-05 | §5.2.44: upgrade to 1.0.46 (no migration from 1.0.45; one upgrade step puts the two new fields on saved layouts; Money on a project: In, Out, Made, Net; Project on a Production Run; Cost of shipment on a Transaction; a record type names its amount field; `GET /api/records/{id}/money`). §5.2.44 and §5.2.30 say the install must be on 1.0.43 or newer; the opening of §5.2 says a new install takes the newest version directly |
| 2026-12-04 | §5.2.43: upgrade to 1.0.45 (the oldest version to upgrade from is 1.0.43; `npm run db:migrate` refuses an older install and one with an unfinished upgrade step; migration 0034; no upgrade step is left; the Daily backup schedule is set-up of a new install). §5.2 opening: the rule restated for 1.0.43 |
| 2026-12-04 | §5.2.42: upgrade to 1.0.44 (no migration, no step; a label another field of the same list has is refused; pairs from before are marked in Records Editor) |
| 2026-12-04 | §5.2.41: lists sort by what they show; no second column because of a label (1.0.43) |
| 2026-12-03 | §3.7 "When a backup fails" (who is told, the link) and §5.2.41: upgrade to 1.0.43 (no migration, no step) |
| 2026-12-01 | §3.7 "When a backup fails" and §5.2.40: upgrade to 1.0.42 (no migration, no step; a failed backup is mailed to the administrators and shown at the top of every page; the Backup time limit stops a run that hangs; Used by on a record's Related box) |
| 2026-11-30 | §3.7 Backups rewritten and §5.2.39: upgrade to 1.0.41 (no migration; one upgrade step makes and chooses the Schedule "Daily backup"; VBA runs backups itself at 02:00 and on Back up now; a failed run keeps nothing; cron for backups is no longer needed) |
| 2026-11-30 | §5.2.38: upgrade to 1.0.40 (migrations 0032 and 0033; two upgrade steps: Exchange rows reduced to one per item and operation with the rows between deleted for good, and the old action value cleaned up; uploaded files no record names are deleted 30 days after the upgrade, not at it). §3.2 rewritten: the server log file, the request log and the mail log, each with its limit. §3.7: a backup run deletes older backups down to Backups kept; `--keep`, `VBA_BACKUPS_DIR`. |
| 2026-11-30 | §5.2.37: upgrade to 1.0.39 (migration 0030 drops the departments table and a user's department column, after `db:migrate` saves what they held; one upgrade step takes fifteen removed fields out of records and users, values saved to a file; eight open addresses nothing called are removed; the Users API refuses the removed names; a save no longer slows with every statistic its type feeds; migration 0031 indexes the Integrations' waiting queue rows; the public pages show the Primary Org's profile). |
| 2026-11-30 | §5.2.36: upgrade to 1.0.38 (no migration; three upgrade steps: five Element fields removed with their values saved to a file, canvas Rows and Cells stop storing a copy of their Element, Elements without a record type get it; an Element that is not Active stops painting; a driver's Record type is locked and Shape retired). |
| 2026-11-30 | §5.2.35: upgrade to 1.0.37 (the oldest version to upgrade from is 1.0.17 and `npm run db:migrate` refuses an older install; migration 0029 drops `projects`, `products`, `parties`; three upgrade steps rewrite old names and saved layouts once; old record type names are no longer accepted). §5.2 says the oldest version. |
| 2026-11-29 | §5.2.34: upgrade to 1.0.36 (migration 0028 drops four unused tables; the first clean-up takes removed fields out of records after saving their values to `.data/removed`; upgrade steps run once from one list; Records Editor → Retired) |
| 2026-11-29 | §5.2.33: upgrade to 1.0.35 (migration 0027; the Related box and the kinds of link; an integration on a Schedule runs at the Schedule's times; a Schedule's Integration and Location fields carried over to bridges once and retired). |
| 2026-11-29 | §5.2.32: upgrade to 1.0.34 (no migration; Print Templates tab leaves Custom Records, Records Editor lists every template; pick list values that come with VBA take a label and can be hidden, and are no longer deleted). |
| 2026-11-28 | §5.2.31: upgrade to 1.0.33 (no migration; Units Shipped counts the stock unit, one-time move of shipment statistics; rules follow a renamed pick list value; dark panel behind the home slides on light themes). |
| 2026-11-28 | §5.2.29: upgrade to 1.0.32 (no migration; pick list editing and rename, units on invoice and shipment lines, declared buttons, second statistics filter, money on printed formulas). §5.2.30: several versions in one upgrade. |
| 2026-11-28 | §5.2.28: upgrade to 1.0.31 (no migration; Production Runs, Bill of Materials, two print templates, Quote hidden, alphabetical pick lists). |
| 2026-11-28 | §5.2.27: upgrade to 1.0.30 (migration 0026; shipments take stock out, older shipped shipments listed never to post; Stock Moves; Information only invoice lines; LINE_ON_SHIPMENT; Issuer on printed documents; Custom Record types hold records). |
| 2026-11-27 | §5.2.25: upgrade to 1.0.28 (template maker in Records Editor; Required fields checked on every save, REQUIRED_FIELD). |
| 2026-11-27 | §5.2.24: upgrade to 1.0.27 (`npm ci` for pdfkit; print templates and the shipped Invoice, Estimate, Quote and Packing Slip; Print menu; server PDF). |
| 2026-11-27 | §5.2.23: upgrade to 1.0.26 (migration 0024, the number counter; Shipments under Production, Create shipment from an invoice, ready Units Shipped feed, Number automatically, a new record's Status takes its default). |
| 2026-11-27 | §5.2.22: upgrade to 1.0.25 (lookup filters on another field of the record; saves hold only records a filtered lookup offers; fed statistics dated and filtered by the record's fields). |
| 2026-11-27 | §5.2.21: upgrade to 1.0.24 (saves with fields the type does not have, or fields beside `data`, are refused with the reason; screens and stored data unchanged). |
| 2026-11-26 | §5.2.20: upgrade to 1.0.23 (Documents & Photos on every business record type and on organizations; saved layouts gain a Documents section; uploads over 1 MB need `client_max_body_size`). |
| 2026-11-25 | §5.2.19: upgrade to 1.0.22 (values sent as lists stored and read as text; Resend all for integrations that failed; check filters saved through the add-lines call). |
| 2026-11-25 | §5.2.18: upgrade to 1.0.21 (install time zone written once; statistics take it; check it on hosts whose zone is not the business's; Resend all for integrations). |
| 2026-11-25 | §5.2.17: the first start also brings the Versa pages to the website of 2026-11-25 (log lines). |
| 2026-11-24 | §2.11 public access (nginx and Caddy templates), §2.12 integrations and tokens (and Credentials for scripts: the Users list), §5.2.17 upgrade to 1.0.20 (HTTP Basic removed; migrations 0021–0023; old integrations moved; one process per database). §2.10: credentials encrypted since 1.0.18. |
| 2026-11-24 | §5.2.15: the data key is a "Before the first start" step with commands; §5.2 skipping rule: do those steps before the first start; §5.2.16 points to it; §3.7 backups leave `VBA_DATA_KEY` out of `env.local`. |
| 2026-11-24 | §5.2.16: upgrade to 1.0.19 (Versa pages as seven canvases; start-up adds new pack pages and canvases once and updates untouched canvas settings; log lines explained). |
| 2026-11-24 | §5.2.15: upgrade to 1.0.18, security fix (credential secrets encrypted at rest with `.data/data-key` or `VBA_DATA_KEY`, never returned by the API). §3.7: the key is not in backups; keep a copy apart. |
| 2026-11-23 | §5.2.14: upgrade to 1.0.17, security fix (signed sessions; everyone signs in again; `.data/session-secret` or `VBA_SESSION_SECRET`; `src/proxy.ts` replaces `src/middleware.ts`). |
| 2026-11-20 | §5.2.13: upgrade to 1.0.16 (Demo canvas guided tour, Transaction / Asset / Organization board drivers, Element filter, row headings, phone fixes; no build-time writes). Seed pack `1.0.16-r1` (Vehicle Mileage Logs under Custom Records). |
| 2026-11-19 | §5.2.12: upgrade to 1.0.15 (job costing on Transactions, Formula fields, Clone / Convert, Linked from). Seed pack `1.0.15-r1`. |
| 2026-11-19 | §3.7: `npm run backup`, uploads folder (`VBA_UPLOADS_DIR`), attachment limit. §5.2.11: upgrade to 1.0.14 (Attachments, Summary fields, Vehicle Mileage Log, statistics fed from records). Seed pack `1.0.14-r1`. |
| 2026-11-15 | §5.2.10: upgrade to 1.0.13. Statistics Table Add row + row delete; Enhanced UI shows every period. No migration, seed pack stays `1.0.12-r1`. |
| 2026-11-15 | §5.2: every upgrade runs `npm run db:migrate`; skipped versions are applied oldest first. §5.2.9: upgrade to 1.0.12. Statistics Period target, values edited in place (Table / Enhanced UI). No new migration. Catalog seed pack `1.0.12-r1`. |
| 2026-11-14 | §5.2.8: upgrade to 1.0.11. Spatial Twin bug fix on Custom Records → Statistics. No new migration. Catalog seed pack stays `1.0.10-r1`. |
| 2026-10-21 | §5.2.7: upgrade to 1.0.10. Hats record type. No new migration. Catalog seed pack `1.0.10-r1`. |
| 2026-10-14 | §5.2.6: upgrade to 1.0.9. Project task lines. Migration `0020`. Catalog seed pack `1.0.9-r1`. |
| 2026-10-04 | §4: the public GitHub checkout is pull-only. Agents do not commit product changes and do not `git push`. |
| 2026-10-02 | §5.2.5: upgrade an already-customized install to 1.0.8. Phone menu bug fix. No new migration. |
| 2026-10-02 | §5.2.4: upgrade an already-customized install to 1.0.7. No new migration. Catalog seed pack stays `1.0.6-r3`. |
| 2026-09-29 | §5.2.3: upgrade an already-customized install to 1.0.6. Catalog seed pack `1.0.6-r3` replaces free-text Status fields with picklists and adds Location Phone and Email. |
| 2026-09-28 | §5.2.2: upgrade an already-customized install to 1.0.5. `db:migrate` adds `auth_token`. |
| 2026-09-26 | §5.2.1: upgrade an already-customized install to 1.0.4. Keep `.data/site-settings.json` until the first boot copies it. §3.7 backup row matches. New-host list stays §2.8. |
| 2026-08-18 | Task #240 opened — Stephen required setup/maintenance/upgrades/ops manual |
| 2026-08-19 | Initial filled outline: setup, maintenance, gates, seed-only upgrade posture, host port map, troubleshooting; aligned to locked D1–D6 |
| 2026-09-03 | Outline merged onto this working tree for Stephen's review. Horizon 3 now also includes a Mission Control skill (not authored yet). No TBD runbooks invented. |
| 2026-09-05 | Stephen authorized remaining overlay (D3/D5), Insert/Delete Sample Data, and authoring the Mission Control skill. Durable-catalog sequencing gate is closed. |
| 2026-09-06 | Expanded TBD sections to shipped reality: §2.7 prod-mode note, §3.5 restart recipe, §3.7 backups, §5.4 D5 landed, §6.1 today column, §6.3 durable-catalog ops runbook; §8 gaps updated. `business_admin` skill drafted. |
| 2026-09-07 | §2.0 agent install via skill `business_admin` (setup-enable Project + public GitHub URL + four instructions). §2.2 HTTPS clone. §2.9 HTTP API catalog (0.7.141, Settings → API). Skill marked ready. |
| 2026-09-07 | 0.7.142: product name **Versa - Business Admin** (VBA); §1.5 Admin vs member; no pre-launch aliases; install accounts = Administrator + COA; extra users = sample data. README links this manual + skill. |
| 2026-09-07 | 0.7.143: product name **Versa - Business Admin** (VBA). Skill id `business_admin` (not `mission_control`, to avoid agitop / Versa AGi - Mission Control). Manual/shape/hub files renamed off mission-control. Sample tag `ba_sample:`. |
| 2026-09-07 | 0.7.144: shipped project directory is **`Versa-BusinessAdmin`**. Clone into that folder name. GitHub repo remains `versa-agi-mission`. |
| 2026-09-07 | Official public production repo is **`versa-business-admin`**. Skill `business_admin` is COA-only; Orient (already installed?) first. One PU per system. |
| 2026-09-07 | This host's instance is **development** (build / test / deploy). Production will be remote. Leftover overlay `brand_name` and changelog "Admin System"/"VAS" strings set to **Versa - Business Admin**. |
| 2026-09-07 | 0.7.145: Demo-mode login alert + install-account hint box (passwords may have been changed). `scripts/migrate_agi_org.mjs` dry-run/apply. |
| 2026-09-07 | 0.7.147: `migrate_agi_org` writes all AGi Org entities VBA can hold. Catalog seed pack 0.7.147 (treasury header+lines, Wave statuses). Credential secrets still not copied. |
| 2026-09-08 | 0.7.149: extra own Wave businesses migrate as Orgs (`internal`), not Collaboration Branch. One Primary (`is_primary`); additional Orgs allowed. Skill `business_admin` is host-generic (setup seeds `Versa-BusinessAdmin`; COA does not `project add`). `--disable-host-org` refused unless the PU asks. |
| 2026-09-08 | 0.7.150: Postgres is the shipped data source (`.env.local` `DATABASE_URL`). Fixture is opt-in. Credential Configuration has Show/Hide. Local provision script for PostgreSQL 16. |
| 2026-09-13 | Production is AWS Lightsail (app + Postgres). Firebase Hosting is retired. |
| 2026-09-16 | Public-safe manuals: product docs only; D1–D6 stay in §5; API catalog is `GET /api`. |
| 2026-09-16 | Enhance/deploy rules live in `WORKING_WITH_VBA.md` (was stale-UI note + UI patterns). |

---

*End of manual (living). Prefer amending this file over creating parallel ops guides.*
