/**
 * Uploaded files no record names (1.0.40, state_data_retention.md §3).
 *
 * An uploaded file or picture is stored once, under its own id, and records name it. A clone
 * names the same file as its source, so a file cannot be deleted just because one record let go
 * of it; before 1.0.40 that meant nothing ever deleted one (a record deleted, a file taken off a
 * form, an upload never saved: the file stayed). Now the retention sweep deletes a file when
 *   - its id is written nowhere in the database (any column of any table that can hold one; the
 *     Exchange log does not count, it holds copies, not records), and
 *   - it is older than the "Files no record uses" limit, so a file just uploaded and not yet
 *     saved on its record, or just let go by mistake, has that long.
 * A file from before this install began to check (`retention_since`: the first start of 1.0.40)
 * is counted from that moment, not from its own date: what years of use left behind is not
 * deleted minutes after an upgrade, it gets the limit like any other file.
 * If the database cannot be asked, nothing is deleted.
 */
import { existsSync, readdirSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";
import { uploadsDir } from "@/lib/records/uploads-dir";
import { textArray } from "@/lib/db/text-array";

const FILE_ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./i;
const KINDS = ["record-files", "record-images"] as const;
/** Tables that cannot name an uploaded file: numbers, logs and links only. */
const NEVER_HOLD = new Set(["auth_token", "mail_log", "record_number_counter", "record_relations", "request_log", "stat_line", "stock_cost", "stock_level", "stock_movement", "stock_posting_skip"]);
const ASK_AT_ONCE = 2000;

export type StoredUpload = { id: string; kind: (typeof KINDS)[number]; paths: string[]; bytes: number; newest: number };

/** Every uploaded file on disk, one entry per id (an attachment is a .bin and its .json). */
export function storedUploads(): StoredUpload[] {
  const byId = new Map<string, StoredUpload>();
  for (const kind of KINDS) {
    const dir = uploadsDir(kind);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const match = FILE_ID.exec(name);
      if (!match) continue;
      const file = path.join(dir, name);
      const stat = statSync(file);
      if (!stat.isFile()) continue;
      const key = `${kind}:${match[1].toLowerCase()}`;
      const entry = byId.get(key) ?? { id: match[1].toLowerCase(), kind, paths: [], bytes: 0, newest: 0 };
      entry.paths.push(file);
      entry.bytes += stat.size;
      entry.newest = Math.max(entry.newest, stat.mtimeMs);
      byId.set(key, entry);
    }
  }
  return [...byId.values()];
}

/** Old enough to go: `days` have passed since the file's newest part was written, or since the install began to check, whichever is later. */
export function oldEnough(upload: Pick<StoredUpload, "newest">, days: number, now: number, since: number): boolean {
  return now - Math.max(upload.newest, since) >= days * 24 * 60 * 60 * 1000;
}

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? (r as Row[]) : (((r as { rows?: Row[] })?.rows ?? []) as Row[]));

/** Which of these ids are written somewhere in the database. Throws when it cannot be asked. */
async function namedIds(ids: string[]): Promise<Set<string>> {
  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/lib/db/client");
  const db = getDb();
  const tables = rowsOf(await db.execute(sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`))
    .map((r) => String(r.table_name))
    .filter((name) => /^[a-z_][a-z0-9_]*$/.test(name) && !NEVER_HOLD.has(name));
  const named = new Set<string>();
  for (let i = 0; i < ids.length; i += ASK_AT_ONCE) {
    const batch = ids.slice(i, i + ASK_AT_ONCE);
    for (const table of tables) {
      // The whole row as text, so a file named in any column counts. Exchange rows hold copies of
      // items that were sent or received, not records.
      const notExchange = table === "record" ? sql`AND t.record_type_id NOT IN (SELECT id FROM record_type WHERE api_name = 'vendor_exchange')` : sql``;
      const found = rowsOf(
        await db.execute(sql`
          SELECT DISTINCT lower(m[1]) AS id
          FROM ${sql.identifier(table)} t
          CROSS JOIN LATERAL regexp_matches(t::text, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', 'g') AS m
          WHERE lower(m[1]) = ANY(${textArray(batch)}::text[])
          ${notExchange}`),
      );
      for (const row of found) named.add(String(row.id));
    }
  }
  return named;
}

/** Stored uploads whose id no record names (whatever their age). */
export async function unusedUploads(): Promise<StoredUpload[]> {
  const stored = storedUploads();
  if (!stored.length) return [];
  const named = await namedIds([...new Set(stored.map((u) => u.id))]);
  return stored.filter((u) => !named.has(u.id));
}

/** Delete the unused uploads older than `days`. `since`: when the install began to check (ms). */
export async function removeUnusedUploads(days: number, since: number): Promise<{ files: number; bytes: number }> {
  const now = Date.now();
  // Asked only when something is old enough to go: most sweeps read the folder and stop here.
  if (!storedUploads().some((u) => oldEnough(u, days, now, since))) return { files: 0, bytes: 0 };
  let files = 0;
  let bytes = 0;
  for (const upload of await unusedUploads()) {
    if (!oldEnough(upload, days, now, since)) continue;
    for (const file of upload.paths) unlinkSync(file);
    files += 1;
    bytes += upload.bytes;
  }
  return { files, bytes };
}
