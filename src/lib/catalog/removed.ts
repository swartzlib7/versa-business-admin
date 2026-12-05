/**
 * What has left VBA for good (1.0.36, state_upgradability.md §11 "Retiring and removing").
 *
 * The life of a shipped field, record type, picklist or picklist value that is no longer wanted:
 *   1. Retired. It is hidden and its definition says so (`retired` in fixtures/catalog.ts): since
 *      when, what to use now, and which code still reads or writes it. While nothing does, a save
 *      that sets a new value is refused. Records keep the values they hold.
 *   2. Removed, in a later release, once no code reads or writes it. Its definition is deleted
 *      from the seed, the code that only served it is deleted with it, and it is listed here.
 *      On the first start of that release its clean-up step writes the values records still
 *      hold to a file and takes them out of the records (state_upgradability.md §11.3).
 *
 * This list is what the clean-up step works from, what keeps a removed definition from coming
 * back out of an install's stored catalog, and what stops a later release giving an old name a
 * second meaning (lifecycle.test.ts). Entries are never edited; a list this short may stay.
 *
 * 1.0.45: every clean-up step so far (1.0.36 to 1.0.40) is older than the oldest version an
 * install upgrades from (1.0.43) and is deleted with its routine, `removeRetired`
 * (src/lib/upgrade/remove-retired.ts as of 1.0.44). The entries stay for the other two uses.
 * The next release that removes something brings the routine back with its step.
 */

export type RemovedField = {
  /** Record type api_name (today's name). */
  object: string;
  api_name: string;
  label: string;
  removed_in: string;
  /** What to use now, or why it went. */
  note: string;
};

/** A removed record type takes its fields, layouts and records with it. */
export type RemovedRecordType = { api_name: string; label: string; removed_in: string; note: string };

export type RemovedValue = { value_set: string; api_value: string; label: string; removed_in: string; note: string };

/** A removed picklist takes its values with it. A field made on an install that still uses it keeps the install's copy. */
export type RemovedValueSet = { api_name: string; label: string; removed_in: string; note: string };

/** Users are their own table (users), not records: a User field is a column or a key of the user's data. */
export const USER_OBJECT = "user";

const POLICY = "Nothing read or wrote it. A policy has Owner (owner_id) and, on its lines, Title and Body.";
const MILESTONE = "Nothing read or wrote it. A project's lines are its tasks (migration 0020 copied milestones to tasks).";
const TICKET = "Nothing read or wrote it. An inspection has Summary and its lines.";
const DRIVER = "Nothing read it. A driver's recipe, inputs and outputs live in product code, not on the record.";
const CYCLE = "The six homepage steps live in Page Builder, Branding, Cycle Strip. The record type had been retired and held no records.";
const ELEMENT = "Nothing read it. An Element says which records a driver shows: its driver, selection, record and filter. How they are displayed (Render output, page, pager) is set on each Cell.";
const ENDPOINT = "Nothing but an open address no screen called read it; that address is gone too (1.0.39).";
const STAT = `${ENDPOINT} A statistic's values are its lines (Statistics, Table), and Frequency type replaced Scale.`;
const USER = `${ENDPOINT} A user has no bio and no department; a staff member's text is on the Staff record.`;
const SCHEDULE = "Nothing read it; 1.0.35 carried the values over to bridges (on screen: the Related box on the Schedule).";
const PAGE_ELEMENT = "An early list of what a canvas Cell could show, from before Elements. Nothing filled or read it. What a Cell shows is an Element (Page Builder, Canvas, Elements).";

