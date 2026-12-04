/**
 * VBA running a backup itself (1.0.41, state_data_retention.md §3 "Backups"): at the times of the
 * Schedule chosen in Settings → Data retention, and when an admin presses "Back up now".
 *
 * There is one backup routine, the command `npm run backup` (scripts/backup.mjs): this starts it
 * as a process of its own, so a large database or uploads folder never holds up the server, and
 * what the command does by hand (a run that succeeded replaces the last backup, down to Backups
 * kept; a run that failed keeps nothing) is what happens here. One run at a time. How the last
 * run VBA made ended is stored in the settings and shown on the screen.
 *
 * 1.0.42: a run that has not finished after the Backup time limit (Settings → Data retention) is
 * stopped, with everything it started, and counts as a run that failed; and a run on the schedule
 * that failed is mailed to the administrators (retention/backup-alert.ts).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { flushSiteSettings, getSiteSettingsFixture, upsertSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { backupsDir } from "@/lib/retention/paths";
import { backupDue, failureReason, nextBackup, normalizeBackupSettings, pastTimeLimit, type BackupLast, type BackupSchedule, type BackupTell, type BackupTrigger } from "@/lib/retention/backup-schedule";
import { scheduleRuns } from "@/lib/integrations/schedule-run";
import { whenPhrase } from "@/lib/schedules/occurrences";
import { normalizeDataRetention } from "@/lib/settings/data-retention";

export type BackupRunning = { started_at: string; trigger: BackupTrigger; schedule?: string };

const RUNNING_KEY = "__vbaBackupRunning__";
const TIMER_KEY = "__vbaBackupScheduleTimer__";
const SAID_KEY = "__vbaBackupScheduleSaid__";
const CHECK_MS = 60_000;
/** What the command printed is kept to this much (its end), for the reason of a failure. */
const OUTPUT_KEPT = 8_000;
/** How often a run under way is held against the Backup time limit. */
const LIMIT_CHECK_MS = 15_000;
/** A run that is stopped is asked to end, and made to this long after. */
const STOP_GRACE_MS = 5_000;

const g = globalThis as Record<string, unknown>;

export function backupRunning(): BackupRunning | null {
  return (g[RUNNING_KEY] as BackupRunning | undefined) ?? null;
}

const megabytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

function store(last: BackupLast): Promise<void> {
  upsertSiteSettingsFixture({ backups: { ...normalizeBackupSettings(getSiteSettingsFixture().backups), last } });
  return flushSiteSettings();
}

/** `reason` is why the run failed when VBA knows it better than what the command printed (it stopped the run). */
async function finish(running: BackupRunning, ok: boolean, output: string, reason?: string): Promise<void> {
  const last: BackupLast = { started_at: running.started_at, finished_at: new Date().toISOString(), ok, trigger: running.trigger, ...(running.schedule ? { schedule: running.schedule } : {}) };
  const by = running.trigger === "button" ? "Back up now" : `schedule "${running.schedule ?? ""}"`;
  let mail = false;
  if (ok) {
    const written = /Backup written to (.+)/.exec(output)?.[1]?.trim() ?? "";
    if (written) {
      last.name = path.basename(written);
      const { folderSize } = await import("@/lib/retention/storage");
      last.bytes = folderSize(written).bytes;
    }
    console.log(`Backup (${by}): written to ${written || backupsDir()}${last.bytes ? ` (${megabytes(last.bytes)})` : ""}.`);
  } else {
    last.message = reason ?? failureReason(output);
    console.error(`Backup (${by}) failed: ${last.message}`);
    // Whoever pressed Back up now sees how it ended; a run on the schedule nobody watches.
    if (running.trigger === "schedule") {
      const { mailIsActive } = await import("@/lib/mail/system-mail");
      mail = await mailIsActive().catch(() => false);
      if (!mail) {
        last.mail_off = true;
        console.warn("Backup: no one was told by mail: no system mailbox is set (Settings → E-Mail Delivery).");
      }
    }
  }
  try {
    await store(last);
  } catch (err) {
    console.warn("Backup: how the run ended could not be stored:", (err as Error)?.message ?? err);
  }
  // The mails go after the result is stored, so a slow mail server does not keep the run "running".
  if (mail) {
    void import("@/lib/retention/backup-alert")
      .then((mod) => mod.mailBackupFailure(last))
      .then(({ to, mailed }) => {
        if (normalizeBackupSettings(getSiteSettingsFixture().backups).last?.started_at === last.started_at) return store({ ...last, mailed, mail_to: to });
      })
      .catch((err) => console.warn("Backup: the failure could not be mailed:", (err as Error)?.message ?? err));
  }
}

/** Signal the command and everything it started (it runs as the head of its own process group). */
function signalRun(child: ChildProcess, signal: NodeJS.Signals): void {
  if (!child.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // It has ended.
    }
  }
}

