/**
 * VBA running a backup itself (1.0.41, state_data_retention.md §3 "Backups"): at the times of the
 * Schedule chosen in Settings → Data retention, and when an admin presses "Back up now".
 *
 * There is one backup routine, the command `npm run backup` (scripts/backup.mjs): this starts it
 * as a process of its own, so a large database or uploads folder never holds up the server, and
 * what the command does by hand (a run that succeeded replaces the last backup, down to Backups
 * kept; a run that failed keeps nothing) is what happens here. One run at a time. How the last
 * run VBA made ended is stored in the settings and shown on the screen.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { flushSiteSettings, getSiteSettingsFixture, upsertSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { backupsDir } from "@/lib/retention/paths";
import { backupDue, failureReason, nextBackup, normalizeBackupSettings, type BackupLast, type BackupSchedule, type BackupTrigger } from "@/lib/retention/backup-schedule";

export type BackupRunning = { started_at: string; trigger: BackupTrigger; schedule?: string };

const RUNNING_KEY = "__vbaBackupRunning__";
const TIMER_KEY = "__vbaBackupScheduleTimer__";
const SAID_KEY = "__vbaBackupScheduleSaid__";
const CHECK_MS = 60_000;
/** What the command printed is kept to this much (its end), for the reason of a failure. */
const OUTPUT_KEPT = 8_000;

const g = globalThis as Record<string, unknown>;

export function backupRunning(): BackupRunning | null {
  return (g[RUNNING_KEY] as BackupRunning | undefined) ?? null;
}

const megabytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

async function finish(running: BackupRunning, ok: boolean, output: string): Promise<void> {
  const last: BackupLast = { started_at: running.started_at, finished_at: new Date().toISOString(), ok, trigger: running.trigger, ...(running.schedule ? { schedule: running.schedule } : {}) };
  const by = running.trigger === "button" ? "Back up now" : `schedule "${running.schedule ?? ""}"`;
  if (ok) {
    const written = /Backup written to (.+)/.exec(output)?.[1]?.trim() ?? "";
    if (written) {
      last.name = path.basename(written);
      const { folderSize } = await import("@/lib/retention/storage");
      last.bytes = folderSize(written).bytes;
    }
    console.log(`Backup (${by}): written to ${written || backupsDir()}${last.bytes ? ` (${megabytes(last.bytes)})` : ""}.`);
  } else {
    last.message = failureReason(output);
    console.error(`Backup (${by}) failed: ${last.message}`);
  }
  try {
    upsertSiteSettingsFixture({ backups: { ...normalizeBackupSettings(getSiteSettingsFixture().backups), last } });
    await flushSiteSettings();
  } catch (err) {
    console.warn("Backup: how the run ended could not be stored:", (err as Error)?.message ?? err);
  }
}

/**
 * Start a backup. Answers at once: the run goes on in a process of its own. `started` is false
 * when one is already under way (that one is returned).
 */
