/**
 * Start-up step (1.0.35): a Schedule's Integration and Location fields become bridges.
 *
 * Until 1.0.34 a Schedule had one Integration field and one Location field, and nothing read
 * either. From 1.0.35 a Schedule has many of each as bridging records (kinds
 * `schedule_integration` and `schedule_location`), and an integration on a Schedule runs at the
 * Schedule's times. On the first start of this version every Schedule's two values are carried
 * over to bridges; the two fields are retired (hidden, and a save may not set them).
 *
 * A carried integration is bridged "at the time", made now: its first run by the Schedule is the
 * Schedule's next time, never a past one. From then on its own Every (seconds) is not used, so the
 * names are written to the log.
 *
 * Runs once per install, as the upgrade step `schedule-fields-to-bridges` (upgrade/steps.ts), so a
 * bridge removed afterwards stays removed.
 */

export async function carryScheduleFieldsToBridges(): Promise<number> {
  const { adapter } = await import("@/lib/data/adapter");
  if (!adapter.listRecords) return 0;
  const { addBridge } = await import("@/lib/relations/store");
  let carried = 0;
  const onSchedule: string[] = [];
  for (const schedule of await adapter.listRecords({ type_api_name: "schedule" })) {
    const pairs: Array<[string, string]> = [
      ["schedule_integration", String(schedule.data?.integration_id ?? "").trim()],
      ["schedule_location", String(schedule.data?.location_id ?? "").trim()],
    ];
    for (const [kind, otherId] of pairs) {
      if (!otherId) continue;
      const result = await addBridge(schedule.id, { kind, record_id: otherId });
      if (result.ok) {
        carried += 1;
        if (kind === "schedule_integration") onSchedule.push(schedule.name);
      } else if (result.code !== "EXISTS") {
        console.warn(`Schedules: ${schedule.name}: its ${kind === "schedule_integration" ? "Integration" : "Location"} was not carried over to a bridge (${result.message})`);
      }
    }
  }
  if (onSchedule.length) {
    console.log(`Schedules: the integration(s) on ${onSchedule.join(", ")} now run at the schedule's times, not on their own Every (seconds). Remove one from its schedule to put it back.`);
  }
  return carried;
}
