/**
 * Events on Schedules, read from the database (1.0.52). Server only.
 *
 * `loadEventLinks` gives one Event's Schedules for `eventTimes`. The group notes are the words the
 * Related box shows for this kind of bridge: from an Event, when it next happens and from which
 * Schedule; from a Schedule, when each of its Events next happens.
 */
import { installTimeZone } from "@/lib/settings/install-time-zone";
import { scheduleDetail } from "@/lib/public/schedule-times";
import { whenPhrase, type ScheduleData } from "@/lib/schedules/occurrences";
import { EVENT_SCHEDULE, offsetPhrase } from "@/lib/relations/kinds";
import { bridgesOfRecord, loadRecordRefs, registerGroupNotes, type BridgeRow, type RecordRef } from "@/lib/relations/store";
import { eventTimes, nextEventTime, type EventScheduleLink } from "@/lib/events/times";

function toLink(bridge: BridgeRow, schedule: RecordRef): EventScheduleLink {
  return {
    schedule: { id: schedule.id, name: schedule.name, status: schedule.status, data: schedule.data as ScheduleData, created_at: schedule.created_at },
    offsetMinutes: Math.round(Number(bridge.data.offset_minutes) || 0),
  };
}

/** The Schedules one Event is on, each with the Timing on its bridge. */
export async function loadEventLinks(eventId: string): Promise<EventScheduleLink[]> {
  const bridges = (await bridgesOfRecord(eventId)).filter((b) => b.kind === EVENT_SCHEDULE && b.source_record_id === eventId && b.target_record_id);
  if (!bridges.length) return [];
  const schedules = await loadRecordRefs(bridges.map((b) => b.target_record_id as string));
  const links: EventScheduleLink[] = [];
  for (const bridge of bridges) {
    const schedule = schedules.get(bridge.target_record_id as string);
    if (schedule) links.push(toLink(bridge, schedule));
  }
  return links;
}

registerGroupNotes(EVENT_SCHEDULE, ({ side, record, rows }) => {
  const zone = installTimeZone();
  const now = new Date();
  const summaries = new Map<string, string>();
  if (side === "source") {
    // The open record is the Event.
    if (!rows.length) return { note: "On no schedule: it happens once, at its own Occurs at." };
    const links: EventScheduleLink[] = [];
    for (const { bridge, other } of rows) {
      if (!other) continue;
      links.push(toLink(bridge, other));
      summaries.set(
        bridge.id,
        `${scheduleDetail(other.data)}, ${offsetPhrase(bridge.data.offset_minutes)}${other.status === "active" ? "" : ". This schedule is not Active: it gives the event no times"}.`,
      );
    }
    // The next three times, within a year: enough to see the rhythm without a calendar.
    const [next, ...then] = eventTimes(record, links, new Date(now.getTime() + 1), new Date(now.getTime() + 366 * 86_400_000), zone, 3).times;
    let note = "It happens at the times of the schedules below, as well as at its own Occurs at when that is filled in. No record is made for each time.";
    if (!next) note += " It has no time to come in the next year.";
    else {
      note += ` Next time: ${whenPhrase(next.at, zone)} (${zone})${next.schedule_name ? `, from ${next.schedule_name}` : ", its own Occurs at"}.`;
      if (then.length) note += ` After that: ${then.map((t) => whenPhrase(t.at, zone)).join("; ")}.`;
    }
    return { note, summaries };
  }
  // The open record is the Schedule.
  const runs = record.status === "active";
  const self = { id: record.id, name: record.name, status: record.status, data: record.data as ScheduleData, created_at: record.created_at };
  for (const { bridge, other } of rows) {
    if (!other) continue;
    const next = runs ? nextEventTime({ data: {} }, [{ schedule: self, offsetMinutes: Math.round(Number(bridge.data.offset_minutes) || 0) }], now, zone) : null;
    summaries.set(bridge.id, `Happens ${offsetPhrase(bridge.data.offset_minutes)}${next ? `. Next time: ${whenPhrase(next.at, zone)}` : ""}.`);
  }
  if (!rows.length) return { summaries };
  return { note: runs ? "Each event below happens at this schedule's times, moved by its Timing." : "This schedule is not Active, so it gives its events no times.", summaries };
});
