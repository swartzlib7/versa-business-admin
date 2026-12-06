import assert from "node:assert/strict";
import { test } from "node:test";
import { lastTimeAtOrBefore, nextTimeAfter, parseWhen, recurringStart } from "@/lib/schedules/occurrences";
import { checkBridgeData, getRelationKind, kindsForType, offsetPhrase } from "@/lib/relations/kinds";
import { retryDue, retrying, scheduledDue, nextScheduledRun, type ScheduleLink } from "@/lib/integrations/schedule-run";

const NY = "America/New_York";
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const at = (text: string) => new Date(text);

test("a wall clock is read in the install's time zone", () => {
  assert.equal(iso(parseWhen("2026-11-30T23:00", NY)), "2026-12-01T04:00:00.000Z");
  assert.equal(iso(parseWhen("2026-11-30T23:00:00Z", NY)), "2026-11-30T23:00:00.000Z");
  assert.equal(parseWhen("", NY), null);
  assert.equal(parseWhen("soon", NY), null);
});

test("every day at 23:00 stays 23:00 across a daylight-saving change", () => {
  const data = { kind: "recurring", interval_count: "1", interval_unit: "day", starts_at: "2027-03-12T23:00" };
  // 14 March 2027: clocks go forward in New York. 23:00 EST = 04:00Z, 23:00 EDT = 03:00Z.
  assert.equal(iso(lastTimeAtOrBefore(data, undefined, at("2027-03-14T02:00:00Z"), NY)), "2027-03-13T04:00:00.000Z");
  assert.equal(iso(nextTimeAfter(data, undefined, at("2027-03-14T05:00:00Z"), NY)), "2027-03-15T03:00:00.000Z");
  assert.equal(iso(lastTimeAtOrBefore(data, undefined, at("2027-03-16T03:00:00Z"), NY)), "2027-03-16T03:00:00.000Z");
});

test("before the start there is no last time, and the next is the start", () => {
  const data = { kind: "recurring", interval_count: "2", interval_unit: "hour", starts_at: "2026-12-01T08:00" };
  assert.equal(lastTimeAtOrBefore(data, undefined, at("2026-12-01T12:00:00Z"), NY), null);
  assert.equal(iso(nextTimeAfter(data, undefined, at("2026-12-01T12:00:00Z"), NY)), "2026-12-01T13:00:00.000Z");
  assert.equal(iso(lastTimeAtOrBefore(data, undefined, at("2026-12-01T18:30:00Z"), NY)), "2026-12-01T17:00:00.000Z");
  assert.equal(iso(nextTimeAfter(data, undefined, at("2026-12-01T18:30:00Z"), NY)), "2026-12-01T19:00:00.000Z");
});

test("monthly from the 31st falls on the last day of a shorter month", () => {
  const data = { kind: "recurring", interval_count: "1", interval_unit: "month", starts_at: "2027-01-31T09:00" };
  assert.equal(iso(nextTimeAfter(data, undefined, at("2027-02-01T00:00:00Z"), "UTC")), "2027-02-28T09:00:00.000Z");
  assert.equal(iso(nextTimeAfter(data, undefined, at("2027-02-28T09:00:00Z"), "UTC")), "2027-03-31T09:00:00.000Z");
  assert.equal(iso(lastTimeAtOrBefore(data, undefined, at("2029-06-15T00:00:00Z"), "UTC")), "2029-05-31T09:00:00.000Z");
});

test("weekly and yearly step by the calendar", () => {
  const week = { kind: "recurring", interval_count: "2", interval_unit: "week", starts_at: "2026-11-02T10:00" };
  assert.equal(iso(lastTimeAtOrBefore(week, undefined, at("2026-12-05T00:00:00Z"), "UTC")), "2026-11-30T10:00:00.000Z");
  const year = { kind: "recurring", interval_count: "1", interval_unit: "year", starts_at: "2024-02-29T00:00" };
  assert.equal(iso(nextTimeAfter(year, undefined, at("2024-03-01T00:00:00Z"), "UTC")), "2025-02-28T00:00:00.000Z");
});

test("with Starts at empty a recurring Schedule counts from when it was made", () => {
  const data = { kind: "recurring", interval_count: "1", interval_unit: "day" };
  assert.equal(recurringStart(data, "2026-11-29T15:30:00.000Z", NY)?.from, "created");
  assert.equal(iso(nextTimeAfter(data, "2026-11-29T15:30:00.000Z", at("2026-11-29T16:00:00Z"), NY)), "2026-11-30T15:30:00.000Z");
  assert.equal(nextTimeAfter(data, undefined, at("2026-11-29T16:00:00Z"), NY), null);
});

