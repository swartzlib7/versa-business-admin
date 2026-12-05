/**
 * The backup Schedule a release ships (1.0.41, state_data_retention.md §3 "Backups"). Set-up of a
 * new install, called at every start (catalog/install-durable.ts): while no backup schedule has
 * ever been chosen on the install it makes the Schedule "Daily backup" (every day at 02:00, the
 * install's time zone) and chooses it in Settings → Data retention. After that the choice is the
 * install's: changed there, or set to none, it is never set again (`schedule_since` stays).
 * Until 1.0.44 this was the upgrade step `backup-schedule`.
 */
import { adapter } from "@/lib/data/adapter";
import { flushSiteSettings, getSiteSettingsFixture, siteSettingsHydrated, upsertSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { primaryOrganization } from "@/lib/organizations/primary-org";
import { intervalIso } from "@/lib/public/schedule-times";
import { installTimeZone } from "@/lib/settings/install-time-zone";
import { wallClock } from "@/lib/statistics/time-zone";
import { BACKUP_SCHEDULE_EXTERNAL_ID, normalizeBackupSettings } from "@/lib/retention/backup-schedule";

const NAME = "Daily backup";
const pad = (n: number) => String(n).padStart(2, "0");

export async function ensureShippedBackupSchedule(): Promise<void> {
  // The server loads the settings before anything else; a script that has not is not the place.
  if (!siteSettingsHydrated()) return;
  const settings = normalizeBackupSettings(getSiteSettingsFixture().backups);
  if (settings.schedule_since) return;
  if (!adapter.listRecords || !adapter.createRecord) return;
  const schedules = await adapter.listRecords({ type_api_name: "schedule" });
  let id = schedules.find((row) => String(row.data?.external_id ?? "") === BACKUP_SCHEDULE_EXTERNAL_ID)?.id ?? "";
  if (!id) {
    const orgs = adapter.listOrganizations ? await adapter.listOrganizations() : [];
    const today = wallClock(new Date(), installTimeZone());
    const created = await adapter.createRecord(
      {
        type_api_name: "schedule",
        parent_kind: "environment",
        parent_api_name: "schedules",
        name: NAME,
        status: "active",
        org_id: primaryOrganization(orgs)?.id || undefined,
        data: {
          name: NAME,
          kind: "recurring",
          interval_count: "1",
          interval_unit: "day",
          interval_iso: intervalIso(1, "day"),
          starts_at: `${today.year}-${pad(today.month + 1)}-${pad(today.day)}T02:00`,
          notes: "Backups run at this schedule's times (Settings → Data retention, Backups). Change Starts at or the interval here to move them.",
          status: "active",
          external_id: BACKUP_SCHEDULE_EXTERNAL_ID,
        },
      },
      { createdBy: "user-coa" },
    );
    if (created.ok === false) throw new Error(created.message);
    id = created.instance.id;
  }
  upsertSiteSettingsFixture({ backups: { ...settings, schedule_id: id, schedule_since: new Date().toISOString() } });
  await flushSiteSettings();
  console.log(`Backups now run on the schedule "${NAME}" (every day at 02:00). Change or stop that in Settings → Data retention.`);
}