export function startBackup(trigger: BackupTrigger, schedule?: string): { started: boolean; running: BackupRunning } {
  const already = backupRunning();
  if (already) return { started: false, running: already };
  const running: BackupRunning = { started_at: new Date().toISOString(), trigger, ...(schedule ? { schedule } : {}) };
  g[RUNNING_KEY] = running;
  let output = "";
  const take = (chunk: Buffer) => {
    output = (output + chunk.toString("utf8")).slice(-OUTPUT_KEPT);
  };
  let ended = false;
  const end = (ok: boolean, more = "") => {
    if (ended) return;
    ended = true;
    void finish(running, ok, output + more).finally(() => {
      delete g[RUNNING_KEY];
    });
  };
  const script = path.join(process.cwd(), "scripts", "backup.mjs");
  if (!existsSync(script)) {
    end(false, `The backup command is not in this install (${script}).`);
    return { started: true, running };
  }
  try {
    const child = spawn(process.execPath, [script], { cwd: process.cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);
    child.on("error", (err) => end(false, `\nThe backup command could not be started: ${err.message}`));
    child.on("close", (code, signal) => end(code === 0, code === 0 ? "" : signal ? `\nThe backup command was stopped (${signal}).` : ""));
  } catch (err) {
    end(false, `\nThe backup command could not be started: ${(err as Error)?.message ?? err}`);
  }
  return { started: true, running };
}

/** The Schedule backups run on, or null when none is chosen or the record is gone. */
export async function chosenBackupSchedule(scheduleId: string): Promise<BackupSchedule | null> {
  if (!scheduleId) return null;
  const { loadRecordRefs } = await import("@/lib/relations/store");
  const record = (await loadRecordRefs([scheduleId])).get(scheduleId);
  if (!record || record.type !== "schedule") return null;
  return { id: record.id, name: record.name, status: record.status, data: record.data, created_at: record.created_at };
}

/** Say a thing once, until what is said changes. */
function sayOnce(line: string): void {
  if (g[SAID_KEY] === line) return;
  g[SAID_KEY] = line;
  if (line) console.warn(line);
}

async function check(): Promise<void> {
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  if (!settings.schedule_id) return sayOnce("");
  const schedule = await chosenBackupSchedule(settings.schedule_id);
  if (!schedule) return sayOnce("Backups: the schedule chosen in Settings → Data retention no longer exists, so no backup runs. Choose another there.");
  const { scheduleRuns } = await import("@/lib/integrations/schedule-run");
  if (!scheduleRuns(schedule.status)) return sayOnce(`Backups: the schedule "${schedule.name}" is not Active, so no backup runs.`);
  sayOnce("");
  if (backupRunning()) return;
  const { installTimeZone } = await import("@/lib/settings/install-time-zone");
  if (backupDue(schedule, settings, new Date(), installTimeZone()).due) startBackup("schedule", schedule.name);
}

/** Look once a minute whether the chosen Schedule has a time that has come. */
export function startBackupSchedule(): void {
  if (g[TIMER_KEY]) return;
  const timer = setInterval(() => void check().catch((err) => console.warn("Backups: the schedule could not be read:", (err as Error)?.message ?? err)), CHECK_MS);
  timer.unref?.();
  g[TIMER_KEY] = timer;
}

export type BackupState = {
  schedule_id: string;
  /** The chosen Schedule; null when none is chosen or it no longer exists. */
  schedule: { id: string; name: string; status: string } | null;
  /** Every Schedule that could be chosen: the Active ones, A to Z. */
  schedules: Array<{ id: string; name: string }>;
  /** The next time a backup runs (ISO), or null. */
  next: string | null;
  /** One sentence on when backups run, in the words of the screen. */
  note: string;
  time_zone: string;
  running: BackupRunning | null;
  last: BackupLast | null;
};

export async function backupState(): Promise<BackupState> {
  // Whether a backup is running is read first and the last run last. A run that ends while this
  // is being put together then shows as still running (the screen asks again), never as "not
  // running" beside the result of the run before it.
  const running = backupRunning();
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  const { adapter } = await import("@/lib/data/adapter");
  const { scheduleRuns } = await import("@/lib/integrations/schedule-run");
  const { installTimeZone } = await import("@/lib/settings/install-time-zone");
  const { whenPhrase } = await import("@/lib/schedules/occurrences");
  const zone = installTimeZone();
  const all = adapter.listRecords ? await adapter.listRecords({ type_api_name: "schedule" }) : [];
  const schedules = all
    .filter((row) => scheduleRuns(String(row.status ?? "")))
    .map((row) => ({ id: row.id, name: row.name }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const schedule = await chosenBackupSchedule(settings.schedule_id);
  const next = nextBackup(schedule, new Date(), zone);
  let note: string;
  if (!settings.schedule_id) note = "By hand only: no schedule is chosen, so a backup is made when someone presses Back up now or runs npm run backup.";
  else if (!schedule) note = "The schedule that was chosen no longer exists, so no backup runs. Choose another.";
  else if (!scheduleRuns(schedule.status)) note = `The schedule "${schedule.name}" is not Active, so no backup runs.`;
  else if (!next) note = `The schedule "${schedule.name}" has no time to come, so no backup runs.`;
  else note = `Next backup: ${whenPhrase(next, zone)} (${zone}).`;
  return {
    schedule_id: settings.schedule_id,
    schedule: schedule ? { id: schedule.id, name: schedule.name, status: schedule.status } : null,
    schedules,
    next: next ? next.toISOString() : null,
    note,
    time_zone: zone,
    running,
    last: normalizeBackupSettings(getSiteSettingsFixture().backups).last ?? null,
  };
}

/**
 * Choose the Schedule backups run on ("" = by hand only). Returns why it cannot be, or null. The
 * moment of the choice is stored: the Schedule's times before it never run.
 */
export async function chooseBackupSchedule(scheduleId: string): Promise<string | null> {
  const id = scheduleId.trim();
  if (id && !(await chosenBackupSchedule(id))) return `There is no Schedule with the id "${id}".`;
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  if (settings.schedule_id === id && settings.schedule_since) return null;
  upsertSiteSettingsFixture({ backups: { ...settings, schedule_id: id, schedule_since: new Date().toISOString() } });
  await flushSiteSettings();
  return null;
}