/** What a run VBA stopped had written: the command names its unfinished folder by its process id. */
async function removeUnfinished(pid: number | undefined): Promise<void> {
  if (!pid) return;
  try {
    const { readdir, rm } = await import("node:fs/promises");
    const dir = backupsDir();
    for (const name of await readdir(dir)) {
      if (/^vba-[\d-]+\.partial-\d+$/.test(name) && name.endsWith(`.partial-${pid}`)) await rm(path.join(dir, name), { recursive: true, force: true });
    }
  } catch (err) {
    console.warn("Backup: what the stopped run had written could not be removed (the next run removes it):", (err as Error)?.message ?? err);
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
  const end = (ok: boolean, more = "", reason?: string) => {
    if (ended) return;
    ended = true;
    void finish(running, ok, output + more, reason).finally(() => {
      delete g[RUNNING_KEY];
    });
  };
  const script = path.join(process.cwd(), "scripts", "backup.mjs");
  if (!existsSync(script)) {
    end(false, `The backup command is not in this install (${script}).`);
    return { started: true, running };
  }
  try {
    // `detached`: the command heads a process group of its own, so that stopping it also stops the
    // pg_dump or tar it is waiting for.
    const child = spawn(process.execPath, [script], { cwd: process.cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"], detached: true });
    /** The limit (minutes) the run was stopped at; 0 while it has not been stopped. */
    let stoppedAt = 0;
    const done = (code: number | null, signal: NodeJS.Signals | null) => {
      clearInterval(watch);
      if (!stoppedAt) return end(code === 0, code === 0 ? "" : signal ? `\nThe backup command was stopped (${signal}).` : "");
      void removeUnfinished(child.pid);
      end(
        false,
        "",
        `It was stopped: it had not finished after ${stoppedAt} minute${stoppedAt === 1 ? "" : "s"}, the Backup time limit (Settings → Data retention). Nothing from this run was kept, and no older backup was deleted.`,
      );
    };
    // The limit is read at every look, so a change to it reaches a run that is under way.
    const watch = setInterval(() => {
      const minutes = normalizeDataRetention(getSiteSettingsFixture().data_retention).backup_minutes;
      if (stoppedAt || !pastTimeLimit(running.started_at, minutes, new Date())) return;
      stoppedAt = minutes;
      signalRun(child, "SIGTERM");
      const force = setTimeout(() => {
        signalRun(child, "SIGKILL");
        done(null, "SIGKILL");
      }, STOP_GRACE_MS);
      force.unref?.();
    }, LIMIT_CHECK_MS);
    watch.unref?.();
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);
    child.on("error", (err) => {
      clearInterval(watch);
      end(false, `\nThe backup command could not be started: ${err.message}`);
    });
    child.on("close", done);
    // A stopped run is over when the command is: what it started may hold its output open longer.
    child.on("exit", (code, signal) => {
      if (stoppedAt) done(code, signal);
    });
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

/**
 * When backups run, in one sentence. `halted`: a schedule is chosen and no backup will run on it
 * (it is gone, not Active, or has no time to come).
 */
export function backupNote(scheduleId: string, schedule: BackupSchedule | null, next: Date | null, zone: string): { note: string; halted: boolean } {
  if (!scheduleId) return { note: "By hand only: no schedule is chosen, so a backup is made when someone presses Back up now or runs npm run backup.", halted: false };
  if (!schedule) return { note: "The schedule that was chosen no longer exists, so no backup runs. Choose another.", halted: true };
  if (!scheduleRuns(schedule.status)) return { note: `The schedule "${schedule.name}" is not Active, so no backup runs.`, halted: true };
  if (!next) return { note: `The schedule "${schedule.name}" has no time to come, so no backup runs.`, halted: true };
  return { note: `Next backup: ${whenPhrase(next, zone)} (${zone}).`, halted: false };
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
  /**
   * Who a failed run on the schedule is mailed to (1.0.43), and what the mail needs: how many
   * active administrators have an address now, whether a system mailbox is set, and the install's
   * own address ("" = the mail has no link).
   */
  tell: { admins: boolean; addresses: string[]; admin_addresses: number; mail_active: boolean; install_address: string };
};

export async function backupState(): Promise<BackupState> {
  // Whether a backup is running is read first and the last run last. A run that ends while this
  // is being put together then shows as still running (the screen asks again), never as "not
  // running" beside the result of the run before it.
  const running = backupRunning();
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  const { adapter } = await import("@/lib/data/adapter");
  const { installTimeZone } = await import("@/lib/settings/install-time-zone");
  const zone = installTimeZone();
  const all = adapter.listRecords ? await adapter.listRecords({ type_api_name: "schedule" }) : [];
  const schedules = all
    .filter((row) => scheduleRuns(String(row.status ?? "")))
    .map((row) => ({ id: row.id, name: row.name }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const schedule = await chosenBackupSchedule(settings.schedule_id);
  const next = nextBackup(schedule, new Date(), zone);
  const { note } = backupNote(settings.schedule_id, schedule, next, zone);
  const { adminAddresses } = await import("@/lib/retention/backup-alert");
  const { mailIsActive } = await import("@/lib/mail/system-mail");
  const { installAddress } = await import("@/lib/settings/install-address");
  const tell = {
    admins: settings.tell_admins,
    addresses: settings.tell_addresses,
    admin_addresses: (await adminAddresses()).length,
    mail_active: await mailIsActive().catch(() => false),
    install_address: installAddress(),
  };
  return {
    schedule_id: settings.schedule_id,
    schedule: schedule ? { id: schedule.id, name: schedule.name, status: schedule.status } : null,
    schedules,
    next: next ? next.toISOString() : null,
    note,
    time_zone: zone,
    running,
    last: normalizeBackupSettings(getSiteSettingsFixture().backups).last ?? null,
    tell,
  };
}

/** Store who a failed run on the schedule is mailed to (1.0.43), as `readBackupTell` read it. */
export async function chooseBackupTell(patch: BackupTell): Promise<void> {
  upsertSiteSettingsFixture({ backups: { ...normalizeBackupSettings(getSiteSettingsFixture().backups), ...patch } });
  await flushSiteSettings();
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
