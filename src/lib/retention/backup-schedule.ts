/**
 * When VBA runs a backup itself (1.0.41, state_data_retention.md §3 "Backups"). Pure: no disk,
 * no database, no clock of its own.
 *
 * Backups run at the times of one Schedule record, chosen in Settings → Data retention (none
 * chosen: by hand only). The rule is the one an Integration on a Schedule follows
 * (integrations/schedule-run.ts): a run is due when one of the Schedule's times has come and no
 * backup VBA ran has started since it. "Since" also counts the moment the Schedule was chosen, so
 * a Schedule's past times never run. After a stop, the latest missed time runs once at the next
 * start. Only an Active Schedule runs anything. A run that failed is not tried again before the
 * Schedule's next time.
 */
import { lastTimeAtOrBefore, nextTimeAfter, type ScheduleData } from "@/lib/schedules/occurrences";
import { scheduleRuns } from "@/lib/integrations/schedule-run";

export type BackupTrigger = "schedule" | "button";

/** The last backup VBA itself ran (not one run with `npm run backup`). */
export type BackupLast = {
  started_at: string;
  finished_at: string;
  ok: boolean;
  trigger: BackupTrigger;
  /** The Schedule's name, when a Schedule's time started it. */
  schedule?: string;
  /** The backup's folder name and size, when it succeeded. */
  name?: string;
  bytes?: number;
  /** Why it failed, when it did. */
  message?: string;
  /**
   * How many administrators were told of the failure by mail (1.0.42): a run on the schedule that
   * failed is mailed to every active administrator. Not there until the mails have gone, and for
   * a run that succeeded or that Back up now started.
   */
  mailed?: number;
  /** True when that mail could not go because no system mailbox is set (1.0.42). */
  mail_off?: boolean;
};

export type BackupSettings = {
  /** The Schedule record backups run on; "" = by hand only. */
  schedule_id: string;
  /** When that Schedule was chosen (ISO); "" until a choice has been made on this install. */
  schedule_since: string;
  last?: BackupLast;
};

/** The Schedule a release makes on every install, and chooses, once (retention/backup-setup.ts). */
export const BACKUP_SCHEDULE_EXTERNAL_ID = "ba_site:backup-schedule";

export type BackupSchedule = { id: string; name: string; status: string; data: ScheduleData; created_at?: string };

const iso = (value: unknown): string => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : "");

export function normalizeBackupSettings(raw: unknown): BackupSettings {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: BackupSettings = {
    schedule_id: typeof row.schedule_id === "string" ? row.schedule_id.trim() : "",
    schedule_since: iso(row.schedule_since),
  };
  const last = row.last && typeof row.last === "object" ? (row.last as Record<string, unknown>) : null;
  if (last && iso(last.started_at)) {
    out.last = {
      started_at: iso(last.started_at),
      finished_at: iso(last.finished_at) || iso(last.started_at),
      ok: last.ok === true,
      trigger: last.trigger === "button" ? "button" : "schedule",
      ...(typeof last.schedule === "string" && last.schedule ? { schedule: last.schedule } : {}),
      ...(typeof last.name === "string" && last.name ? { name: last.name } : {}),
      ...(typeof last.bytes === "number" && Number.isFinite(last.bytes) ? { bytes: last.bytes } : {}),
      ...(typeof last.message === "string" && last.message ? { message: last.message } : {}),
      ...(typeof last.mailed === "number" && Number.isInteger(last.mailed) && last.mailed >= 0 ? { mailed: last.mailed } : {}),
      ...(last.mail_off === true ? { mail_off: true } : {}),
    };
  }
  return out;
}

const ms = (value: string | undefined): number => (value ? Date.parse(value) || 0 : 0);

/** Is a backup due now? `at` is the Schedule's time that makes it due. */
export function backupDue(schedule: BackupSchedule | null, settings: BackupSettings, now: Date, timeZone: string): { due: boolean; at?: Date } {
  if (!schedule || !scheduleRuns(schedule.status)) return { due: false };
  const at = lastTimeAtOrBefore(schedule.data, schedule.created_at, now, timeZone);
  if (!at) return { due: false };
  // A choice with no moment stored (it cannot be made that way) runs nothing from the past.
  const since = Math.max(ms(settings.last?.started_at), ms(settings.schedule_since) || now.getTime());
  return at.getTime() > since ? { due: true, at } : { due: false };
}

/** Has a run that started at `startedAt` gone past the Backup time limit (minutes)? */
export function pastTimeLimit(startedAt: string, minutes: number, now: Date): boolean {
  return now.getTime() - ms(startedAt) >= minutes * 60_000;
}

/** The Schedule's next time, or null when it runs nothing (not Active, or no time to come). */
export function nextBackup(schedule: BackupSchedule | null, now: Date, timeZone: string): Date | null {
  if (!schedule || !scheduleRuns(schedule.status)) return null;
  return nextTimeAfter(schedule.data, schedule.created_at, now, timeZone);
}

/**
 * Why a run failed, from what the backup command printed: its last lines, short enough for the
 * screen, and with any password in a database address taken out.
 */
export function failureReason(output: string, max = 600): string {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^Nothing from this run was kept/.test(line));
  const text = lines.slice(-4).join(" ").replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+):[^\s@]+@/gi, "$1:…@");
  if (!text) return "The backup command stopped without saying why.";
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
