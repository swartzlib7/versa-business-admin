/**
 * Data retention settings (1.0.40, state_data_retention.md). Nothing an install keeps may grow
 * without a limit: each thing that accumulates has its limit here, set in Settings → Data
 * retention, and each limit is read where the work is done (it takes effect, no cap in code).
 * Pure: no disk or database access.
 */

export type DataRetentionSettings = {
  /** A backup VBA runs (by the schedule or Back up now) is stopped when it has not finished after this many minutes (1.0.42). */
  backup_minutes: number;
  /** `npm run backup` keeps this many backups in the backup folder; older ones are deleted after a run that succeeded. */
  backups_kept: number;
  /** An uploaded file or picture no record names is deleted once it is this many days old. */
  unused_files_days: number;
  /** The server's text log is kept to this size (megabytes, the current file and the one before it together). */
  server_log_mb: number;
  /** A sign-in link (password reset, email confirmation) is deleted this many days after it was used or ran out. */
  signin_links_days: number;
  /** A mail log row is deleted after this many days. */
  mail_log_days: number;
  /** A request log row is deleted after this many days. */
  request_log_days: number;
};

export type RetentionKey = keyof DataRetentionSettings;

/** The limits a new install starts with, and what each may be set to. */
export const RETENTION_LIMITS: Record<RetentionKey, { label: string; unit: string; initial: number; min: number; max: number }> = {
  backup_minutes: { label: "Backup time limit", unit: "minutes", initial: 120, min: 1, max: 10_080 },
  backups_kept: { label: "Backups kept", unit: "backups", initial: 1, min: 1, max: 100 },
  unused_files_days: { label: "Files no record uses", unit: "days", initial: 30, min: 1, max: 3650 },
  mail_log_days: { label: "Mail log", unit: "days", initial: 90, min: 1, max: 3650 },
  request_log_days: { label: "Request log", unit: "days", initial: 30, min: 1, max: 3650 },
  server_log_mb: { label: "Server log", unit: "MB", initial: 10, min: 1, max: 10_000 },
  signin_links_days: { label: "Used sign-in links", unit: "days", initial: 30, min: 1, max: 3650 },
};

export const RETENTION_KEYS = Object.keys(RETENTION_LIMITS) as RetentionKey[];

export const INITIAL_DATA_RETENTION: DataRetentionSettings = Object.fromEntries(
  RETENTION_KEYS.map((key) => [key, RETENTION_LIMITS[key].initial]),
) as DataRetentionSettings;

/** A whole number inside the limit's range, or null. */
function whole(key: RetentionKey, raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  const { min, max } = RETENTION_LIMITS[key];
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** What is stored, with the starting value for anything missing or not a valid number. */
export function normalizeDataRetention(raw: unknown): DataRetentionSettings {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...INITIAL_DATA_RETENTION };
  for (const key of RETENTION_KEYS) out[key] = whole(key, row[key]) ?? out[key];
  return out;
}

/** Why a change cannot be saved, or null. Only the keys given are checked. */
export function dataRetentionProblem(input: unknown): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return "data_retention must be an object.";
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const limit = RETENTION_LIMITS[key as RetentionKey];
    if (!limit) return `Data retention has no setting "${key}". The settings are: ${RETENTION_KEYS.join(", ")}.`;
    if (whole(key as RetentionKey, value) === null) {
      return `${limit.label}: give a whole number of ${limit.unit} from ${limit.min} to ${limit.max}.`;
    }
  }
  return null;
}
