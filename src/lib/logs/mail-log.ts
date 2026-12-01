/**
 * The mail log (1.0.40, state_data_retention.md §4): one row per message VBA sent or failed to
 * send, written by mail/system-mail.ts. To whom, the subject and the result; never the message
 * text, because a reset or confirmation message carries a sign-in link. Rows older than the Mail
 * log limit (Settings → Data retention) are deleted by the retention sweep.
 */
import { desc, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { mailLog } from "@/lib/db/schema";

export type MailLogRow = { id: string; created_at: string; recipient: string; subject: string; status: "sent" | "failed"; error: string };

const ERROR_MAX = 500;

/** Never throws: a log that cannot be written must not stop the message or the request. */
export async function logMail(entry: { to: string; subject: string; error?: string }): Promise<void> {
  if (!isPostgresDataSource()) return;
  try {
    await getDb().insert(mailLog).values({
      recipient: entry.to,
      subject: entry.subject,
      status: entry.error === undefined ? "sent" : "failed",
      error: (entry.error ?? "").slice(0, ERROR_MAX),
    });
  } catch (err) {
    console.warn("Mail log: the row could not be written (after an upgrade: npm run db:migrate):", (err as Error)?.message ?? err);
  }
}

/** Newest first. `before`: rows older than this time (the last row of the page before). */
export async function listMailLog(limit: number, before?: Date): Promise<MailLogRow[]> {
  const db = getDb();
  const query = db.select().from(mailLog);
  const rows = await (before ? query.where(lt(mailLog.createdAt, before)) : query).orderBy(desc(mailLog.createdAt), desc(mailLog.id)).limit(limit);
  return rows.map((r) => ({
    id: r.id,
    created_at: r.createdAt.toISOString(),
    recipient: r.recipient,
    subject: r.subject,
    status: r.status === "sent" ? "sent" : "failed",
    error: r.error,
  }));
}

/** Delete rows older than `days`; how many went. */
export async function trimMailLog(days: number): Promise<number> {
  const gone = await getDb().delete(mailLog).where(sql`${mailLog.createdAt} < now() - make_interval(days => ${days})`).returning({ id: mailLog.id });
  return gone.length;
}
