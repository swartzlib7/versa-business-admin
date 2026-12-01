/**
 * Backups use a Schedule by a setting, not a bridge (1.0.42): this tells the Schedule's own page
 * (its Related box, "Used by") when backups run on it. Loaded by the relations route.
 */
import { getSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { registerSettingUses } from "@/lib/relations/store";
import { backupNote } from "@/lib/retention/backup-run";
import { nextBackup, normalizeBackupSettings } from "@/lib/retention/backup-schedule";
import { installTimeZone } from "@/lib/settings/install-time-zone";

registerSettingUses("schedule", "backups", (record) => {
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  if (settings.schedule_id !== record.id) return [];
  const zone = installTimeZone();
  const schedule = { id: record.id, name: record.name, status: record.status, data: record.data, created_at: record.created_at };
  const { note } = backupNote(record.id, schedule, nextBackup(schedule, new Date(), zone), zone);
  return [{ label: "Backups", detail: `They run at this schedule's times. ${note}`, href: "/settings?tab=retention", link: "Settings → Data retention" }];
});
