/**
 * Where an install keeps what is not in the database (1.0.40, state_data_retention.md §2).
 * Settings → Data retention shows these paths. No database access.
 */
import path from "node:path";

/** The install's own folder for settings mirrors, removed-value files and logs. */
export function dataDir(): string {
  return path.join(process.cwd(), ".data");
}

export function serverLogDir(): string {
  return path.join(dataDir(), "logs");
}

/** What a release's clean-up step wrote before taking removed values out of records (state_upgradability.md §11.3). */
export function removedDir(): string {
  return path.join(dataDir(), "removed");
}

/**
 * Where `npm run backup` writes when no `--out` is given: VBA_BACKUPS_DIR, else `backups` in the
 * app folder. scripts/backup.mjs reads the same variable.
 */
export function backupsDir(): string {
  const configured = process.env.VBA_BACKUPS_DIR?.trim();
  return configured ? path.resolve(configured) : path.join(process.cwd(), "backups");
}
