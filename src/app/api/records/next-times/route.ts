import { NextResponse } from "next/server";
import { getSessionFromRequest, isAuthenticated } from "@/lib/auth";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { getRecordType } from "@/lib/fixtures/record-types";
import { whenPhrase } from "@/lib/schedules/occurrences";

/**
 * GET /api/records/next-times?type=<record type> (1.0.54): the next time of every record of a
 * type that happens at times, for a column of its list. An Event: its own Occurs at or a time of
 * an Active Schedule it is on, whichever comes first (`schedule_name` says which Schedule). A
 * Schedule: its own next time when it is Active. `{ data: { "<record id>": { at, text, local, schedule_name? } } }`;
 * a record with no time to come is left out. `text` and `local` (year first, so it sorts) are `at`
 * in the install's time zone (`meta.time_zone`). `data: null` and `meta.timed: false` for a type that has no times.
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const type = (new URL(request.url).searchParams.get("type") ?? "").trim();
  if (!type) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "type is required: the record type whose records to give the next time of." } }, { status: 400 });
  if (!getRecordType(type)) return NextResponse.json({ error: { code: "NOT_FOUND", message: `There is no record type "${type}".` } }, { status: 404 });
  const { typeHasTimes, nextTimesOfType } = await import("@/lib/events/next-times");
  if (!typeHasTimes(type) || !isPostgresDataSource()) return NextResponse.json({ data: null, meta: { timed: false } });
  const { installTimeZone } = await import("@/lib/settings/install-time-zone");
  const zone = installTimeZone();
  const times = (await nextTimesOfType(type, new Date(), zone)) ?? new Map();
  // `local` is the wall time written year first, so a list column of it sorts in time order.
  const wall = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const local = (at: Date) => {
    const p = Object.fromEntries(wall.formatToParts(at).map((part) => [part.type, part.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  };
  const data: Record<string, { at: string; text: string; local: string; schedule_name?: string }> = {};
  for (const [id, next] of times) data[id] = { ...next, text: whenPhrase(new Date(next.at), zone), local: local(new Date(next.at)) };
  return NextResponse.json({ data, meta: { timed: true, time_zone: zone } });
}