test("one-time and custom Schedules name their own times", () => {
  const once = { kind: "one-time", occurs_at: "2026-12-10T09:00" };
  assert.equal(iso(nextTimeAfter(once, undefined, at("2026-12-01T00:00:00Z"), "UTC")), "2026-12-10T09:00:00.000Z");
  assert.equal(nextTimeAfter(once, undefined, at("2026-12-10T09:00:00Z"), "UTC"), null);
  assert.equal(iso(lastTimeAtOrBefore(once, undefined, at("2026-12-10T09:00:00Z"), "UTC")), "2026-12-10T09:00:00.000Z");
  const custom = { kind: "custom", custom_slots: '["2027-01-05T09:00","2026-12-13T15:30",""]' };
  assert.equal(iso(nextTimeAfter(custom, undefined, at("2026-12-01T00:00:00Z"), "UTC")), "2026-12-13T15:30:00.000Z");
  assert.equal(iso(lastTimeAtOrBefore(custom, undefined, at("2027-02-01T00:00:00Z"), "UTC")), "2027-01-05T09:00:00.000Z");
  assert.equal(lastTimeAtOrBefore(custom, undefined, at("2026-12-01T00:00:00Z"), "UTC"), null);
});

const nightly = (over: Partial<ScheduleLink> = {}, status = "active"): ScheduleLink => ({
  schedule: { id: "s1", name: "Nightly close", status, data: { kind: "recurring", interval_count: "1", interval_unit: "day", starts_at: "2026-11-01T23:00" } },
  offsetMinutes: 0,
  linkedAt: "2026-11-10T12:00:00.000Z",
  ...over,
});

test("an integration on a Schedule is due once per time", () => {
  const now = at("2026-11-20T23:00:30Z");
  assert.deepEqual(scheduledDue([nightly()], "2026-11-19T23:00:05.000Z", 0, now, "UTC"), { due: true, at: at("2026-11-20T23:00:00Z"), schedule: "Nightly close" });
  // It has run since that time: not again.
  assert.equal(scheduledDue([nightly()], "2026-11-20T23:00:10.000Z", 0, now, "UTC").due, false);
  // This process already started a run for it (the stored Last run is written when the run ends).
  assert.equal(scheduledDue([nightly()], "2026-11-19T23:00:05.000Z", at("2026-11-20T23:00:05Z").getTime(), now, "UTC").due, false);
  // A run by hand before the time does not take the time's place.
  assert.equal(scheduledDue([nightly()], "2026-11-20T22:00:00.000Z", 0, now, "UTC").due, true);
});

test("a Schedule's past times do not run for an integration added later", () => {
  const link = nightly({ linkedAt: "2026-11-20T14:00:00.000Z" });
  assert.equal(scheduledDue([link], "2026-11-18T10:00:00.000Z", 0, at("2026-11-20T15:00:00Z"), "UTC").due, false);
  assert.equal(scheduledDue([link], "2026-11-18T10:00:00.000Z", 0, at("2026-11-20T23:00:01Z"), "UTC").due, true);
});

test("after a stop the latest missed time runs once", () => {
  const due = scheduledDue([nightly()], "2026-11-15T23:00:05.000Z", 0, at("2026-11-20T08:00:00Z"), "UTC");
  assert.deepEqual(due, { due: true, at: at("2026-11-19T23:00:00Z"), schedule: "Nightly close" });
});

test("Timing moves the run before or after the Schedule's time", () => {
  const after = nightly({ offsetMinutes: 15 });
  assert.equal(scheduledDue([after], "2026-11-19T23:15:05.000Z", 0, at("2026-11-20T23:10:00Z"), "UTC").due, false);
  assert.deepEqual(scheduledDue([after], "2026-11-19T23:15:05.000Z", 0, at("2026-11-20T23:15:00Z"), "UTC").at, at("2026-11-20T23:15:00Z"));
  const before = nightly({ offsetMinutes: -30 });
  assert.deepEqual(scheduledDue([before], "2026-11-19T22:30:05.000Z", 0, at("2026-11-20T22:31:00Z"), "UTC").at, at("2026-11-20T22:30:00Z"));
  assert.deepEqual(nextScheduledRun([before], at("2026-11-20T22:31:00Z"), "UTC"), { at: at("2026-11-21T22:30:00Z"), schedule: "Nightly close" });
});

