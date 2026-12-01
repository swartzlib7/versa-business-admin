import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RELATION_KINDS, getRelationKind } from "./kinds";

describe("which end of a bridge uses the other", () => {
  it("every kind says", () => {
    for (const kind of RELATION_KINDS) assert.ok(kind.user === "source" || kind.user === "target", kind.api_name);
  });

  it("a Schedule is used by its Integrations, Events and Knowledge, and uses its Locations", () => {
    const usedEnd = (name: string) => {
      const kind = getRelationKind(name)!;
      return kind.user === "source" ? kind.target_type : kind.source_type;
    };
    assert.equal(usedEnd("schedule_integration"), "schedule");
    assert.equal(usedEnd("event_schedule"), "schedule");
    assert.equal(usedEnd("knowledge_schedule"), "schedule");
    assert.equal(usedEnd("schedule_location"), "location");
  });
});
