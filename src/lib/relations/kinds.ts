/**
 * Kinds of bridging record (1.0.35, state_zone_erd.md "The model as confirmed").
 *
 * A bridge (a `record_relations` row) joins two records, or a record and an organization. Its
 * kind says which two types it joins, what the list is called from each end, and which fields
 * the bridge itself carries. Everything that shows or changes a bridge works from this list for
 * any two types: the Related box on a record, the relations API, the checks on save. What ships
 * is the list below; a new kind is one more entry.
 *
 * `source_type` and `target_type` are record type api_names; `target_type` may be "organization".
 */

export type RelationFieldType = "offset_minutes" | "text";

export type RelationField = {
  api_name: string;
  label: string;
  data_type: RelationFieldType;
  help?: string;
};

export type KindSide = "source" | "target";

export type RelationKind = {
  api_name: string;
  source_type: string;
  target_type: string;
  /** The list's heading on the source record, and the words on its Add button. */
  source_label: string;
  source_add: string;
  /** The same from the target's end. */
  target_label: string;
  target_add: string;
  /**
   * The end that uses the other (1.0.42): what it does or says follows the record at the other
   * end, so a change there reaches it. An Integration runs at its Schedule's times, an Event
   * happens at its Schedule's times and at its Location, Knowledge is about what it is joined to.
   * The Related box counts these as "Used by" on the record that is used.
   */
  user: KindSide;
  fields: RelationField[];
};

export const ORGANIZATION_TARGET = "organization";

const TIMING: RelationField = {
  api_name: "offset_minutes",
  label: "Timing",
  data_type: "offset_minutes",
  help: "When this happens against each of the schedule's times: at the time, or minutes before or after it.",
};

/** Shipped kinds. Names are source_target and never change once shipped (stored on every bridge). */
export const RELATION_KINDS: RelationKind[] = [
  {
    api_name: "schedule_integration",
    source_type: "schedule",
    target_type: "vendor_integration",
    source_label: "Integrations on this schedule",
    source_add: "Add an integration",
    target_label: "On these schedules",
    target_add: "Add to a schedule",
    user: "target",
    fields: [TIMING],
  },
  {
    api_name: "event_schedule",
    source_type: "event",
    target_type: "schedule",
    source_label: "Schedules",
    source_add: "Add a schedule",
    target_label: "Events on this schedule",
    target_add: "Add an event",
    user: "source",
    fields: [],
  },
  {
    api_name: "schedule_location",
    source_type: "schedule",
    target_type: "location",
    source_label: "Locations",
    source_add: "Add a Location",
    target_label: "Schedules here",
    target_add: "Add a schedule",
    user: "source",
    fields: [],
  },
  {
    api_name: "event_location",
    source_type: "event",
    target_type: "location",
    source_label: "Locations",
    source_add: "Add a Location",
    target_label: "Events here",
    target_add: "Add an event",
    user: "source",
    fields: [],
  },
  {
    api_name: "knowledge_location",
    source_type: "knowledge",
    target_type: "location",
    source_label: "Locations",
    source_add: "Add a Location",
    target_label: "Knowledge",
    target_add: "Add knowledge",
    user: "source",
    fields: [],
  },
  {
    api_name: "knowledge_event",
    source_type: "knowledge",
    target_type: "event",
    source_label: "Events",
    source_add: "Add an event",
    target_label: "Knowledge",
    target_add: "Add knowledge",
    user: "source",
    fields: [],
  },
  {
    api_name: "knowledge_schedule",
    source_type: "knowledge",
    target_type: "schedule",
    source_label: "Schedules",
    source_add: "Add a schedule",
    target_label: "Knowledge",
    target_add: "Add knowledge",
    user: "source",
    fields: [],
  },
];

export function listRelationKinds(): RelationKind[] {
  return RELATION_KINDS;
}

export function getRelationKind(apiName: string): RelationKind | undefined {
  return RELATION_KINDS.find((kind) => kind.api_name === apiName);
}

/** The kinds a record of this type can take part in, with the end it stands at. */
export function kindsForType(typeApiName: string): Array<{ kind: RelationKind; side: KindSide }> {
  const out: Array<{ kind: RelationKind; side: KindSide }> = [];
  for (const kind of RELATION_KINDS) {
    if (kind.source_type === typeApiName) out.push({ kind, side: "source" });
    else if (kind.target_type === typeApiName) out.push({ kind, side: "target" });
  }
  return out;
}

export function offsetPhrase(value: unknown): string {
  const n = Math.round(Number(value) || 0);
  if (!n) return "at the time";
  const abs = Math.abs(n);
  return `${abs} minute${abs === 1 ? "" : "s"} ${n > 0 ? "after" : "before"}`;
}

export type BridgeDataResult = { ok: true; data: Record<string, unknown> } | { ok: false; message: string };

/**
 * Check a bridge's own fields against its kind. Unknown fields are refused (as on a record,
 * 1.0.24), a field left out keeps `current`, and Timing is a whole number of minutes.
 */
export function checkBridgeData(kind: RelationKind, incoming: unknown, current: Record<string, unknown> = {}): BridgeDataResult {
  if (incoming === undefined || incoming === null) return { ok: true, data: { ...current } };
  if (typeof incoming !== "object" || Array.isArray(incoming)) {
    return { ok: false, message: '"data" must be an object of the bridge\'s fields.' };
  }
  const names = kind.fields.map((f) => f.api_name);
  const unknown = Object.keys(incoming).filter((key) => !names.includes(key));
  if (unknown.length) {
    return {
      ok: false,
      message: `${unknown.map((k) => `"${k}"`).join(", ")} ${unknown.length === 1 ? "is not a field" : "are not fields"} of this kind of bridge (${kind.api_name}). Its fields: ${names.length ? names.join(", ") : "none"}.`,
    };
  }
  const data: Record<string, unknown> = { ...current };
  for (const field of kind.fields) {
    const raw = (incoming as Record<string, unknown>)[field.api_name];
    if (raw === undefined) continue;
    if (field.data_type === "offset_minutes") {
      const text = String(raw ?? "").trim();
      const n = text === "" ? 0 : Number(text);
      if (!Number.isInteger(n)) {
        return { ok: false, message: `${field.label} (${field.api_name}) is a whole number of minutes: 0 is at the time, 15 is 15 minutes after, -15 is 15 minutes before.` };
      }
      data[field.api_name] = n;
    } else {
      data[field.api_name] = String(raw ?? "");
    }
  }
  return { ok: true, data };
}