test("a Schedule that is not Active runs nothing; two Schedules both count", () => {
  const now = at("2026-11-20T23:00:30Z");
  assert.equal(scheduledDue([nightly({}, "archived")], "2026-11-19T23:00:05.000Z", 0, now, "UTC").due, false);
  assert.equal(nextScheduledRun([nightly({}, "archived")], now, "UTC"), null);
  const noon: ScheduleLink = {
    schedule: { id: "s2", name: "Noon check", status: "active", data: { kind: "recurring", interval_count: "1", interval_unit: "day", starts_at: "2026-11-01T12:00" } },
    offsetMinutes: 0,
    linkedAt: "2026-11-10T12:00:00.000Z",
  };
  assert.equal(scheduledDue([nightly(), noon], "2026-11-20T11:00:00.000Z", 0, at("2026-11-20T12:00:10Z"), "UTC").schedule, "Noon check");
  assert.equal(nextScheduledRun([nightly(), noon], at("2026-11-20T12:00:10Z"), "UTC")?.schedule, "Nightly close");
});

test("a failed run is tried again at the integration's own Every (seconds), until one succeeds", () => {
  // The 23:00 run failed at 23:00:05. Every (seconds) is 300.
  const failedAt = "2026-11-20T23:00:05.000Z";
  const every = 300_000;
  assert.equal(retryDue([nightly()], failedAt, "Partner not reachable", 0, every, at("2026-11-20T23:03:00Z")), false);
  assert.equal(retryDue([nightly()], failedAt, "Partner not reachable", 0, every, at("2026-11-20T23:05:05Z")), true);
  // The run this process started counts too: no second try within the same five minutes.
  assert.equal(retryDue([nightly()], failedAt, "Partner not reachable", at("2026-11-20T23:05:06Z").getTime(), every, at("2026-11-20T23:06:00Z")), false);
  // A run that succeeded clears Last error: nothing to try again.
  assert.equal(retryDue([nightly()], failedAt, "", 0, every, at("2026-11-21T10:00:00Z")), false);
  // Only an Active Schedule runs anything.
  assert.equal(retryDue([nightly({}, "archived")], failedAt, "Partner not reachable", 0, every, at("2026-11-21T10:00:00Z")), false);
  // A failure from before the integration was put on the Schedule waits for the Schedule's next time.
  const later: ScheduleLink = { ...nightly(), linkedAt: "2026-11-21T09:00:00.000Z" };
  assert.equal(retrying([later], failedAt, "Partner not reachable"), false);
  assert.equal(retrying([nightly()], failedAt, "Partner not reachable"), true);
});

test("kinds: both ends, the bridge's own fields, and Timing in words", () => {
  assert.deepEqual(kindsForType("schedule").map((k) => `${k.kind.api_name}:${k.side}`), [
    "schedule_integration:source",
    "event_schedule:target",
    "schedule_location:source",
    "knowledge_schedule:target",
  ]);
  assert.deepEqual(kindsForType("vendor_integration").map((k) => `${k.kind.api_name}:${k.side}`), ["schedule_integration:target"]);
  const kind = getRelationKind("schedule_integration")!;
  assert.deepEqual(checkBridgeData(kind, { offset_minutes: "15" }), { ok: true, data: { offset_minutes: 15 } });
  assert.deepEqual(checkBridgeData(kind, undefined, { offset_minutes: -5 }), { ok: true, data: { offset_minutes: -5 } });
  assert.equal(checkBridgeData(kind, { offset_minutes: "soon" }).ok, false);
  assert.equal(checkBridgeData(kind, { ofset_minutes: 5 }).ok, false);
  // 1.0.52: an Event on a Schedule carries Timing too; a kind with no fields of its own takes none.
  assert.deepEqual(checkBridgeData(getRelationKind("event_schedule")!, { offset_minutes: 5 }), { ok: true, data: { offset_minutes: 5 } });
  assert.equal(checkBridgeData(getRelationKind("schedule_location")!, { offset_minutes: 5 }).ok, false);
  const role = getRelationKind("event_organization")!;
  assert.deepEqual(checkBridgeData(role, { role: "hosting" }), { ok: true, data: { role: "hosting" } });
  assert.equal(checkBridgeData(role, { role: "Hosting" }).ok, false);
  assert.equal(checkBridgeData(role, { role: "chairing" }).ok, false);
  assert.equal(offsetPhrase(0), "at the time");
  assert.equal(offsetPhrase(15), "15 minutes after");
  assert.equal(offsetPhrase(-1), "1 minute before");
});
