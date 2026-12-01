/**
 * The request log (1.0.40, state_data_retention.md §5): one row per call to an /api address,
 * so an admin can see when the API was called, by whom and from where. The proxy notes each
 * call in memory (request-buffer.ts); this writes the notes every few seconds, in one statement.
 * A row has the address without its query and no request or answer body. The answer's status is
 * not known where the call is noted, so it is not logged. Rows older than the Request log limit
 * (Settings → Data retention) are deleted by the retention sweep.
 */
import { desc, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { requestLog } from "@/lib/db/schema";
import { takeRequestNotes } from "@/lib/logs/request-buffer";

export type RequestLogRow = { id: number; created_at: string; method: string; path: string; caller_kind: string; caller_id: string; address: string };

const KEY = "__vbaRequestLogTimer__";
const FLUSH_MS = 5_000;
const WRITE_AT_ONCE = 1000;

/** Write what the proxy noted. Never throws. */
export async function flushRequestLog(): Promise<number> {
  const notes = takeRequestNotes();
  if (!notes.length || !isPostgresDataSource()) return 0;
  try {
    const db = getDb();
    for (let i = 0; i < notes.length; i += WRITE_AT_ONCE) {
      await db.insert(requestLog).values(
        notes.slice(i, i + WRITE_AT_ONCE).map((n) => ({
          createdAt: new Date(n.at),
          method: n.method,
          path: n.path,
          callerKind: n.caller_kind,
          callerId: n.caller_id,
          address: n.address,
        })),
      );
    }
    return notes.length;
  } catch (err) {
    console.warn(`Request log: ${notes.length} call(s) could not be written (after an upgrade: npm run db:migrate):`, (err as Error)?.message ?? err);
    return 0;
  }
}

export function startRequestLog(): void {
  const g = globalThis as Record<string, unknown>;
  if (g[KEY]) return;
  const timer = setInterval(() => void flushRequestLog(), FLUSH_MS);
  timer.unref?.();
  g[KEY] = timer;
}

/** Newest first. `before`: rows with a lower id (the last row of the page before). */
export async function listRequestLog(limit: number, before?: number): Promise<RequestLogRow[]> {
  const db = getDb();
  const query = db.select().from(requestLog);
  const rows = await (before ? query.where(lt(requestLog.id, before)) : query).orderBy(desc(requestLog.id)).limit(limit);
  return rows.map((r) => ({
    id: r.id,
    created_at: r.createdAt.toISOString(),
    method: r.method,
    path: r.path,
    caller_kind: r.callerKind,
    caller_id: r.callerId,
    address: r.address,
  }));
}

/** Delete rows older than `days`; how many went. */
export async function trimRequestLog(days: number): Promise<number> {
  const gone = await getDb().delete(requestLog).where(sql`${requestLog.createdAt} < now() - make_interval(days => ${days})`).returning({ id: requestLog.id });
  return gone.length;
}
