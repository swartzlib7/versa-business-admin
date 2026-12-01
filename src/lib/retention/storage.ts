/**
 * What an install holds and where (1.0.40, state_data_retention.md §2): the figures Settings →
 * Data retention shows. Read when the screen asks; nothing here changes anything.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { backupsDir, removedDir, serverLogDir } from "@/lib/retention/paths";
import { uploadsDir } from "@/lib/records/uploads-dir";

export type FolderSize = { path: string; files: number; bytes: number };
export type BackupEntry = { name: string; created_at: string; bytes: number };
export type TableSize = { name: string; rows: number; bytes: number };
export type RecordTypeSize = { api_name: string; label: string; records: number; bytes: number };

export type StorageReport = {
  database: { name: string; bytes: number; tables: TableSize[]; record_types: RecordTypeSize[] };
  /** `since`: when this install began to check which uploads no record uses (a file older than that is counted from then). */
  uploads: { files: FolderSize; images: FolderSize; unused: { files: number; bytes: number } | null; since: string };
  backups: FolderSize & { list: BackupEntry[] };
  server_log: FolderSize;
  removed: FolderSize;
};

/** Files and bytes under a folder, sub-folders included. A folder that is not there holds nothing. */
export function folderSize(dir: string): FolderSize {
  const out: FolderSize = { path: dir, files: 0, bytes: 0 };
  const walk = (at: string) => {
    for (const name of readdirSync(at)) {
      const full = path.join(at, name);
      const stat = statSync(full);
      if (stat.isDirectory()) walk(full);
      else {
        out.files += 1;
        out.bytes += stat.size;
      }
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

/** A folder `npm run backup` wrote: vba-<date>-<time> with its manifest. */
export const BACKUP_NAME = /^vba-\d{4}-\d{2}-\d{2}-\d{4,6}$/;

/** The backups in the backup folder, newest first. */
export function listBackups(dir = backupsDir()): BackupEntry[] {
  if (!existsSync(dir)) return [];
  const out: BackupEntry[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (!BACKUP_NAME.test(name) || !statSync(full).isDirectory()) continue;
    let created = statSync(full).mtime.toISOString();
    try {
      const manifest = JSON.parse(readFileSync(path.join(full, "manifest.json"), "utf8")) as { created_at?: string };
      if (manifest.created_at) created = manifest.created_at;
    } catch {
      // A run that stopped before its manifest was written: the folder's own time stands.
    }
    out.push({ name, created_at: created, bytes: folderSize(full).bytes });
  }
  return out.sort((a, b) => b.name.localeCompare(a.name));
}

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? (r as Row[]) : (((r as { rows?: Row[] })?.rows ?? []) as Row[]));

async function databaseSizes(): Promise<StorageReport["database"]> {
  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/lib/db/client");
  const { getRecordType } = await import("@/lib/fixtures/record-types");
  const db = getDb();
  const whole = rowsOf(await db.execute(sql`SELECT current_database() AS name, pg_database_size(current_database()) AS bytes`))[0] ?? {};
  const names = rowsOf(
    await db.execute(sql`
      SELECT c.relname AS name, pg_total_relation_size(c.oid) AS bytes
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'`),
  );
  const tables: TableSize[] = [];
  for (const row of names) {
    const name = String(row.name);
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) continue;
    const count = rowsOf(await db.execute(sql`SELECT count(*) AS n FROM ${sql.identifier(name)}`))[0];
    tables.push({ name, rows: Number(count?.n ?? 0), bytes: Number(row.bytes ?? 0) });
  }
  tables.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
  // A record type's size: its records' stored fields and their lines' (not the indexes).
  const types = rowsOf(
    await db.execute(sql`
      SELECT t.api_name, count(*) AS records,
             COALESCE(sum(pg_column_size(r.header)), 0)
               + COALESCE((SELECT sum(pg_column_size(l.data)) FROM record_line l JOIN record r2 ON r2.id = l.record_id WHERE r2.record_type_id = t.id), 0) AS bytes
      FROM record r JOIN record_type t ON t.id = r.record_type_id
      GROUP BY t.id, t.api_name`),
  );
  const record_types: RecordTypeSize[] = types
    .map((row) => ({
      api_name: String(row.api_name),
      label: getRecordType(String(row.api_name))?.label ?? String(row.api_name),
      records: Number(row.records ?? 0),
      bytes: Number(row.bytes ?? 0),
    }))
    .sort((a, b) => b.bytes - a.bytes || a.label.localeCompare(b.label));
  return { name: String(whole.name ?? ""), bytes: Number(whole.bytes ?? 0), tables, record_types };
}

export async function storageReport(): Promise<StorageReport> {
  const { unusedUploads } = await import("@/lib/retention/unused-files");
  const { retentionSince } = await import("@/lib/retention/sweep");
  const backups = backupsDir();
  let unused: StorageReport["uploads"]["unused"] = null;
  try {
    const list = await unusedUploads();
    unused = { files: list.length, bytes: list.reduce((sum, u) => sum + u.bytes, 0) };
  } catch (err) {
    console.warn("Data retention: could not tell which uploaded files no record uses:", (err as Error)?.message ?? err);
  }
  return {
    database: await databaseSizes(),
    uploads: { files: folderSize(uploadsDir("record-files")), images: folderSize(uploadsDir("record-images")), unused, since: new Date(await retentionSince()).toISOString() },
    backups: { ...folderSize(backups), list: listBackups(backups) },
    server_log: folderSize(serverLogDir()),
    removed: folderSize(removedDir()),
  };
}
