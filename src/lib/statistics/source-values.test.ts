import assert from "node:assert/strict";
import test from "node:test";
import { advanceFrequency, parseStartDatetime, stepFinder } from "./frequency";
import { computeSourceSteps, statSourceFromData, stepToSeriesSlot, withRecordFields } from "./source-values";

const NY = "America/New_York";
const at = (wall: string) => parseStartDatetime(wall, NY)!;

test("a date lands in the step it falls in", () => {
  const start = at("2026-01-01T00:00");
  assert.equal(stepFinder(start, "month", NY)(at("2026-01-31")), 0);
  assert.equal(stepFinder(start, "month", NY)(at("2026-11-19")), 10);
  assert.equal(stepFinder(start, "month", NY)(at("2027-02-01")), 13);
  assert.equal(stepFinder(start, "day", NY)(at("2026-01-08")), 7);
  assert.equal(stepFinder(start, "week", NY)(at("2026-01-15")), 2);
  assert.equal(stepFinder(start, "month", NY)(at("2025-12-31")), -1);
});

const config = { startDatetime: "2026-01-01T00:00", frequencyType: "month" as const, frequencyQty: 12, seriesMode: "dynamic" as const, timeZone: NY };
const source = statSourceFromData({
  source_record_type: "treasury_vehicle_mileage_log",
  source_date_field: "trip_date",
  source_value_field: "trip_miles",
  source_filter_field: "trip_business",
  source_filter_value: "true",
})!;

test("monthly business miles from trip lines", () => {
  const steps = computeSourceSteps(config, source, [
    { trip_date: "2026-09-03", trip_miles: "40", trip_business: "true" },
    { trip_date: "2026-09-20", trip_miles: "25", trip_business: "true" },
    { trip_date: "2026-09-21", trip_miles: "300", trip_business: "false" },
    { trip_date: "2026-11-02", trip_miles: "12", trip_business: "true" },
    { trip_date: "2027-01-05", trip_miles: "7", trip_business: "true" },
  ]);
  assert.equal(steps.get(8), 65);
  assert.equal(steps.get(9), 0, "a month between months with trips is 0");
  assert.equal(steps.get(10), 12);
  assert.equal(steps.get(12), 7, "next year lands in period 2");
  assert.equal(steps.has(7), false, "before the first trip stays empty");
  assert.deepEqual(stepToSeriesSlot(12, 12), { series: 2, slot: 0 });
});

test("no value field counts lines; single series ignores later periods", () => {
  const counting = statSourceFromData({ source_record_type: "t", source_date_field: "d" })!;
  const steps = computeSourceSteps({ ...config, seriesMode: "single" }, counting, [
    { d: "2026-02-10" },
    { d: "2026-02-11" },
    { d: "2027-02-11" },
  ]);
  assert.equal(steps.get(1), 2);
  assert.equal(steps.has(13), false);
  assert.equal(statSourceFromData({ source_record_type: "t" }), null, "no date field, no source");
});

test("1.0.25: line quantities dated by the record's date, only records with a status", () => {
  const shipped = statSourceFromData({
    source_record_type: "production_shipment",
    source_date_field: "ship_date",
    source_value_field: "line_qty_shipped",
    source_filter_field: "status",
    source_filter_value: "shipped",
  })!;
  const lines = withRecordFields([
    { name: "SH-1", data: { ship_date: "2026-09-03", status: "shipped" }, lines: [{ data: { line_qty_shipped: "6" } }, { data: { line_qty_shipped: "2" } }] },
    { name: "SH-2", data: { ship_date: "2026-10-12", status: "shipped" }, lines: [{ data: { line_qty_shipped: "10" } }] },
    { name: "SH-3", data: { ship_date: "2026-10-20", status: "draft" }, lines: [{ data: { line_qty_shipped: "99" } }] },
  ]);
  assert.equal(lines.length, 4);
  assert.equal(lines[0].ship_date, "2026-09-03");
  const steps = computeSourceSteps(config, shipped, lines);
  assert.equal(steps.get(8), 8, "September: 6 + 2");
  assert.equal(steps.get(9), 10, "October: the draft is left out");
});

test("1.0.25: a line value wins over the record's for a shared key", () => {
  const [line] = withRecordFields([{ name: "R", status: "active", data: { id: "rec", note: "x" }, lines: [{ data: { id: "line" } }] }]);
  assert.equal(line.id, "line");
  assert.equal(line.name, "R");
  assert.equal(line.status, "active");
});

