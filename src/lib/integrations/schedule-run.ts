/**
 * When an integration on a Schedule is due (1.0.35, state_integrations.md "On a Schedule").
 *
 * The rule the Primary User confirmed (2026-11-29): an integration that is on a Schedule runs at
 * the Schedule's times; one on no Schedule keeps running on its own Every (seconds).
 *
 * A bridge (`schedule_integration`) puts an integration on a Schedule, with a Timing in minutes
 * against each of the Schedule's times. A run is due when one of those times has come and nothing
 * has run since it. "Since" counts the last run stored on the integration, the moment the bridge
 * was made (a Schedule's past times never run for an integration added later), and the last run
 * this process started. So after a stop, the latest missed time runs once at the next start, and
 * a time that already ran never runs twice. Only an Active Schedule runs anything.
 *
 * A run that failed is tried again (`retryDue`): while the integration's Last error is set it
 * runs again each time its own Every (seconds) has passed, until a run succeeds. The engine's
 * own rule ends it otherwise: status Error after five failed calls in a row.
 */
import { lastTimeAtOrBefore, nextTimeAfter, type ScheduleData } from "@/lib/schedules/occurrences";

export const SCHEDULE_INTEGRATION = "schedule_integration";

export type ScheduleLink = {
  schedule: { id: string; name: string; status: string; data: ScheduleData; created_at?: string };
  offsetMinutes: number;
  /** When the bridge was made (ISO). */
  linkedAt: string;
};

export function scheduleRuns(status: string): boolean {
  return status === "active";
}

function ms(value: string | undefined | null): number {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** The latest time (Timing applied) at or before `now` that this link names. */
export function linkLastTime(link: ScheduleLink, now: Date, timeZone: string): Date | null {
  const shift = link.offsetMinutes * 60_000;
  const at = lastTimeAtOrBefore(link.schedule.data, link.schedule.created_at, new Date(now.getTime() - shift), timeZone);
  return at ? new Date(at.getTime() + shift) : null;
}

/** The first time (Timing applied) after `now` that this link names. */
export function linkNextTime(link: ScheduleLink, now: Date, timeZone: string): Date | null {
  const shift = link.offsetMinutes * 60_000;
  const at = nextTimeAfter(link.schedule.data, link.schedule.created_at, new Date(now.getTime() - shift), timeZone);
  return at ? new Date(at.getTime() + shift) : null;
}

export type Due = { due: boolean; at?: Date; schedule?: string };

export function scheduledDue(
  links: ScheduleLink[],
  lastRunAt: string | undefined | null,
  startedAtMs: number,
  now: Date,
  timeZone: string,
): Due {
  let best: { at: Date; schedule: string } | null = null;
  for (const link of links) {
    if (!scheduleRuns(link.schedule.status)) continue;
    const at = linkLastTime(link, now, timeZone);
    if (!at) continue;
    const since = Math.max(ms(lastRunAt), ms(link.linkedAt), startedAtMs);
    if (at.getTime() <= since) continue;
    if (!best || at.getTime() > best.at.getTime()) best = { at, schedule: link.schedule.name };
  }
  return best ? { due: true, ...best } : { due: false };
}

/**
 * Is this integration trying again after a failed run? True while its Last error is set, the
 * failed run happened while it was on one of its Active Schedules (a failure from before the
 * bridge was made is not tried again: it waits for the Schedule's next time).
 */
export function retrying(links: ScheduleLink[], lastRunAt: string | undefined | null, lastError: unknown): boolean {
  if (!String(lastError ?? "").trim()) return false;
  const last = ms(lastRunAt);
  if (!last) return false;
  return links.some((link) => scheduleRuns(link.schedule.status) && last >= ms(link.linkedAt));
}

/**
 * A failed run is due again once the integration's own Every (seconds) has passed since its last
 * run started. The start this process recorded counts when there is one (as for an integration on
 * no Schedule); after a restart there is none, and the stored Last run stands in.
 */
export function retryDue(
  links: ScheduleLink[],
  lastRunAt: string | undefined | null,
  lastError: unknown,
  startedAtMs: number,
  everyMs: number,
  now: Date,
): boolean {
  if (!retrying(links, lastRunAt, lastError)) return false;
  return now.getTime() - (startedAtMs || ms(lastRunAt)) >= everyMs;
}

/** The earliest time to come across an integration's Schedules, or null. */
export function nextScheduledRun(links: ScheduleLink[], now: Date, timeZone: string): { at: Date; schedule: string } | null {
  let best: { at: Date; schedule: string } | null = null;
  for (const link of links) {
    if (!scheduleRuns(link.schedule.status)) continue;
    const at = linkNextTime(link, now, timeZone);
    if (at && (!best || at.getTime() < best.at.getTime())) best = { at, schedule: link.schedule.name };
  }
  return best;
}
