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
   * How many addresses were told of the failure by mail (1.0.42): a run on the schedule that
   * failed is mailed to the addresses set to be told (1.0.43: `tell_admins`, `tell_addresses`).
   * Not there until the mails have gone, and for a run that succeeded or that Back up now started.
   */
  mailed?: number;
  /** How many addresses were to be told (1.0.43); 0 when nobody is set to be told. */
  mail_to?: number;
  /** True when that mail could not go because no system mailbox is set (1.0.42). */
  mail_off?: boolean;
};

export type BackupSettings = {
  /** The Schedule record backups run on; "" = by hand only. */
  schedule_id: string;
  /** When that Schedule was chosen (ISO); "" until a choice has been made on this install. */
  schedule_since: string;
  /** 1.0.43: a failed run on the schedule is mailed to every active administrator. On until turned off. */
  tell_admins: boolean;
  /** 1.0.43: and to these addresses (an operations mailbox, a person with no account). Lower case, no repeats. */
  tell_addresses: string[];
  last?: BackupLast;
};

/** The most addresses the "also tell" list holds. */
export const TELL_ADDRESSES_MAX = 20;

const ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/**
 * The "also tell" list as it is stored, from a list or from text with commas, semicolons or
 * line ends between the addresses. Returns why it cannot be stored, when it cannot.
 */
function readTellAddresses(raw: unknown): { value: string[] } | { problem: string } {
  const parts = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,;\n]/) : null;
  if (!parts) return { problem: "addresses is a list of e-mail addresses (or text with commas between them)." };
  const out: string[] = [];
  for (const part of parts) {
    if (typeof part !== "string") return { problem: "addresses is a list of e-mail addresses (or text with commas between them)." };
    const address = part.trim().toLowerCase();
    if (!address) continue;
    if (address.length > 254 || !ADDRESS.test(address)) return { problem: `"${part.trim()}" is not an e-mail address.` };
    if (!out.includes(address)) out.push(address);
  }
  if (out.length > TELL_ADDRESSES_MAX) return { problem: `At most ${TELL_ADDRESSES_MAX} addresses can be told; ${out.length} were given. Use one address that passes the mail on (a group or a shared mailbox).` };
  return { value: out };
}

/** What a change to who is told holds: either key, or both. */
export type BackupTell = { tell_admins?: boolean; tell_addresses?: string[] };

/**
 * A change to who is told, as the API takes it: `{ admins?: boolean, addresses?: list or text }`.
 * Returns what to store, or why it cannot be stored.
 */
export function readBackupTell(raw: unknown): { value: BackupTell } | { problem: string } {
  const row = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!row || (row.admins === undefined && row.addresses === undefined)) return { problem: "backup_tell holds admins (true or false), addresses (a list of e-mail addresses), or both." };
  if (row.admins !== undefined && typeof row.admins !== "boolean") return { problem: "backup_tell.admins is true or false." };
  const value: BackupTell = {};
  if (typeof row.admins === "boolean") value.tell_admins = row.admins;
  if (row.addresses !== undefined) {
    const read = readTellAddresses(row.addresses);
    if ("problem" in read) return read;
    value.tell_addresses = read.value;
  }
  return { value };
}

/** Everyone a failed run is mailed to: the administrators' addresses when they are told, then the list; no repeats, A to Z. */
export function tellRecipients(settings: Pick<BackupSettings, "tell_admins" | "tell_addresses">, adminAddresses: string[]): string[] {
  const all = [...(settings.tell_admins ? adminAddresses : []), ...settings.tell_addresses].map((a) => a.trim().toLowerCase()).filter(Boolean);
  return [...new Set(all)].sort();
}

/** The Schedule a release makes on every install, and chooses, once (retention/backup-setup.ts). */
export const BACKUP_SCHEDULE_EXTERNAL_ID = "ba_site:backup-schedule";

export type BackupSchedule = { id: string; name: string; status: string; data: ScheduleData; created_at?: string };

const iso = (value: unknown): string => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : "");

export function normalizeBackupSettings(raw: unknown): BackupSettings {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: BackupSettings = {
    schedule_id: typeof row.schedule_id === "string" ? row.schedule_id.trim() : "",
    schedule_since: iso(row.schedule_since),
    tell_admins: row.tell_admins !== false,
    tell_addresses: Array.isArray(row.tell_addresses) ? row.tell_addresses.filter((a): a is string => typeof a === "string" && ADDRESS.test(a)).slice(0, TELL_ADDRESSES_MAX) : [],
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
      ...(typeof last.mail_to === "number" && Number.isInteger(last.mail_to) && last.mail_to >= 0 ? { mail_to: last.mail_to } : {}),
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
