"use client";

/**
 * Settings → Data retention → Configuration (1.0.40, state_data_retention.md): the limit on each
 * thing an install accumulates, what the install holds now, and where each thing lives on disk.
 * 1.0.41: Backups, the Schedule they run on, Back up now, and how the last run ended.
 * 1.0.42: the Backup time limit, and whether the administrators were told of a run that failed.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DataRetentionSettings, RetentionKey } from "@/lib/settings/data-retention";
import type { StorageReport } from "@/lib/retention/storage";
import type { BackupState } from "@/lib/retention/backup-run";
import { ALERTS_CHANGED } from "@/components/shell/admin-alerts";

type Limits = Record<RetentionKey, { label: string; unit: string; initial: number; min: number; max: number }>;
type Answer = { data_retention: DataRetentionSettings; limits: Limits; backups: BackupState; storage: StorageReport };

const th = "px-4 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-2 align-top";

/** What each limit does, in the words of the screen. */
const WHAT: Record<RetentionKey, string> = {
  backup_minutes: "A backup VBA runs (by the schedule or Back up now) that has not finished after this many minutes is stopped and counts as a run that failed, so a run that hangs cannot hold back the ones after it. A change reaches a run that is under way. A run by npm run backup has no limit.",
  backups_kept: "A backup run that succeeds (by the schedule, Back up now or npm run backup) deletes older backups, so this many stay. With 1, each run replaces the last backup. Copy a backup somewhere else to keep it.",
  unused_files_days: "An uploaded file or picture that no record names any more is deleted once it is this many days old. A file from before this install began to check is counted from that day.",
  mail_log_days: "A mail log row is deleted after this many days.",
  request_log_days: "A request log row is deleted after this many days.",
  server_log_mb: "The server's text log is kept to this size: the current file and the one before it, together.",
  signin_links_days: "A password-reset or email-confirmation link is deleted this many days after it was used or ran out.",
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const count = (n: number) => n.toLocaleString("en-US");
const when = (iso: string) => (Number.isNaN(Date.parse(iso)) ? iso : new Date(iso).toLocaleString());

function Section({ id, title, lead, children }: { id: string; title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <Card size="hug" data-retention-section={id}>
      <CardContent className="space-y-3 p-0 pb-3">
        <div className="space-y-1 px-4 pt-4">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{lead}</p>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

const Path = ({ children }: { children: string }) => <span className="break-all font-mono text-xs text-muted-foreground">{children}</span>;

/** Everything the screen shows, read again. */
async function fetchAnswer(): Promise<{ data?: Answer; error?: string }> {
  try {
    const res = await fetch("/api/settings/retention", { credentials: "include" });
    const json = await res.json().catch(() => ({}));
    return res.ok ? { data: json.data as Answer } : { error: json?.error?.message || "Could not load data retention." };
  } catch {
    return { error: "Could not load data retention." };
  }
}

export function DataRetentionPanel() {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "sweep">("");
  const [scheduleDraft, setScheduleDraft] = useState("");
  const [backupBusy, setBackupBusy] = useState<"" | "save" | "start">("");
  const [backupError, setBackupError] = useState("");

  const take = useCallback((data: Answer) => {
    setAnswer(data);
    // What this screen just read may have changed what the top of the page says (a backup that succeeded).
    window.dispatchEvent(new Event(ALERTS_CHANGED));
    setDraft(Object.fromEntries(Object.entries(data.data_retention).map(([key, value]) => [key, String(value)])));
    setScheduleDraft(data.backups.schedule_id);
  }, []);
  const show = useCallback((got: { data?: Answer; error?: string }) => (got.data ? take(got.data) : setError(got.error ?? "")), [take]);

  useEffect(() => {
    void fetchAnswer().then(show);
  }, [show]);

  // While a backup runs, ask every two seconds; when it has ended, read everything again (the
  // folder's size and the list of backups have changed).
  const running = answer?.backups.running ?? null;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      void fetch("/api/settings/backup", { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json && !json.data?.running) void fetchAnswer().then(show);
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(timer);
  }, [running, show]);

  const backup = async (what: "save" | "start") => {
    setBackupBusy(what);
    setBackupError("");
    try {
      const res =
        what === "save"
          ? await fetch("/api/settings/retention", { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ backup_schedule_id: scheduleDraft }) })
          : await fetch("/api/settings/backup", { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setBackupError(json?.error?.message || "That did not work.");
      if (what === "save" && res.ok) take(json.data as Answer);
      else show(await fetchAnswer());
    } catch {
      setBackupError("Network error. Please try again.");
    } finally {
      setBackupBusy("");
    }
  };

  const send = async (method: "PUT" | "POST", body?: unknown) => {
    setBusy(method === "PUT" ? "save" : "sweep");
    setError("");
    setNote("");
    try {
      const res = await fetch("/api/settings/retention", {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error?.message || "That did not work.");
        return;
      }
      take(json.data as Answer);
      setNote(method === "PUT" ? "Saved. The limits count from now." : String(json.data.summary ?? "Done."));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy("");
    }
  };

  if (!answer) return <p className="px-1 text-sm text-muted-foreground" role={error ? "alert" : undefined}>{error || "Loading…"}</p>;

  const { limits, storage, backups } = answer;
  const last = backups.last;
  const lastBy = last ? (last.trigger === "button" ? "by Back up now" : `by the schedule "${last.schedule ?? ""}"`) : "";
  // Only a run on the schedule that failed is mailed (the person who pressed Back up now sees how it ended).
  const lastTold =
    !last || last.ok || last.trigger !== "schedule"
      ? ""
      : last.mail_off
        ? " No one was told by mail: no system mailbox is set (E-Mail Delivery)."
        : last.mailed === undefined
          ? " The administrators are being told by mail."
          : last.mailed === 0
            ? " No administrator could be told by mail (see the Mail log)."
            : ` ${count(last.mailed)} administrator${last.mailed === 1 ? " was" : "s were"} told by mail.`;
  const chosenListed = backups.schedules.some((s) => s.id === backups.schedule_id);
  const keys = Object.keys(limits) as RetentionKey[];
  const changed = keys.some((key) => draft[key] !== String(answer.data_retention[key]));
  const save = () => void send("PUT", { data_retention: Object.fromEntries(keys.map((key) => [key, draft[key]?.trim() === "" ? "" : Number(draft[key])])) });
  const types = storage.database.record_types.filter((t) => t.records > 0);
  const unusedDays = answer.data_retention.unused_files_days;

  return (
    <div role="tabpanel" className="space-y-3" data-retention-panel>
      <Section
        id="limits"
        title="Limits"
        lead="Nothing this install keeps grows without a limit. What has passed its limit is deleted a little after the server starts and once a day, or now with Clean up now. Exchange needs no limit: it keeps one row per item and operation."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>What</th>
                <th className={th}>Limit</th>
                <th className={th}>What the limit does</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key} className="border-b border-border/60" data-retention-limit={key}>
                  <td className={td + " whitespace-nowrap font-medium"}>{limits[key].label}</td>
                  <td className={td + " whitespace-nowrap"}>
                    <input
                      type="number"
                      min={limits[key].min}
                      max={limits[key].max}
                      step={1}
                      aria-label={`${limits[key].label} (${limits[key].unit})`}
                      className="w-24 rounded-md border border-input bg-background px-2 py-1 text-right text-sm"
                      value={draft[key] ?? ""}
                      onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                    />
                    <span className="ml-2 text-muted-foreground">{limits[key].unit}</span>
                  </td>
                  <td className={td + " text-muted-foreground"}>{WHAT[key]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4">
          <Button type="button" size="sm" onClick={save} disabled={busy !== "" || !changed}>
            {busy === "save" ? "Saving…" : "Save"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void send("POST")} disabled={busy !== "" || changed} data-retention-sweep>
            {busy === "sweep" ? "Cleaning up…" : "Clean up now"}
          </Button>
          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          {note ? <p className="text-sm text-muted-foreground" data-retention-note>{note}</p> : null}
        </div>
      </Section>

      <Section
        id="backups"
        title="Backups"
        lead="VBA makes a backup at the times of the schedule chosen here, and when Back up now is pressed. A backup holds the database, the settings files and the uploaded files. A run that succeeds replaces the last backup, down to Backups kept above; a run that fails keeps nothing and deletes nothing. A run on the schedule that fails is mailed to every active administrator when a system mailbox is set, and while the last run failed every administrator sees a line at the top of each page."
      >
        <div className="flex flex-wrap items-center gap-2 px-4">
          <label className="text-sm font-medium" htmlFor="backup-schedule">Backup schedule</label>
          <select
            id="backup-schedule"
            data-backup-schedule
            className="min-w-56 rounded-md border border-input bg-background px-2 py-1 text-sm"
            value={scheduleDraft}
            onChange={(e) => setScheduleDraft(e.target.value)}
          >
            <option value="">None: by hand only</option>
            {backups.schedule_id && !chosenListed ? (
              <option value={backups.schedule_id}>{backups.schedule ? `${backups.schedule.name} (not Active)` : "(the schedule no longer exists)"}</option>
            ) : null}
            {backups.schedules.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <Button type="button" size="sm" onClick={() => void backup("save")} disabled={backupBusy !== "" || scheduleDraft === backups.schedule_id} data-backup-save>
            {backupBusy === "save" ? "Saving…" : "Save"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void backup("start")} disabled={backupBusy !== "" || !!backups.running} data-backup-now>
            {backups.running ? "Backing up…" : "Back up now"}
          </Button>
          {backupError ? <p className="text-sm text-destructive" role="alert">{backupError}</p> : null}
        </div>
        <div className="space-y-1 px-4 text-sm">
          <p data-backup-note>{backups.note}</p>
          <p className="text-muted-foreground">
            The list holds the Active schedules; a schedule&apos;s times are changed on the schedule itself (Schedules). Its times before it was chosen here never run; a time missed while the server was stopped runs once at the next start.
          </p>
          {backups.running ? (
            <p data-backup-running>A backup is running, started {when(backups.running.started_at)}.</p>
          ) : null}
          {last ? (
            <p className={(last.ok ? "text-muted-foreground" : "text-destructive") + " [overflow-wrap:anywhere]"} role={last.ok ? undefined : "alert"} data-backup-last={last.ok ? "ok" : "failed"}>
              {last.ok
                ? `The last backup VBA ran: ${when(last.started_at)}, ${lastBy}: ${last.name ?? "written"}${last.bytes ? ` (${formatBytes(last.bytes)})` : ""}.`
                : `The last backup VBA ran failed: ${when(last.started_at)}, ${lastBy}. ${last.message ?? ""} It is not tried again before the schedule's next time; Back up now tries at once.${lastTold}`}
            </p>
          ) : (
            <p className="text-muted-foreground" data-backup-last="none">VBA has not run a backup on this install yet.</p>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[500px] border-collapse text-sm" data-backup-list>
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Backup</th>
                <th className={th}>Made</th>
                <th className={th + " text-right"}>Size</th>
              </tr>
            </thead>
            <tbody>
              {storage.backups.list.length ? (
                storage.backups.list.map((b) => (
                  <tr key={b.name} className="border-b border-border/60">
                    <td className={td + " font-mono text-xs"}>{b.name}</td>
                    <td className={td + " whitespace-nowrap"}>{when(b.created_at)}</td>
                    <td className={td + " whitespace-nowrap text-right tabular-nums"}>{formatBytes(b.bytes)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className={td + " text-muted-foreground"} colSpan={3}>No backup yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="px-4 text-sm text-muted-foreground">
          In <Path>{storage.backups.path}</Path>. A backup holds every record and the settings file, so keep the folder private.
        </p>
      </Section>

      <Section
        id="folders"
        title="On disk"
        lead="What this install keeps outside the database, and where. The paths are on the server VBA runs on."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>What</th>
                <th className={th}>Where</th>
                <th className={th + " text-right"}>Files</th>
                <th className={th + " text-right"}>Size</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["backups", "Backups", storage.backups, storage.backups.list.length ? `${count(storage.backups.list.length)} backup${storage.backups.list.length === 1 ? "" : "s"}; the newest is ${storage.backups.list[0].name}, made ${when(storage.backups.list[0].created_at)}.` : "No backup in this folder yet."],
                  ["removed", "Removed values", storage.removed, "What an upgrade took out of the records, saved first. Nothing reads these files; delete them once an upgrade has been checked."],
                  ["server_log", "Server log", storage.server_log, "server.log is the current file, server.log.1 the one before it."],
                  ["files", "Uploaded files", storage.uploads.files, "Attachments on records."],
                  ["images", "Uploaded pictures", storage.uploads.images, "Pictures on records."],
                ] as const
              ).map(([id, label, folder, more]) => (
                <tr key={id} className="border-b border-border/60" data-retention-folder={id}>
                  <td className={td + " whitespace-nowrap font-medium"}>{label}</td>
                  <td className={td}>
                    <Path>{folder.path}</Path>
                    <span className="block text-xs text-muted-foreground">{more}</span>
                  </td>
                  <td className={td + " text-right tabular-nums"}>{count(folder.files)}</td>
                  <td className={td + " whitespace-nowrap text-right tabular-nums"}>{formatBytes(folder.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 text-sm text-muted-foreground" data-retention-unused>
          {storage.uploads.unused === null
            ? "Which uploaded files no record uses could not be worked out just now."
            : storage.uploads.unused.files
              ? `${count(storage.uploads.unused.files)} uploaded file${storage.uploads.unused.files === 1 ? "" : "s"} (${formatBytes(storage.uploads.unused.bytes)}) no record uses. Each is deleted once it is ${unusedDays} day${unusedDays === 1 ? "" : "s"} old. A file from before ${when(storage.uploads.since)}, when this install began to check, is counted from then.`
              : "Every uploaded file is used by a record."}
        </p>
      </Section>

      <Section
        id="database"
        title={`Database · ${formatBytes(storage.database.bytes)}`}
        lead={<>The database <span className="font-mono text-xs">{storage.database.name}</span>, by table and by record type. A table&apos;s size includes its indexes; a record type&apos;s is its records and their lines. The mail log and the request log are the tables mail_log and request_log.</>}
      >
        <div className="grid gap-3 px-4 lg:grid-cols-2">
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full border-collapse text-sm" data-retention-tables>
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Table</th>
                  <th className={th + " text-right"}>Rows</th>
                  <th className={th + " text-right"}>Size</th>
                </tr>
              </thead>
              <tbody>
                {storage.database.tables.map((t) => (
                  <tr key={t.name} className="border-b border-border/60">
                    <td className={td + " font-mono text-xs"}>{t.name}</td>
                    <td className={td + " text-right tabular-nums"}>{count(t.rows)}</td>
                    <td className={td + " whitespace-nowrap text-right tabular-nums"}>{formatBytes(t.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full border-collapse text-sm" data-retention-types>
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Record type</th>
                  <th className={th + " text-right"}>Records</th>
                  <th className={th + " text-right"}>Size</th>
                </tr>
              </thead>
              <tbody>
                {types.map((t) => (
                  <tr key={t.api_name} className="border-b border-border/60">
                    <td className={td}>{t.label}</td>
                    <td className={td + " text-right tabular-nums"}>{count(t.records)}</td>
                    <td className={td + " whitespace-nowrap text-right tabular-nums"}>{formatBytes(t.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>
    </div>
  );
}
