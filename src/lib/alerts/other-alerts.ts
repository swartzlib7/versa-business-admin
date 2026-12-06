/**
 * Two more things the app tells every administrator at the top of each page (1.0.49, OI-54;
 * alerts/admin-alerts.ts): an Integration that has stopped, and mail that did not go. Like the
 * backup line, each is worked out when asked from what the install holds, and goes when its cause
 * does.
 *
 * - An Integration stops (Status Error) after five failed calls in a row, or when the partner
 *   refuses its token. Nothing runs it again until someone sets it back to Active, and until now
 *   that was said only on the Integration itself.
 * - Mail: the last message VBA tried to send did not go. The line counts the messages that failed
 *   since the last one that went. It goes when a message is sent, or when those rows leave the
 *   Mail log (Settings → Data retention → Mail log, a limit the install sets).
 */
import type { AdminAlert } from "@/lib/alerts/admin-alerts";

const short = (text: string, max: number) => {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

export type StoppedIntegration = { name: string; last_error: string };

/** The line for the Integrations that have stopped; none when there is none. */
export function integrationAlert(stopped: StoppedIntegration[]): AdminAlert[] {
  if (!stopped.length) return [];
  const names = [...stopped].sort((a, b) => a.name.localeCompare(b.name));
  const text =
    names.length === 1
      ? `The integration "${names[0].name}" has stopped (Status Error)${names[0].last_error ? `: ${short(names[0].last_error, 200)}` : "."}${names[0].last_error && !/[.!?…]$/.test(short(names[0].last_error, 200)) ? "." : ""} It does not run again until its Status is set back to Active.`
      : `${names.length} integrations have stopped (Status Error): ${names.slice(0, 5).map((i) => `"${i.name}"`).join(", ")}${names.length > 5 ? ` and ${names.length - 5} more` : ""}. None runs again until its Status is set back to Active; each says why under Last error.`;
  return [{ key: "integration-stopped", text, href: "/collaboration", link: "Open Collaboration → Vendor → Integrations" }];
}

export type MailRow = { created_at: string; recipient: string; status: "sent" | "failed"; error: string };

/**
 * The line for mail that did not go. `rows`: the newest rows of the mail log, newest first.
 * `when` writes a time for people. `read`: how many rows were asked for (when every one of them
 * failed there may be more).
 */
export function mailAlert(rows: MailRow[], when: (iso: string) => string, read: number): AdminAlert[] {
  if (!rows.length || rows[0].status !== "failed") return [];
  const firstSent = rows.findIndex((row) => row.status === "sent");
  const failed = firstSent < 0 ? rows : rows.slice(0, firstSent);
  const more = firstSent < 0 && rows.length >= read;
  const count = failed.length === 1 ? "The last message VBA tried to send did not go" : `The last ${more ? `${failed.length} or more` : failed.length} messages VBA tried to send did not go`;
  const reason = short(failed[0].error, 200);
  const text = `${count} (the latest ${when(failed[0].created_at)}, to ${failed[0].recipient})${reason ? `: ${reason}` : ""}${reason && !/[.!?…]$/.test(reason) ? "." : reason ? "" : "."} People who asked for a sign-in link or were to be told of something did not get it.`;
  return [{ key: "mail-not-sent", text, href: "/settings?tab=retention", link: "Open Settings → Data retention → Mail log" }];
}

const MAIL_ROWS_READ = 200;

/** Both lines, read from the install. A source that cannot be read gives no line. */
export async function otherAlerts(): Promise<AdminAlert[]> {
  const { adapter } = await import("@/lib/data/adapter");
  const { isPostgresDataSource } = await import("@/lib/db/data-source");
  const alerts: AdminAlert[] = [];
  try {
    const integrations = adapter.listRecords ? await adapter.listRecords({ type_api_name: "vendor_integration" }) : [];
    alerts.push(
      ...integrationAlert(
        integrations
          .filter((row) => String(row.data?.status ?? row.status ?? "") === "error")
          .map((row) => ({ name: row.name, last_error: String(row.data?.last_error ?? "") })),
      ),
    );
  } catch (err) {
    console.warn("Alerts: the integrations could not be read:", (err as Error)?.message ?? err);
  }
  if (isPostgresDataSource()) {
    try {
      const { listMailLog } = await import("@/lib/logs/mail-log");
      const { whenPhrase } = await import("@/lib/schedules/occurrences");
      const { installTimeZone } = await import("@/lib/settings/install-time-zone");
      const zone = installTimeZone();
      alerts.push(...mailAlert(await listMailLog(MAIL_ROWS_READ), (iso) => whenPhrase(new Date(iso), zone), MAIL_ROWS_READ));
    } catch (err) {
      console.warn("Alerts: the mail log could not be read:", (err as Error)?.message ?? err);
    }
  }
  return alerts;
}