export const REMOVED_FIELDS: RemovedField[] = [
  { object: "executive_policy", api_name: "scope", label: "Scope", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "owner", label: "Owner (text)", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "summary", label: "Summary", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "line_title", label: "Line title", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "line_notes", label: "Line notes", removed_in: "1.0.36", note: POLICY },
  { object: "executive_project", api_name: "milestone_title", label: "Milestone title", removed_in: "1.0.36", note: MILESTONE },
  { object: "executive_project", api_name: "milestone_date", label: "Milestone date", removed_in: "1.0.36", note: MILESTONE },
  { object: "inspection_report", api_name: "ticket_subject", label: "Ticket subject", removed_in: "1.0.36", note: TICKET },
  { object: "inspection_report", api_name: "ticket_status", label: "Ticket status", removed_in: "1.0.36", note: TICKET },
  { object: "inspection_report", api_name: "ticket_notes", label: "Ticket notes", removed_in: "1.0.36", note: TICKET },
  { object: "render_driver", api_name: "recipe_key", label: "Recipe key", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "recipe_label", label: "Recipe", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "recipe_tiles", label: "Tiles", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "inputs_json", label: "Inputs", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "outputs_json", label: "Outputs", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "supports_filter", label: "Supports filter", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "supports_pagination", label: "Supports pagination", removed_in: "1.0.36", note: DRIVER },
  { object: "driver_pairing", api_name: "target_kind", label: "Target kind", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "record_mode", label: "Record mode", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "input_map_json", label: "Input map", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "page_size", label: "Page size", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "page", label: "Page", removed_in: "1.0.38", note: ELEMENT },
  { object: "statistics", api_name: "value", label: "Value", removed_in: "1.0.39", note: STAT },
  { object: "statistics", api_name: "unit", label: "Unit", removed_in: "1.0.39", note: STAT },
  { object: "statistics", api_name: "category", label: "Category", removed_in: "1.0.39", note: STAT },
  { object: "statistics", api_name: "scale", label: "Scale", removed_in: "1.0.39", note: STAT },
  { object: "statistics", api_name: "series", label: "Series", removed_in: "1.0.39", note: STAT },
  { object: "page", api_name: "slot", label: "Homepage slot", removed_in: "1.0.39", note: `${ENDPOINT} Pages are placed with Page Builder.` },
  { object: "user", api_name: "bio", label: "Bio", removed_in: "1.0.39", note: USER },
  { object: "user", api_name: "department", label: "Department (text)", removed_in: "1.0.39", note: USER },
  { object: "user", api_name: "department_id", label: "Department", removed_in: "1.0.39", note: `${USER} The departments table, which only the install seed before 0.7.136 filled, went with it (migration 0030).` },
  { object: "executive_project", api_name: "owner", label: "Owner (text)", removed_in: "1.0.39", note: "A project's owner is its Owner field (owner_id). The Project Gantt board no longer falls back to this text." },
  { object: "schedule", api_name: "integration_id", label: "Integration", removed_in: "1.0.39", note: `${SCHEDULE} Put an integration on a schedule with a bridge: POST /api/records/<schedule id>/relations { "kind": "schedule_integration", "record_id": "<integration id>" }.` },
  { object: "schedule", api_name: "location_id", label: "Location", removed_in: "1.0.39", note: `${SCHEDULE} Give a schedule its Locations with bridges: POST /api/records/<schedule id>/relations { "kind": "schedule_location", "record_id": "<location id>" }.` },
  { object: "driver_pairing", api_name: "render_option", label: "Render Option", removed_in: "1.0.39", note: "Nothing read it. Use the Render output of each Cell that places the Element (Page Builder, Canvas, Configuration). An Element says which records; how they are displayed is the Cell's." },
  { object: "render_driver", api_name: "bind_shape", label: "Shape", removed_in: "1.0.39", note: "Nothing read it. Every driver paints a record header; what a driver paints is in its code." },
  { object: "production_shipment", api_name: "line_unit", label: "Unit", removed_in: "1.0.39", note: "Nothing read it. The unit of a shipment line is line_uom, one of its product's units." },
];

export const REMOVED_RECORD_TYPES: RemovedRecordType[] = [
  { api_name: "executive_task", label: "Tasks", removed_in: "0.7", note: "A project's lines are its tasks (migration 0020 copied the Task records to lines, 2026-10-14)." },
  { api_name: "cycle_strip", label: "Cycle Strip", removed_in: "1.0.36", note: CYCLE },
  { api_name: "page_element", label: "Elements (legacy palette)", removed_in: "1.0.36", note: PAGE_ELEMENT },
];

