import test from "node:test";
import assert from "node:assert/strict";
import { eventTimes, nextEventTime, type EventScheduleLink } from "@/lib/events/times";

const ZONE = "America/New_York";
const weekly: EventScheduleLink = {
  schedule: { id: "s1", name: "Weekly sync", status: "active", data: { kind: "recurring", interval_count: "1", interval_unit: "week", starts_at: "2026-12-07T15:00" }, created_at: "2026-12-01T00:00:00.000Z" },
  offsetMinutes: 0,
};
const iso = (times: Array<{ at: Date }>) => times.map((t) => t.at.toISOString());

test("1.0.52: an Event on a weekly Schedule happens at each of its times; no record is made per time", () => {
  const { times, more } = eventTimes({ data: {} }, [weekly], new Date("2026-12-01T00:00:00Z"), new Date("2027-01-01T00:00:00Z"), ZONE);
  assert.deepEqual(iso(times), ["2026-12-07T20:00:00.000Z", "2026-12-14T20:00:00.000Z", "2026-12-21T20:00:00.000Z", "2026-12-28T20:00:00.000Z"]);
  assert.equal(more, false);
  assert.equal(times[0].schedule_name, "Weekly sync");
});

test("1.0.52: Timing on the bridge moves each time; the Event's own Occurs at is one more time", () => {
  const early = { ...weekly, offsetMinutes: -30 };
  const { times } = eventTimes({ data: { occurs_at: "2026-12-10T09:00" } }, [early], new Date("2026-12-07T00:00:00Z"), new Date("2026-12-15T00:00:00Z"), ZONE);
  assert.deepEqual(iso(times), ["2026-12-07T19:30:00.000Z", "2026-12-10T14:00:00.000Z", "2026-12-14T19:30:00.000Z"]);
  assert.equal(times[1].schedule_id, undefined, "the Event's own time names no Schedule");
});

test("1.0.52: a Schedule that is not Active gives no times; the window's start is included and its end is not", () => {
  const off = { ...weekly, schedule: { ...weekly.schedule, status: "archived" } };
  assert.deepEqual(eventTimes({ data: {} }, [off], new Date("2026-12-01T00:00:00Z"), new Date("2027-01-01T00:00:00Z"), ZONE).times, []);
  const exact = eventTimes({ data: {} }, [weekly], new Date("2026-12-07T20:00:00Z"), new Date("2026-12-14T20:00:00Z"), ZONE);
  assert.deepEqual(iso(exact.times), ["2026-12-07T20:00:00.000Z"]);
});

test("1.0.52: two Schedules are merged in order, and a limit cuts the latest off and says so", () => {
  const daily: EventScheduleLink = { schedule: { id: "s2", name: "Daily", status: "active", data: { kind: "recurring", interval_count: "1", interval_unit: "day", starts_at: "2026-12-07T09:00" } }, offsetMinutes: 0 };
  const { times, more } = eventTimes({ data: {} }, [weekly, daily], new Date("2026-12-07T00:00:00Z"), new Date("2026-12-31T00:00:00Z"), ZONE, 3);
  assert.deepEqual(times.map((t) => `${t.schedule_name} ${t.at.toISOString()}`), ["Daily 2026-12-07T14:00:00.000Z", "Weekly sync 2026-12-07T20:00:00.000Z", "Daily 2026-12-08T14:00:00.000Z"]);
  assert.equal(more, true);
});

test("1.0.52: the next time of an Event is the earliest to come, of its own time and its Schedules'", () => {
  const now = new Date("2026-12-08T00:00:00Z");
  assert.equal(nextEventTime({ data: {} }, [weekly], now, ZONE)?.at.toISOString(), "2026-12-14T20:00:00.000Z");
  assert.equal(nextEventTime({ data: { occurs_at: "2026-12-09T10:00" } }, [weekly], now, ZONE)?.at.toISOString(), "2026-12-09T15:00:00.000Z");
  assert.equal(nextEventTime({ data: { occurs_at: "2026-12-01T10:00" } }, [], now, ZONE), null, "a time that has passed is not to come");
});

test("1.0.52: a limit keeps the earliest times, whether they are the Event's own or a Schedule's", () => {
  const daily: EventScheduleLink = { schedule: { id: "s2", name: "Daily", status: "active", data: { kind: "recurring", interval_count: "1", interval_unit: "day", starts_at: "2026-12-07T09:00" } }, offsetMinutes: 0 };
  const late = eventTimes({ data: { occurs_at: "2026-12-20T09:00" } }, [daily], new Date("2026-12-07T00:00:00Z"), new Date("2026-12-31T00:00:00Z"), ZONE, 3);
  assert.deepEqual(iso(late.times), ["2026-12-07T14:00:00.000Z", "2026-12-08T14:00:00.000Z", "2026-12-09T14:00:00.000Z"], "an own time later than the limit reaches does not push an earlier one out");
  assert.equal(late.more, true);
  const early = eventTimes({ data: { occurs_at: "2026-12-07T08:00" } }, [daily], new Date("2026-12-07T00:00:00Z"), new Date("2026-12-31T00:00:00Z"), ZONE, 2);
  assert.deepEqual(iso(early.times), ["2026-12-07T13:00:00.000Z", "2026-12-07T14:00:00.000Z"]);
  assert.equal(early.times[0].schedule_id, undefined);
});
