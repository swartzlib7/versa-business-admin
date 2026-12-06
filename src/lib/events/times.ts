/**
 * When an Event happens (1.0.52, state_zone_erd.md statements 11 and 13). Pure: no database, no
 * clock of its own.
 *
 * An Event has its own **Occurs at** (one time). An Event on a Schedule (a bridge of kind
 * `event_schedule`) also happens at each of that Schedule's times, moved by the bridge's Timing:
 * "the Schedule makes its Events". No Event record is made per time: the times are worked out
 * when they are asked for, so a weekly Event is one record however long it runs, and a change to
 * the Schedule moves every time to come at once. Only an Active Schedule gives times, as for an
 * integration.
 */
import { nextTimeAfter, parseWhen, type ScheduleData } from "@/lib/schedules/occurrences";

export type EventScheduleLink = {
  schedule: { id: string; name: string; status: string; data: ScheduleData; created_at?: string };
  offsetMinutes: number;
};

export type EventTime = { at: Date; schedule_id?: string; schedule_name?: string };

/** The most times one question is answered with. */
export const MAX_EVENT_TIMES = 500;

const gives = (link: EventScheduleLink) => link.schedule.status === "active";

/** The first time of this link after `after` (Timing applied), or null. */
function linkNext(link: EventScheduleLink, after: Date, timeZone: string): Date | null {
  const shift = link.offsetMinutes * 60_000;
  const at = nextTimeAfter(link.schedule.data, link.schedule.created_at, new Date(after.getTime() - shift), timeZone);
  return at ? new Date(at.getTime() + shift) : null;
}

/**
 * The times the Event happens from `from` (inclusive) to `to` (exclusive), earliest first, at most
 * `limit`. `more` says the window holds more than were given.
 */
export function eventTimes(
  event: { data?: Record<string, unknown> | null },
  links: EventScheduleLink[],
  from: Date,
  to: Date,
  timeZone: string,
  limit = MAX_EVENT_TIMES,
): { times: EventTime[]; more: boolean } {
  const cap = Math.max(1, Math.min(MAX_EVENT_TIMES, Math.floor(limit) || MAX_EVENT_TIMES));
  const times: EventTime[] = [];
  // One cursor per source of times: the Event's own Occurs at (one time), and each Active Schedule.
  // The earliest is taken each round, so the cap cuts the latest times off, whichever source they are from.
  type Cursor = { link: EventScheduleLink | null; next: Date | null };
  const own = parseWhen(event.data?.occurs_at, timeZone);
  const cursors: Cursor[] = links.filter(gives).map((link) => ({ link, next: linkNext(link, new Date(from.getTime() - 1), timeZone) }));
  if (own && own.getTime() >= from.getTime()) cursors.push({ link: null, next: own });
  let more = false;
  for (;;) {
    let best: Cursor | null = null;
    for (const c of cursors) {
      if (c.next && c.next.getTime() < to.getTime() && (!best || c.next.getTime() < (best.next as Date).getTime())) best = c;
    }
    if (!best || !best.next) break;
    if (times.length >= cap) {
      more = true;
      break;
    }
    const at = best.next;
    if (!best.link) {
      times.push({ at });
      best.next = null;
      continue;
    }
    times.push({ at, schedule_id: best.link.schedule.id, schedule_name: best.link.schedule.name });
    best.next = linkNext(best.link, at, timeZone);
    // A Schedule whose next time does not move on (a broken interval) is left, not looped on.
    if (best.next && best.next.getTime() <= at.getTime()) best.next = null;
  }
  return { times, more };
}

/** The first time the Event happens after `now`, or null when none is to come. */
export function nextEventTime(event: { data?: Record<string, unknown> | null }, links: EventScheduleLink[], now: Date, timeZone: string): EventTime | null {
  let best: EventTime | null = null;
  const own = parseWhen(event.data?.occurs_at, timeZone);
  if (own && own.getTime() > now.getTime()) best = { at: own };
  for (const link of links.filter(gives)) {
    const at = linkNext(link, now, timeZone);
    if (at && (!best || at.getTime() < best.at.getTime())) best = { at, schedule_id: link.schedule.id, schedule_name: link.schedule.name };
  }
  return best;
}