export const REMOVED_VALUE_SETS: RemovedValueSet[] = [
  { api_name: "page_element_driver", label: "Element driver", removed_in: "1.0.36", note: PAGE_ELEMENT },
  { api_name: "page_element_kind", label: "Element kind", removed_in: "1.0.36", note: PAGE_ELEMENT },
  { api_name: "driver_pairing_target_kind", label: "Pairing target kind", removed_in: "1.0.38", note: ELEMENT },
  { api_name: "driver_pairing_record_mode", label: "Pairing record mode", removed_in: "1.0.38", note: ELEMENT },
  { api_name: "stat_scale", label: "Stat scale", removed_in: "1.0.39", note: STAT },
  { api_name: "public_html_slot", label: "Public HTML slot", removed_in: "1.0.39", note: "Its one field (a Page's Homepage slot) was removed. Pages are placed with Page Builder." },
  { api_name: "render_driver_bind_shape", label: "Driver bind shape", removed_in: "1.0.39", note: "Its one field (a Rendering Driver's Shape) was removed." },
  { api_name: "customer_kind", label: "Customer kind", removed_in: "1.0.39", note: "No field used it." },
  { api_name: "partner_kind", label: "Partner kind", removed_in: "1.0.39", note: "No field used it." },
  { api_name: "policy_scope", label: "Policy scope", removed_in: "1.0.39", note: "No field used it since a policy's Scope was removed (1.0.36)." },
  { api_name: "vendor_category", label: "Vendor category", removed_in: "1.0.39", note: "No field used it." },
];

export const REMOVED_VALUES: RemovedValue[] = [
  { value_set: "public_html_slot", api_value: "contacts", label: "Contacts", removed_in: "1.0.36", note: "Nothing read or wrote it. The homepage Contacts section is filled from Organization, Contacts." },
  { value_set: "exchange_action", api_value: "upsert", label: "Create or update", removed_in: "1.0.40", note: "An Exchange row now says Create, Update or Delete: an item has one row for each (the upgrade step rewrote the stored rows)." },
];

const fieldKeys = new Set(REMOVED_FIELDS.map((f) => `${f.object}::${f.api_name}`));
const typeKeys = new Set(REMOVED_RECORD_TYPES.map((t) => t.api_name));
const valueKeys = new Set(REMOVED_VALUES.map((v) => `${v.value_set}::${v.api_value}`));
const setKeys = new Set(REMOVED_VALUE_SETS.map((v) => v.api_name));

export function removedField(object: string, apiName: string): RemovedField | undefined {
  if (!fieldKeys.has(`${object}::${apiName}`)) return undefined;
  return REMOVED_FIELDS.find((f) => f.object === object && f.api_name === apiName);
}

/** A removed field, or any field of a removed record type. */
export function isRemovedField(object: string, apiName: string): boolean {
  return typeKeys.has(object) || fieldKeys.has(`${object}::${apiName}`);
}

export function isRemovedRecordType(apiName: string): boolean {
  return typeKeys.has(apiName);
}

export function isRemovedValue(valueSet: string, apiValue: string): boolean {
  return valueKeys.has(`${valueSet}::${apiValue}`);
}

export function isRemovedValueSet(apiName: string): boolean {
  return setKeys.has(apiName);
}

/**
 * A removed User field named in a Users API body, at the top level or inside `data`: the message
 * to refuse the save with. Users are not saved through the record pipeline, which refuses unknown
 * fields itself (records/known-fields.ts).
 */
export function removedUserFieldProblem(body: Record<string, unknown>): string | null {
  const data = body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : {};
  for (const key of [...Object.keys(body), ...Object.keys(data)]) {
    const gone = removedField(USER_OBJECT, key);
    if (gone) return `Users has no field "${key}". "${key}" (${gone.label}) was removed in ${gone.removed_in}. ${gone.note}`;
  }
  return null;
}