test("a filter with several values separated by commas matches any of them (1.0.26)", () => {
  const shipped = statSourceFromData({
    source_record_type: "production_shipment",
    source_date_field: "ship_date",
    source_value_field: "line_qty_shipped",
    source_filter_field: "status",
    source_filter_value: "shipped, delivered",
  })!;
  const steps = computeSourceSteps(config, shipped, [
    { ship_date: "2026-10-02", line_qty_shipped: "4", status: "shipped" },
    { ship_date: "2026-10-09", line_qty_shipped: "6", status: "Delivered" },
    { ship_date: "2026-10-12", line_qty_shipped: "50", status: "packed" },
    { ship_date: "2026-10-20", line_qty_shipped: "70", status: "draft" },
  ]);
  assert.equal(steps.get(9), 10);
});

test("1.0.32: two filters, both must hold", () => {
  const boots = statSourceFromData({
    source_record_type: "production_shipment",
    source_date_field: "ship_date",
    source_value_field: "line_qty_shipped",
    source_filter_field: "status",
    source_filter_value: "shipped, delivered",
    source_filter_field_2: "line_product_id",
    source_filter_value_2: "boot",
  })!;
  const lines = withRecordFields([
    { name: "SH-1", data: { ship_date: "2026-09-03", status: "shipped" }, lines: [{ data: { line_qty_shipped: "6", line_product_id: "boot" } }, { data: { line_qty_shipped: "2", line_product_id: "lace" } }] },
    { name: "SH-2", data: { ship_date: "2026-09-12", status: "delivered" }, lines: [{ data: { line_qty_shipped: "10", line_product_id: "boot" } }] },
    { name: "SH-3", data: { ship_date: "2026-09-20", status: "draft" }, lines: [{ data: { line_qty_shipped: "99", line_product_id: "boot" } }] },
  ]);
  assert.equal(computeSourceSteps(config, boots, lines).get(8), 16, "September: boots on shipped or delivered shipments only");
});


test("1.0.33: a stock-unit Value field reads the typed quantity on lines that have none", () => {
  const shipped = { ...statSourceFromData({ source_record_type: "production_shipment", source_date_field: "ship_date", source_value_field: "line_stock_qty" })!, valueFallbackField: "line_qty_shipped" };
  const steps = computeSourceSteps(config, shipped, [
    { ship_date: "2026-03-02", line_qty_shipped: "1", line_stock_qty: "10" }, // 1 box of 10
    { ship_date: "2026-03-09", line_qty_shipped: "250" }, // saved before lines had units
    { ship_date: "2026-03-20", line_qty_shipped: "4", line_stock_qty: "" }, // no product on the line
    { ship_date: "2026-03-25" }, // no quantity at all: not counted
  ]);
  assert.equal(steps.get(2), 264);
  const typed = computeSourceSteps(config, { ...shipped, valueFallbackField: null }, [{ ship_date: "2026-03-09", line_qty_shipped: "250" }]);
  assert.equal(typed.size, 0);
});

test("1.0.39: one finder, asked in any order, answers as the definition does (the last step that starts on or before the date)", () => {
  const start = parseStartDatetime("2026-01-31T09:30", NY)!;
  // Dates on both sides of the two DST changes, a month end, and far out.
  const dates = ["2026-01-31T09:30", "2026-01-31T09:29:59", "2026-02-01", "2026-02-28T09:30", "2026-03-08T02:30", "2026-03-08T09:29", "2026-03-31T09:30", "2026-11-01T01:30", "2026-11-01T09:30", "2027-01-31T09:29", "2031-07-04T12:00", "2026-02-01", "2026-01-31T10:30:00"];
  for (const type of ["sec", "min", "hour", "day", "date", "datetime", "week", "month", "year", "decade"] as const) {
    const find = stepFinder(start, type, NY);
    for (const written of dates) {
      const date = parseStartDatetime(written, NY)!;
      const k = find(date);
      if (date.getTime() < start.getTime()) {
        assert.equal(k, -1, `${type} ${written}`);
        continue;
      }
      assert.ok(advanceFrequency(start, type, k, NY).getTime() <= date.getTime(), `${type} ${written}: step ${k} starts on or before it`);
      assert.ok(advanceFrequency(start, type, k + 1, NY).getTime() > date.getTime() || k === 2 ** 20 - 1, `${type} ${written}: step ${k + 1} starts after it`);
    }
  }
});

