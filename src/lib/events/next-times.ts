/**
 * The next time of every record of a type that happens at times (1.0.54). Server only.
 *
 * A Schedule names its times; an Event happens at its own Occurs at and at the times of the Active
 * Schedules it is on (`event_schedule` bridges, moved by Timing). The Events and Schedules lists
 * show the next one in a column. Worked out when asked for, as everywhere else: nothing is stored.
 */
import { EVENT_SCHEDULE } from "@/lib/relations/kinds";
import { bridgesOfKind, recordRefsOfType } from "@/lib/relations/store";
import { nextTimeAfter, type ScheduleData } from "@/lib/schedules/occurrences";
import { nextEventTime, type EventScheduleLink } from "@/lib/events/times";

/** The record types whose records happen at times. */
export function typeHasTimes(typeApiName: string): boolean {
  return typeApiName === "event" || typeApiName === "schedule";
}

export type NextTime = { at: string; schedule_name?: string };

/** Record id to its next time after `now`; a record with none to come is left out. Null for a type without times. */
export async function nextTimesOfType(typeApiName: string, now: Date, timeZone: string): Promise<Map<string, NextTime> | null> {
  if (!typeHasTimes(typeApiName)) return null;
  const out = new Map<string, NextTime>();
  const schedules = new Map((await recordRefsOfType("schedule")).map((s) => [s.id, s]));
  if (typeApiName === "schedule") {
    // Only an Active Schedule gives times, as for an integration and an Event.
    for (const s of schedules.values()) {
      if (s.status !== "active") continue;
      const at = nextTimeAfter(s.data as ScheduleData, s.created_at, now, timeZone);
      if (at) out.set(s.id, { at: at.toISOString() });
    }
    return out;
  }
  const links = new Map<string, EventScheduleLink[]>();
  for (const bridge of await bridgesOfKind(EVENT_SCHEDULE)) {
    const schedule = bridge.target_record_id ? schedules.get(bridge.target_record_id) : undefined;
    if (!bridge.source_record_id || !schedule) continue;
    const list = links.get(bridge.source_record_id) ?? [];
    list.push({
      schedule: { id: schedule.id, name: schedule.name, status: schedule.status, data: schedule.data as ScheduleData, created_at: schedule.created_at },
      offsetMinutes: Math.round(Number(bridge.data.offset_minutes) || 0),
    });
    links.set(bridge.source_record_id, list);
  }
  for (const event of await recordRefsOfType("event")) {
    const next = nextEventTime(event, links.get(event.id) ?? [], now, timeZone);
    if (next) out.set(event.id, { at: next.at.toISOString(), ...(next.schedule_name ? { schedule_name: next.schedule_name } : {}) });
  }
  return out;
}
