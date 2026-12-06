import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { isPostgresDataSource } from '@/lib/db/data-source';
import { loadRecordRefs } from '@/lib/relations/store';
import { loadEventLinks } from '@/lib/events/schedule-links';
import { eventTimes, MAX_EVENT_TIMES } from '@/lib/events/times';
import { installTimeZone } from '@/lib/settings/install-time-zone';
import { parseWhen } from '@/lib/schedules/occurrences';

/** Days the answer covers when `to` is left out. */
const DEFAULT_DAYS = 90;
/** Times given when `limit` is left out. */
const DEFAULT_LIMIT = 100;

const bad = (message: string) => NextResponse.json({ error: { code: 'VALIDATION_ERROR', message } }, { status: 400 });

/**
 * GET /api/records/<event id>/occurrences?from=&to=&limit= (1.0.52): the times an Event happens,
 * earliest first. Its own Occurs at, and each time of every Active Schedule it is on (a bridge of
 * kind event_schedule), moved by the bridge's Timing. Nothing is stored per time: the answer is
 * worked out from the Event and its Schedules as they are now.
 *   from   first time wanted (inclusive). Default: now.
 *   to     end of the window (exclusive). Default: 90 days after `from`.
 *   limit  1 to 500 (default 100). `meta.more` says the window holds more.
 * A time without a zone is read in the install's time zone, as Occurs at is.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  const { id } = await context.params;
  if (!isPostgresDataSource()) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Record '${id}' not found.` } }, { status: 404 });
  }
  const event = (await loadRecordRefs([id])).get(id);
  if (!event) return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Record '${id}' not found.` } }, { status: 404 });
  if (event.type !== 'event') {
    return NextResponse.json(
      { error: { code: 'NOT_AN_EVENT', message: `Record '${id}' is not an Event (its type is ${event.type}). Only an Event has times: a Schedule's own times are in its record.` } },
      { status: 400 },
    );
  }
  const zone = installTimeZone();
  const params = new URL(request.url).searchParams;
  const fromText = (params.get('from') ?? '').trim();
  const toText = (params.get('to') ?? '').trim();
  const limitText = (params.get('limit') ?? '').trim();
  const from = fromText ? parseWhen(fromText, zone) : new Date();
  if (!from) return bad(`from "${fromText}" is not a time. Send a date (2026-12-05), a date and time (2026-12-05T09:00) or a time with its zone (2026-12-05T09:00:00Z).`);
  const to = toText ? parseWhen(toText, zone) : new Date(from.getTime() + DEFAULT_DAYS * 86_400_000);
  if (!to) return bad(`to "${toText}" is not a time. Send a date (2026-12-05), a date and time (2026-12-05T09:00) or a time with its zone (2026-12-05T09:00:00Z).`);
  if (to.getTime() <= from.getTime()) return bad('to must be after from: the window runs from `from` up to, not including, `to`.');
  let limit = DEFAULT_LIMIT;
  if (limitText) {
    limit = Number(limitText);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EVENT_TIMES) return bad(`limit must be a whole number from 1 to ${MAX_EVENT_TIMES}.`);
  }
  const links = await loadEventLinks(id);
  const { times, more } = eventTimes(event, links, from, to, zone, limit);
  return NextResponse.json({
    data: times.map((t) => ({ at: t.at.toISOString(), schedule_id: t.schedule_id ?? null, schedule_name: t.schedule_name ?? null })),
    meta: {
      from: from.toISOString(),
      to: to.toISOString(),
      time_zone: zone,
      more,
      schedules: links.map((l) => ({ id: l.schedule.id, name: l.schedule.name, status: l.schedule.status, offset_minutes: l.offsetMinutes, gives_times: l.schedule.status === 'active' })),
    },
  });
}
