/**
 * Telling the administrators that backups are not being made (1.0.42, state_data_retention.md §3
 * "Backups", decision R7). Two ways: a mail when a run on the schedule failed, and the line the
 * app shows every administrator at the top of each page (alerts/admin-alerts.ts) for as long as
 * the last run VBA made failed, or a schedule is chosen that will run nothing.
 */
import { adapter } from "@/lib/data/adapter";
import { getSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import type { AdminAlert } from "@/lib/alerts/admin-alerts";
import { backupFailedMessage } from "@/lib/mail/branded-message";
import { sendSystemMail } from "@/lib/mail/system-mail";
import { backupNote, chosenBackupSchedule } from "@/lib/retention/backup-run";
import { nextBackup, normalizeBackupSettings, type BackupLast } from "@/lib/retention/backup-schedule";
import { whenPhrase } from "@/lib/schedules/occurrences";
import { installTimeZone } from "@/lib/settings/install-time-zone";

const DATA_RETENTION = { href: "/settings?tab=retention", link: "Open Settings → Data retention" };

/**
 * Mail a failed run to every active administrator that has an address (people and agents; not
 * the accounts behind tokens). Returns how many were mailed; an address that refused is in the
 * mail log. Called only when a system mailbox is set.
 */
export async function mailBackupFailure(last: BackupLast): Promise<number> {
  const zone = installTimeZone();
  const users = await adapter.listUsers();
  const addresses = [
    ...new Set(
      users
        .filter((user) => user.role === "admin" && user.status === "active" && user.type !== "system" && /^\S+@\S+$/.test(user.email.trim()))
        .map((user) => user.email.trim().toLowerCase()),
    ),
  ].sort();
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  const next = nextBackup(await chosenBackupSchedule(settings.schedule_id), new Date(), zone);
  const message = backupFailedMessage({
    schedule: last.schedule ?? "",
    started: `${whenPhrase(new Date(last.started_at), zone)} (${zone})`,
    reason: last.message ?? "",
    next: next ? whenPhrase(next, zone) : "",
  });
  let mailed = 0;
  for (const to of addresses) {
    try {
      await sendSystemMail({ to, ...message });
      mailed += 1;
    } catch {
      // Why it did not go is in the mail log (Settings → Data retention → Mail log).
    }
  }
  console.log(`Backup: ${mailed} of ${addresses.length} administrator${addresses.length === 1 ? "" : "s"} told by mail.`);
  return mailed;
}

/** What every administrator is shown about backups at the top of each page; nothing when all is well. */
export async function backupAlerts(): Promise<AdminAlert[]> {
  const out: AdminAlert[] = [];
  const zone = installTimeZone();
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  const last = settings.last;
  if (last && !last.ok) {
    const by = last.trigger === "button" ? "by Back up now" : `by the schedule "${last.schedule ?? ""}"`;
    out.push({
      key: "backup-failed",
      text: `The last backup failed (${whenPhrase(new Date(last.started_at), zone)}, ${by}). This line stays until a backup succeeds.`,
      ...DATA_RETENTION,
    });
  }
  if (settings.schedule_id) {
    const schedule = await chosenBackupSchedule(settings.schedule_id);
    const { note, halted } = backupNote(settings.schedule_id, schedule, nextBackup(schedule, new Date(), zone), zone);
    if (halted) out.push({ key: "backup-halted", text: `Backups: ${note.replace(/ Choose another\.$/, "")}`, ...DATA_RETENTION });
  }
  return out;
}
