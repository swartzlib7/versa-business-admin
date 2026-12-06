"use client";

/**
 * Settings → Data retention → Mail log and Request log (1.0.40, state_data_retention.md §4, §5).
 * Newest first, 100 rows at a time.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const th = "px-4 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-2 align-top";
const when = (iso: string) => (Number.isNaN(Date.parse(iso)) ? iso : new Date(iso).toLocaleString());

type Page<Row> = { data: Row[]; next_before: string | number | null };

type Fetched<Row> = { ok: true; page: Page<Row> } | { ok: false; message: string };

async function fetchPage<Row>(address: string, before: string | number | null): Promise<Fetched<Row>> {
  try {
    const res = await fetch(before === null ? address : `${address}?before=${encodeURIComponent(String(before))}`, { credentials: "include" });
    const json = (await res.json().catch(() => ({}))) as Page<Row> & { error?: { message?: string } };
    return res.ok ? { ok: true, page: json } : { ok: false, message: json?.error?.message || "Could not load the log." };
  } catch {
    return { ok: false, message: "Could not load the log." };
  }
}

/** Rows of one log address, with "Show older" while there are more. */
function useLog<Row>(address: string) {
  const [rows, setRows] = useState<Row[]>([]);
  const [next, setNext] = useState<string | number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");

  const take = useCallback((before: string | number | null, got: Fetched<Row>) => {
    if (!got.ok) {
      setMessage(got.message);
      setState("error");
      return;
    }
    setRows((have) => (before === null ? got.page.data : [...have, ...got.page.data]));
    setNext(got.page.next_before);
    setState("ready");
  }, []);

  useEffect(() => {
    void fetchPage<Row>(address, null).then((got) => take(null, got));
  }, [address, take]);

  const ask = (before: string | number | null) => {
    setState("loading");
    void fetchPage<Row>(address, before).then((got) => take(before, got));
  };
  return { rows, next, state, message, older: () => ask(next), refresh: () => ask(null) };
}

function LogCard({ id, lead, log, empty, children }: { id: string; lead: string; log: ReturnType<typeof useLog<unknown>>; empty: string; children: ReactNode }) {
  return (
    <Card data-log-panel={id}>
      <CardContent className="space-y-3 p-0 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4">
          <p className="max-w-3xl text-sm text-muted-foreground">{lead}</p>
          <Button type="button" size="sm" variant="outline" onClick={log.refresh} disabled={log.state === "loading"}>
            Refresh
          </Button>
        </div>
        {log.state === "error" ? <p className="px-4 text-sm text-destructive" role="alert">{log.message}</p> : null}
        {log.rows.length ? <div className="overflow-x-auto">{children}</div> : log.state === "ready" ? <p className="px-4 text-sm text-muted-foreground">{empty}</p> : null}
        {log.state === "loading" && !log.rows.length ? <p className="px-4 text-sm text-muted-foreground">Loading…</p> : null}
        {log.next !== null ? (
          <div className="px-4">
            <Button type="button" size="sm" variant="outline" onClick={log.older} disabled={log.state === "loading"}>
              Show older
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

type MailRow = { id: string; created_at: string; recipient: string; subject: string; status: "sent" | "failed"; error: string };

export function MailLogPanel() {
  const log = useLog<MailRow>("/api/logs/mail");
  return (
    <div role="tabpanel">
      <LogCard
        id="mail"
        lead="Every message VBA sent or could not send: to whom, the subject and the result. The text of a message is not kept, because a reset or confirmation message carries a sign-in link. Rows older than the Mail log limit are deleted."
        log={log as ReturnType<typeof useLog<unknown>>}
        empty="No message has been sent yet."
      >
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>When</th>
              <th className={th}>To</th>
              <th className={th}>Subject</th>
              <th className={th}>Result</th>
            </tr>
          </thead>
          <tbody>
            {log.rows.map((row) => (
              <tr key={row.id} className="border-b border-border/60" data-mail-row={row.status}>
                <td className={td + " whitespace-nowrap tabular-nums"}>{when(row.created_at)}</td>
                <td className={td}>{row.recipient}</td>
                <td className={td}>{row.subject}</td>
                <td className={td}>
                  {row.status === "sent" ? "Sent" : <span className="text-destructive">Not sent</span>}
                  {row.error ? <span className="block text-xs text-muted-foreground">{row.error}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </LogCard>
    </div>
  );
}

type RequestRow = { id: number; created_at: string; method: string; path: string; caller_kind: string; caller_id: string; caller_name: string; address: string; status: number | null };

function caller(row: RequestRow): string {
  if (row.caller_kind === "user") return row.caller_name || "A signed-in user";
  if (row.caller_kind === "token") return row.caller_name ? `Access token of ${row.caller_name}` : "An access token";
  return "Not signed in";
}

/** The answer's status. 0: nothing was sent. Empty: a row from before 1.0.49, when it was not logged. */
function answer(status: number | null): string {
  if (status === null) return "";
  return status === 0 ? "No answer" : String(status);
}

export function RequestLogPanel() {
  const log = useLog<RequestRow>("/api/logs/requests");
  return (
    <div role="tabpanel">
      <LogCard
        id="requests"
        lead="Every call to an /api address (the health check is left out): when, which address, how it was answered (the HTTP status: 200 and the like are answers, 400 and above are refusals and errors; No answer means the caller went away first), who called and from where. A call is written down when its answer has gone. A token is named by the Credential it claims. Rows older than the Request log limit are deleted."
        log={log as ReturnType<typeof useLog<unknown>>}
        empty="No API call has been logged yet."
      >
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>When</th>
              <th className={th}>Method</th>
              <th className={th}>Address</th>
              <th className={th}>Answer</th>
              <th className={th}>Who</th>
              <th className={th}>From</th>
            </tr>
          </thead>
          <tbody>
            {log.rows.map((row) => (
              <tr key={row.id} className="border-b border-border/60" data-request-row={row.caller_kind}>
                <td className={td + " whitespace-nowrap tabular-nums"}>{when(row.created_at)}</td>
                <td className={td + " font-mono text-xs"}>{row.method}</td>
                <td className={td + " break-all font-mono text-xs"}>{row.path}</td>
                <td className={td + " tabular-nums" + (row.status !== null && (row.status === 0 || row.status >= 400) ? " text-destructive" : "")} data-request-status={row.status ?? ""}>
                  {answer(row.status)}
                </td>
                <td className={td}>{caller(row)}</td>
                <td className={td + " font-mono text-xs"}>{row.address || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </LogCard>
    </div>
  );
}
