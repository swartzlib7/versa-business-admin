import assert from "node:assert/strict";
import { test } from "node:test";
import { isScheduleField, scheduleFieldHidden } from "@/lib/public/schedule-times";

test("1.0.49 (OI-40): a Schedule's form rules apply to a Schedule's fields only", () => {
  const onSchedule = (key: string) => ({ key, object: "schedule" });
  assert.equal(isScheduleField(onSchedule("starts_at")), true);
  assert.equal(scheduleFieldHidden(onSchedule("interval_iso"), "recurring"), true, "the repeating-rule box is never shown on a Schedule");
  assert.equal(scheduleFieldHidden(onSchedule("starts_at"), "one-time"), true);
  assert.equal(scheduleFieldHidden(onSchedule("starts_at"), "recurring"), false);
  assert.equal(scheduleFieldHidden(onSchedule("custom_slots"), "recurring"), true);
  // The same developer names on another record type are that type's own fields.
  for (const key of ["interval_iso", "interval_count", "interval_unit", "starts_at", "occurs_at", "custom_slots"]) {
    for (const kind of ["one-time", "custom", "recurring", undefined]) {
      assert.equal(scheduleFieldHidden({ key, object: "event" }, kind), false, `${key} on an Event, kind ${kind}`);
      assert.equal(scheduleFieldHidden({ key }, kind), false, `${key} with no record type known`);
    }
  }
});
