# Operations an agent may do

The full steps are in the [Ops Manual](../ops/BUSINESS_ADMIN_OPS_MANUAL.md). This page is the short list, with the section to read for each.

On a Versa AGi machine the running install belongs to the agent that started it, usually COA. Whose folder and process it is, and who restarts it, is in Versa AGi's skill `business_admin_operate`. Another agent's copy of this repo is not the install.

## Health

- `curl -sS localhost:<port>/api/health`, in its own call. It reports the version and whether the database answers.
- `GET /api/alerts` says what is wrong now that an administrator should know (1.0.42): the last backup failed, the backup schedule will run nothing, an Integration stopped, mail was not sent. Do not build your own check for these.

## Backup

Back up before any bulk change and before every upgrade. Ops Manual §3.7.

- **By hand:** `npm run backup` in the VBA folder. It writes the database, the settings and the uploads folder (`--no-uploads` to skip uploads).
- **Uploads are files on disk, not in Postgres** (pictures, attachments; the folder is `.data` unless `VBA_UPLOADS_DIR` names another). A database dump alone misses them.
- **A run that succeeds deletes the backup before it** (1.0.40; Backups kept is 1 on a new install). When you need the older one too, copy it somewhere else first, or run with `--keep 2`.
- **VBA makes a backup itself every night** (1.0.41): the Schedule chosen in Settings → Data retention, "Daily backup" at 02:00 on a new install. So a backup you make is replaced the next night unless you copy it.
- **Over the API:** `POST /api/settings/backup` starts one (202; 409 while one runs). `GET /api/settings/backup` says whether it is still running and how the last one ended (`last.ok`, `last.name`, `last.message`).
- **A failed run keeps nothing and deletes nothing.** A run past the Backup time limit (`backup_minutes`, 120 until changed) is stopped and counts as failed (1.0.42).
- **Who is mailed about a failed backup is a setting** (1.0.43): `backup_tell` on `PUT /api/settings/retention` (the administrators, other addresses, both or nobody). The mail links to the screen when `install_address` is set (`PUT /api/settings/system`).
- **The data key is not in a backup**, on purpose. The Primary User keeps a copy of it apart from the server and its backups (Ops Manual §3.7).

## Logs

- The server's own text log is `.data/logs/server.log` (1.0.40).
- The API calls are in the request log and sent mail in the mail log: Settings → Data retention, or `GET /api/logs/requests` and `GET /api/logs/mail` (admin).
- A request log row says how the call was answered (`status`, 1.0.49).
- Ops Manual §3.2.

## Restart

- Find the exact process id with `ss -tlnp` and stop that one. Never `pkill -f`.
- Build again when the running process must show a change, then start it.
- Check health in a separate call. The first page may be slow: do not start a second process because a call timed out.
- The commands: Ops Manual §3.5.

## Upgrade

1. Read the installed version: `/api/health`.
2. **An install must be on 1.0.43 or newer to take the newest release** (since 1.0.45). The opening of Ops Manual §5.2 names the version if it has moved up.
3. An older install first upgrades to 1.0.43 and is started once, until Settings → Records Editor → Retired → "Upgrade steps" says Done on every row. Then it upgrades to the newest. Ops Manual §5.2.43.
4. Back up.
5. From 1.0.43 or newer, go straight to the newest version in one upgrade. Do not deploy the versions in between.
6. **Every upgrade runs `npm run db:migrate`**, also when a version adds no migration. It refuses an install that is too old and changes nothing: do not work around the refusal.
7. Before the first start, do the "Before the first start" step of every skipped version. From 1.0.43 on there is none. On the way to 1.0.43, an install on 1.0.17 or older sets the data key first (Ops Manual §5.2.15).
8. Build, restart, check health.
9. Read the §5.2.x notes of every skipped version, oldest first.

**A new install is not an upgrade.** It takes the newest version directly (Ops Manual §2.2 to §2.6), with no earlier version installed first.

## Never

- `pkill -f`.
- Editing `.data/*.json` by hand.
- Deleting system fields.
- Committing or pushing in the VBA checkout.
- Writing to records with an External ID, except through their integration.
- Changing a version or a dependency without the Primary User asking.
