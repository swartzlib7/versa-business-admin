"use client";

/**
 * Settings → Data retention → Configuration (1.0.40, state_data_retention.md): the limit on each
 * thing an install accumulates, what the install holds now, and where each thing lives on disk.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DataRetentionSettings, RetentionKey } from "@/lib/settings/data-retention";
import type { StorageReport } from "@/lib/retention/storage";

type Limits = Record<RetentionKey, { label: string; unit: string; initial: number; min: number; max: number }>;
type Answer = { data_retention: DataRetentionSettings; limits: Limits; storage: StorageReport };

const th = "px-4 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-2 align-top";

/** What each limit does, in the words of the screen. */
const WHAT: Record<RetentionKey, string> = {
  backups_kept: "A backup run (npm run backup) that succeeds deletes older backups, so this many stay. With 1, each run replaces the last backup. Copy a backup somewhere else to keep it.",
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

export function DataRetentionPanel() {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "sweep">("");

  const take = (data: Answer) => {
    setAnswer(data);
    setDraft(Object.fromEntries(Object.entries(data.data_retention).map(([key, value]) => [key, String(value)])));
  };

  useEffect(() => {
    void fetch("/api/settings/retention", { credentials: "include" })
      .then(async (r) => ({ ok: r.ok, json: await r.json().catch(() => ({})) }))
      .then(({ ok, json }) => (ok ? take(json.data as Answer) : setError(json?.error?.message || "Could not load data retention.")))
      .catch(() => setError("Could not load data retention."));
  }, []);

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

  const { limits, storage } = answer;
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
