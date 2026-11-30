/**
 * Integrations on Schedules, read from the database (1.0.35). Server only.
 *
 * `loadScheduleLinks` gives the engine every integration's Schedules in two queries. The group
 * notes are the words the Related box shows for this kind of bridge: from a Schedule, when its
 * next time is; from an Integration, which of its two timers applies and when it next runs.
 */
import { installTimeZone } from "@/lib/settings/install-time-zone";
import { scheduleDetail } from "@/lib/public/schedule-times";
import { nextTimeAfter, recurringStart, scheduleKind, whenPhrase } from "@/lib/schedules/occurrences";
import { offsetPhrase } from "@/lib/relations/kinds";
import { bridgesOfKind, loadRecordRefs, registerGroupNotes, type BridgeRow, type RecordRef } from "@/lib/relations/store";
import { linkNextTime, nextScheduledRun, retrying, scheduleRuns, SCHEDULE_INTEGRATION, type ScheduleLink } from "@/lib/integrations/schedule-run";

/** The seconds an integration on no Schedule waits between runs (the engine's own rule). */
export function intervalSeconds(data: Record<string, unknown> | null | undefined): number {
  return Math.max(5, Number(data?.interval_seconds) || 60);
}

function toLink(bridge: BridgeRow, schedule: RecordRef): ScheduleLink {
  return {
    schedule: { id: schedule.id, name: schedule.name, status: schedule.status, data: schedule.data, created_at: schedule.created_at },
    offsetMinutes: Math.round(Number(bridge.data.offset_minutes) || 0),
    linkedAt: bridge.created_at,
  };
}

/** Integration id → the Schedules it is on. An integration that is on none is not in the map. */
export async function loadScheduleLinks(): Promise<Map<string, ScheduleLink[]>> {
  const out = new Map<string, ScheduleLink[]>();
  const bridges = (await bridgesOfKind(SCHEDULE_INTEGRATION)).filter((b) => b.target_record_id);
  if (!bridges.length) return out;
  const schedules = await loadRecordRefs(bridges.map((b) => b.source_record_id));
  for (const bridge of bridges) {
    const schedule = schedules.get(bridge.source_record_id);
    if (!schedule) continue;
    const list = out.get(bridge.target_record_id as string) ?? [];
    list.push(toLink(bridge, schedule));
    out.set(bridge.target_record_id as string, list);
  }
  return out;
}

registerGroupNotes(SCHEDULE_INTEGRATION, ({ side, record, rows }) => {
  const zone = installTimeZone();
  const now = new Date();
  const summaries = new Map<string, string>();
  if (side === "source") {
    // The open record is the Schedule.
    let note: string;
    if (!scheduleRuns(record.status)) {
      note = "This schedule is not Active, so it runs nothing.";
    } else {
      const next = nextTimeAfter(record.data, record.created_at, now, zone);
      note = next ? `Next time: ${whenPhrase(next, zone)} (${zone}).` : "It has no time to come, so it runs nothing more.";
      if (scheduleKind(record.data) === "recurring" && recurringStart(record.data, record.created_at, zone)?.from === "created") {
        note += " Starts at is empty: the count starts from when this schedule was made.";
      }
    }
    for (const { bridge, other } of rows) {
      if (!other) continue;
      if (other.status !== "active") {
        summaries.set(bridge.id, "This integration is not Active: it does not run.");
        continue;
      }
      const next = scheduleRuns(record.status) ? linkNextTime(toLink(bridge, record), now, zone) : null;
      summaries.set(bridge.id, `Runs ${offsetPhrase(bridge.data.offset_minutes)}${next ? `. Next run: ${whenPhrase(next, zone)}` : ""}.`);
    }
    return { note, summaries };
  }
  // The open record is the Integration.
  if (!rows.length) {
    return { note: `On no schedule: it runs on its own Every (seconds), ${intervalSeconds(record.data)}.` };
  }
  const links: ScheduleLink[] = [];
  for (const { bridge, other } of rows) {
    if (!other) continue;
    links.push(toLink(bridge, other));
    summaries.set(
      bridge.id,
      `${scheduleDetail(other.data)}, ${offsetPhrase(bridge.data.offset_minutes)}${scheduleRuns(other.status) ? "" : ". This schedule is not Active: it runs nothing"}.`,
    );
  }
  const next = nextScheduledRun(links, now, zone);
  const every = intervalSeconds(record.data);
  let note = `It runs at the times of the schedules below. Every (seconds), ${every}, is used only to try again after a run that failed.`;
  if (record.status !== "active") note += " This integration is not Active: it does not run.";
  else if (retrying(links, String(record.data.last_run_at ?? ""), record.data.last_error)) {
    note += ` The last run failed (see Last error): it tries again every ${every} seconds until a run succeeds.`;
    if (next) note += ` Next time: ${whenPhrase(next.at, zone)} (${zone}), from ${next.schedule}.`;
  } else note += next ? ` Next run: ${whenPhrase(next.at, zone)} (${zone}), from ${next.schedule}.` : " None of them has a time to come, so it does not run.";
  return { note, summaries };
});
