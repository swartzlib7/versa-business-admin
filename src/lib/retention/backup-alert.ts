/**
 * Telling people that backups are not being made (1.0.42, state_data_retention.md §3 "Backups",
 * decision R7). Two ways: a mail when a run on the schedule failed, and the line the app shows
 * every administrator at the top of each page (alerts/admin-alerts.ts) for as long as the last
 * run VBA made failed, or a schedule is chosen that will run nothing.
 *
 * 1.0.43 (R8): who is mailed is a setting (the administrators, other addresses, both or nobody),
 * and the mail links to the screen when the install's address is set (settings/install-address.ts).
 */
import { adapter } from "@/lib/data/adapter";
import { getSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import type { AdminAlert } from "@/lib/alerts/admin-alerts";
import { backupFailedMessage } from "@/lib/mail/branded-message";
import { sendSystemMail } from "@/lib/mail/system-mail";
import { backupNote, chosenBackupSchedule } from "@/lib/retention/backup-run";
import { nextBackup, normalizeBackupSettings, tellRecipients, type BackupLast } from "@/lib/retention/backup-schedule";
import { whenPhrase } from "@/lib/schedules/occurrences";
import { installAddress } from "@/lib/settings/install-address";
import { installTimeZone } from "@/lib/settings/install-time-zone";

const DATA_RETENTION = { href: "/settings?tab=retention", link: "Open Settings → Data retention" };

/** The address of every active administrator that has one (people and agents; not the accounts behind tokens). */
export async function adminAddresses(): Promise<string[]> {
  const users = await adapter.listUsers();
  return [
    ...new Set(
      users
        .filter((user) => user.role === "admin" && user.status === "active" && user.type !== "system" && /^\S+@\S+$/.test(user.email.trim()))
        .map((user) => user.email.trim().toLowerCase()),
    ),
  ].sort();
}

/**
 * Mail a failed run to everyone set to be told (Settings → Data retention → Backups): the active
 * administrators, the other addresses, both or nobody. Returns how many were to be told and how
 * many were mailed; an address that refused is in the mail log. Called only when a system mailbox
 * is set.
 */
export async function mailBackupFailure(last: BackupLast): Promise<{ to: number; mailed: number }> {
  const zone = installTimeZone();
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  const addresses = tellRecipients(settings, settings.tell_admins ? await adminAddresses() : []);
  if (!addresses.length) {
    console.warn("Backup: no one was told by mail: nobody is set to be told (Settings → Data retention → Backups).");
    return { to: 0, mailed: 0 };
  }
  const next = nextBackup(await chosenBackupSchedule(settings.schedule_id), new Date(), zone);
  const address = installAddress();
  const message = backupFailedMessage({
    schedule: last.schedule ?? "",
    started: `${whenPhrase(new Date(last.started_at), zone)} (${zone})`,
    reason: last.message ?? "",
    next: next ? whenPhrase(next, zone) : "",
    link: address ? `${address}${DATA_RETENTION.href}` : "",
    admins: settings.tell_admins,
    others: settings.tell_addresses.length,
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
  console.log(`Backup: ${mailed} of ${addresses.length} address${addresses.length === 1 ? "" : "es"} told by mail.`);
  return { to: addresses.length, mailed };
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
