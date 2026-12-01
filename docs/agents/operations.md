# Operations an agent may do

- **Health:** `curl -sS localhost:<port>/api/health` (in its own call). It reports the version.
- **Backup** before any bulk change: `npm run backup` in the VBA folder (database, settings, uploads; `--no-uploads` to skip uploads). Ops Manual §3.7. **Since 1.0.40 a run that succeeds deletes the backup before it** (Backups kept, 1 on a new install): when you need the older one too, copy it somewhere else first, or run with `--keep 2`.
- **Logs** (1.0.40): the server's own text log is `.data/logs/server.log`; the API calls are in the request log and sent mail in the mail log (Settings → Data retention, or `GET /api/logs/requests`, `GET /api/logs/mail`, admin). Ops Manual §3.2.
- **Never:** `pkill -f`, editing `.data/*.json` by hand, deleting system fields, committing or pushing in the VBA checkout, writing to records with an External ID except through their integration.
- Restarts and upgrades follow the Ops Manual (§3.5, §5.2) and the host skill `business_admin_operate`.
