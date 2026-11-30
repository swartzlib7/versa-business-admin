/**
 * The times a Schedule names (1.0.35). Pure: no database, no clock of its own.
 *
 * - Recurring: Starts at, then every Interval count × Interval unit. Minutes and hours step by the
 *   clock; days, weeks, months and years step by the calendar in the install's time zone, so
 *   "every day at 23:00" stays 23:00 across a daylight-saving change, and the 31st falls on the
 *   last day of a shorter month. With Starts at empty, the count starts when the Schedule was made.
 * - One-time: Occurs at.
 * - Custom: each of its Custom times.
 * Dates typed without a zone ("2026-11-30T23:00") are wall clocks in the install's time zone.
 */
import { wallClock, zonedInstant } from "@/lib/statistics/time-zone";
import { parseCustomSlots } from "@/lib/public/schedule-times";

export type ScheduleData = Record<string, unknown>;

const WALL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** A wall clock in the zone, or an instant when the text carries its own zone (Z, +02:00). */
export function parseWhen(value: unknown, timeZone: string): Date | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  const m = WALL.exec(text);
  if (m) {
    const at = zonedInstant(timeZone, Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
    return Number.isNaN(at.getTime()) ? null : at;
  }
  const at = new Date(text);
  return Number.isNaN(at.getTime()) ? null : at;
}

export function scheduleKind(data: ScheduleData): "recurring" | "one-time" | "custom" {
  const kind = String(data.kind ?? "");
  return kind === "one-time" || kind === "custom" ? kind : "recurring";
}

export type RecurringStart = { at: Date; from: "starts_at" | "created" };

/** Where a recurring Schedule counts from: Starts at, or (when that is empty) when it was made. */
export function recurringStart(data: ScheduleData, createdAt: string | undefined, timeZone: string): RecurringStart | null {
  const typed = parseWhen(data.starts_at, timeZone);
  if (typed) return { at: typed, from: "starts_at" };
  const made = parseWhen(createdAt, timeZone);
  return made ? { at: made, from: "created" } : null;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** The k-th time of a recurring Schedule (k = 0 is the start). */
function recurringAt(start: Date, count: number, unit: string, k: number, timeZone: string): Date {
  if (unit === "minute") return new Date(start.getTime() + k * count * 60_000);
  if (unit === "hour") return new Date(start.getTime() + k * count * 3_600_000);
  const w = wallClock(start, timeZone);
  if (unit === "month" || unit === "year") {
    const months = k * count * (unit === "year" ? 12 : 1);
    const first = new Date(Date.UTC(w.year, w.month + months, 1));
    const year = first.getUTCFullYear();
    const month = first.getUTCMonth();
    return zonedInstant(timeZone, year, month, Math.min(w.day, daysInMonth(year, month)), w.hour, w.minute, w.second);
  }
  const days = k * count * (unit === "week" ? 7 : 1);
  return zonedInstant(timeZone, w.year, w.month, w.day + days, w.hour, w.minute, w.second);
}

const APPROX_MS: Record<string, number> = {
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30.4375 * 86_400_000,
  year: 365.25 * 86_400_000,
};

/** The index of the latest recurring time at or before `now`; -1 when the start is still to come. */
function recurringIndex(start: Date, count: number, unit: string, now: Date, timeZone: string): number {
  if (now.getTime() < start.getTime()) return -1;
  let k = Math.max(0, Math.floor((now.getTime() - start.getTime()) / (count * (APPROX_MS[unit] ?? APPROX_MS.day))));
  // The estimate is off by a step or two at most (month lengths, daylight saving): walk to the exact one.
  for (let i = 0; i < 64 && k > 0 && recurringAt(start, count, unit, k, timeZone).getTime() > now.getTime(); i++) k--;
  for (let i = 0; i < 64 && recurringAt(start, count, unit, k + 1, timeZone).getTime() <= now.getTime(); i++) k++;
  return k;
}

function recurringParts(data: ScheduleData): { count: number; unit: string } {
  const unit = String(data.interval_unit || "day");
  return { count: Math.max(1, Math.round(Number(data.interval_count)) || 1), unit: APPROX_MS[unit] ? unit : "day" };
}

function fixedTimes(data: ScheduleData, timeZone: string): Date[] {
  const raw = scheduleKind(data) === "custom" ? parseCustomSlots(data.custom_slots) : [String(data.occurs_at ?? "")];
  return raw
    .map((text) => parseWhen(text, timeZone))
    .filter((at): at is Date => !!at)
    .sort((a, b) => a.getTime() - b.getTime());
}

/** The latest time the Schedule names at or before `now`, or null when there is none yet. */
export function lastTimeAtOrBefore(data: ScheduleData, createdAt: string | undefined, now: Date, timeZone: string): Date | null {
  if (scheduleKind(data) !== "recurring") {
    const past = fixedTimes(data, timeZone).filter((at) => at.getTime() <= now.getTime());
    return past.length ? past[past.length - 1] : null;
  }
  const start = recurringStart(data, createdAt, timeZone);
  if (!start) return null;
  const { count, unit } = recurringParts(data);
  const k = recurringIndex(start.at, count, unit, now, timeZone);
  return k < 0 ? null : recurringAt(start.at, count, unit, k, timeZone);
}

/** The first time the Schedule names after `now`, or null when none is to come. */
export function nextTimeAfter(data: ScheduleData, createdAt: string | undefined, now: Date, timeZone: string): Date | null {
  if (scheduleKind(data) !== "recurring") {
    return fixedTimes(data, timeZone).find((at) => at.getTime() > now.getTime()) ?? null;
  }
  const start = recurringStart(data, createdAt, timeZone);
  if (!start) return null;
  const { count, unit } = recurringParts(data);
  const k = recurringIndex(start.at, count, unit, now, timeZone);
  return recurringAt(start.at, count, unit, k + 1, timeZone);
}

/** "30 Nov 2026, 23:00" in the zone, for the lines staff read. */
export function whenPhrase(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
}
